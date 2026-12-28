import { Chess } from 'chess.js';
import { BotProfile, EngineLine, PromotionPiece, StockfishVariant } from '../types/chess';

export type EngineStatus = 'idle' | 'loading' | 'ready' | 'searching' | 'error';

export interface EngineUpdatePayload {
  lines: EngineLine[];
  depth: number;
  searching: boolean;
  finished: boolean;
}

export interface SingleEvalResult {
  scoreCp: number; // White's perspective
  mateIn: number | null; // Positive = White mates, Negative = Black mates
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  secondBestScoreCp?: number | null;
  secondBestMateIn?: number | null;
}

export interface BotMoveResult {
  uci: string;
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

export interface ThreatMoveResult {
  from: string;
  to: string;
  san: string;
}

const BASE_URL = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

function assetUrl(relativePath: string): string {
  const base = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
  return `${base}${relativePath.replace(/^\/+/, '')}`;
}

const WORKER_URLS: Record<StockfishVariant, string> = {
  lite: assetUrl('stockfish/stockfish-19-lite-single.js'),
  full: assetUrl('stockfish/stockfish-19-single.js'),
};

function flipFenTurn(fen: string): string | null {
  try {
    const chess = new Chess(fen);
    if (chess.inCheck() || chess.isGameOver()) return null;
    const parts = fen.split(' ');
    if (parts.length < 4) return null;
    parts[1] = parts[1] === 'w' ? 'b' : 'w';
    parts[3] = '-'; // clear en passant square after null move
    const flipped = parts.join(' ');
    // Validate flipped FEN is legal (the other king isn't already attacked)
    const test = new Chess(flipped);
    if (test.isGameOver()) return null;
    return flipped;
  } catch {
    return null;
  }
}

function uciLineToSan(fen: string, pvUci: string[], maxPlies = 10): string[] {
  const result: string[] = [];
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return result;
  }

  for (let i = 0; i < Math.min(pvUci.length, maxPlies); i++) {
    const uci = pvUci[i];
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length >= 5 ? (uci[4] as PromotionPiece) : undefined;
    try {
      const applied = chess.move({ from, to, promotion });
      if (!applied) break;
      result.push(applied.san);
    } catch {
      break;
    }
  }
  return result;
}

/**
 * Clean local UCI controller for Stockfish 19 WebAssembly (Lite & Full single-threaded builds).
 * Serializes position switches cleanly using `stop` + `isready` handshakes so stale UCI `info`
 * messages from previous positions never leak into the current board state.
 */
export class StockfishClient {
  private worker: Worker | null = null;
  private variant: StockfishVariant = 'lite';
  private ready = false;
  private disposed = false;

  // Live MultiPV analysis state
  private currentFen = '';
  private currentTurn: 'w' | 'b' = 'w';
  private isSearching = false;
  private linesMap = new Map<number, EngineLine>();
  private maxDepthSeen = 0;
  private onUpdateCb: ((payload: EngineUpdatePayload) => void) | null = null;
  private onStatusCb: ((status: EngineStatus, message?: string) => void) | null = null;

  // Handshake / pending search queue
  private waitingForReady: (() => void) | null = null;
  private waitingForReadySeq = 0;
  private pendingReadyCount = 0;
  private waitingForUciOk: (() => void) | null = null;
  private pendingSearch: { fen: string; depth: number; multiPv: number } | null = null;

  // Single-position evaluation promise (used for sequential Game Review, Threat Arrow, & Bot MultiPV)
  private singleEvalResolver: ((res: SingleEvalResult | null) => void) | null = null;
  private singleEvalLines = new Map<number, EngineLine>();
  private singleEvalFen = '';
  private singleEvalTurn: 'w' | 'b' = 'w';

  // Bot move promise (dedicated single-shot search that can return MultiPV candidates)
  private botSearchResolver: ((lines: EngineLine[], bestMove: string | null) => void) | null = null;
  private botSearchLines = new Map<number, EngineLine>();
  private botSearchFen = '';
  private botSearchTurn: 'w' | 'b' = 'w';

  constructor(
    onStatus?: (status: EngineStatus, message?: string) => void,
    onUpdate?: (payload: EngineUpdatePayload) => void
  ) {
    this.onStatusCb = onStatus ?? null;
    this.onUpdateCb = onUpdate ?? null;
  }

  getVariant(): StockfishVariant {
    return this.variant;
  }

  isReady(): boolean {
    return this.ready && !this.disposed;
  }

  async init(variant: StockfishVariant): Promise<void> {
    this.disposed = false;
    this.terminateWorker();
    this.variant = variant;
    this.ready = false;
    this.onStatusCb?.('loading', variant === 'full' ? 'Loading Stockfish 19 Full...' : 'Loading Stockfish 19 Lite...');

    return new Promise<void>((resolve, reject) => {
      try {
        const worker = new Worker(WORKER_URLS[variant]);
        this.worker = worker;

        worker.onerror = (err) => {
          const msg = err?.message || `Failed to load Stockfish 19 ${variant === 'full' ? 'Full' : 'Lite'}.`;
          this.onStatusCb?.('error', msg);
          if (this.waitingForUciOk) {
            this.waitingForUciOk = null;
            reject(new Error(msg));
          }
          if (this.singleEvalResolver) {
            const res = this.singleEvalResolver;
            this.singleEvalResolver = null;
            this.singleEvalLines.clear();
            res(null);
          }
          if (this.botSearchResolver) {
            const res = this.botSearchResolver;
            this.botSearchResolver = null;
            this.botSearchLines.clear();
            res([], null);
          }
        };

        worker.onmessage = (event: MessageEvent) => {
          const raw = typeof event.data === 'string' ? event.data : String(event.data ?? '');
          for (const line of raw.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (trimmed) this.handleUciLine(trimmed);
          }
        };

        this.waitingForUciOk = () => {
          this.send('setoption name MultiPV value 3');
          this.send('setoption name Hash value 32');
          this.send('setoption name UCI_LimitStrength value false');
          this.waitingForReady = () => {
            this.ready = true;
            this.onStatusCb?.('ready');
            resolve();
            if (this.pendingSearch) {
              const next = this.pendingSearch;
              this.pendingSearch = null;
              this.startLiveSearch(next.fen, next.depth, next.multiPv);
            }
          };
          this.pendingReadyCount++;
          this.send('isready');
        };

        this.send('uci');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to initialize Stockfish worker.';
        this.onStatusCb?.('error', msg);
        reject(new Error(msg));
      }
    });
  }

  private send(cmd: string): void {
    if (!this.worker || this.disposed) return;
    this.worker.postMessage(cmd);
  }

  private handleUciLine(line: string): void {
    if (this.disposed) return;

    if (line === 'uciok') {
      const cb = this.waitingForUciOk;
      this.waitingForUciOk = null;
      cb?.();
      return;
    }

    if (line === 'readyok') {
      if (this.pendingReadyCount > 0) this.pendingReadyCount--;
      if (this.pendingReadyCount > 0) return;
      const cb = this.waitingForReady;
      this.waitingForReady = null;
      cb?.();
      return;
    }

    // Handle Bot move search
    if (this.botSearchResolver) {
      if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
        const parsed = this.parseInfoLine(line, this.botSearchFen, this.botSearchTurn);
        if (parsed) {
          this.botSearchLines.set(parsed.multipv, parsed);
        }
      } else if (line.startsWith('bestmove ')) {
        const parts = line.split(/\s+/);
        const bm = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
        const lines = Array.from(this.botSearchLines.values()).sort((a, b) => a.multipv - b.multipv);
        const resolve = this.botSearchResolver;
        this.botSearchResolver = null;
        this.botSearchLines.clear();
        this.isSearching = false;
        this.onStatusCb?.('ready');
        resolve(lines, bm);
      }
      return;
    }

    // Handle sequential single-position evaluation (Game Review / Threat Search)
    if (this.singleEvalResolver) {
      if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
        const parsed = this.parseInfoLine(line, this.singleEvalFen, this.singleEvalTurn);
        if (parsed) {
          this.singleEvalLines.set(parsed.multipv, parsed);
        }
      } else if (line.startsWith('bestmove ')) {
        const parts = line.split(/\s+/);
        const bm = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
        const line1 = this.singleEvalLines.get(1);
        const line2 = this.singleEvalLines.get(2);
        const result: SingleEvalResult = line1
          ? {
              scoreCp: line1.scoreCp,
              mateIn: line1.mateIn,
              bestMoveUci: line1.pvUci[0] ?? bm,
              bestMoveSan: line1.pvSan[0] ?? (bm ? uciLineToSan(this.singleEvalFen, [bm], 1)[0] ?? null : null),
              secondBestScoreCp: line2 ? line2.scoreCp : null,
              secondBestMateIn: line2 ? line2.mateIn : null,
            }
          : {
              scoreCp: 0,
              mateIn: null,
              bestMoveUci: bm,
              bestMoveSan: bm ? uciLineToSan(this.singleEvalFen, [bm], 1)[0] ?? null : null,
              secondBestScoreCp: null,
              secondBestMateIn: null,
            };
        const resolve = this.singleEvalResolver;
        this.singleEvalResolver = null;
        this.singleEvalLines.clear();
        this.isSearching = false;
        resolve(result);
      }
      return;
    }

    // Ignore info lines while waiting for an `isready` barrier after `stop`
    if (this.waitingForReady) return;

    if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
      const parsed = this.parseInfoLine(line, this.currentFen, this.currentTurn);
      if (!parsed) return;
      this.linesMap.set(parsed.multipv, parsed);
      if (parsed.depth > this.maxDepthSeen) {
        this.maxDepthSeen = parsed.depth;
      }
      const sorted = Array.from(this.linesMap.values()).sort((a, b) => a.multipv - b.multipv);
      this.onUpdateCb?.({
        lines: sorted,
        depth: this.maxDepthSeen,
        searching: this.isSearching,
        finished: false,
      });
      return;
    }

    if (line.startsWith('bestmove ')) {
      this.isSearching = false;
      this.onStatusCb?.('ready');
      const sorted = Array.from(this.linesMap.values()).sort((a, b) => a.multipv - b.multipv);
      this.onUpdateCb?.({
        lines: sorted,
        depth: this.maxDepthSeen,
        searching: false,
        finished: true,
      });
    }
  }

  private parseInfoLine(line: string, fen: string, turn: 'w' | 'b'): EngineLine | null {
    // Skip upperbound / lowerbound fail-high aspiration noise when we already have lines
    if (line.includes(' upperbound ') || line.includes(' lowerbound ')) {
      return null;
    }

    const depthMatch = line.match(/\bdepth\s+(\d+)/);
    const multipvMatch = line.match(/\bmultipv\s+(\d+)/);
    const scoreMatch = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)/);
    const pvMatch = line.match(/\bpv\s+(.+)$/);

    if (!depthMatch || !scoreMatch || !pvMatch) return null;

    const depth = parseInt(depthMatch[1], 10);
    const multipv = multipvMatch ? parseInt(multipvMatch[1], 10) : 1;
    const scoreType = scoreMatch[1];
    const rawScore = parseInt(scoreMatch[2], 10);

    // UCI reports scores from side-to-move's perspective -> convert to White's perspective
    const sign = turn === 'w' ? 1 : -1;
    let scoreCp = 0;
    let mateIn: number | null = null;
    if (scoreType === 'mate') {
      mateIn = rawScore * sign;
      scoreCp = mateIn > 0 ? 100000 - Math.abs(mateIn) * 10 : -100000 + Math.abs(mateIn) * 10;
    } else {
      scoreCp = rawScore * sign;
    }

    const pvUci = pvMatch[1].trim().split(/\s+/).slice(0, 12);
    if (pvUci.length === 0 || pvUci[0].length < 4) return null;

    const pvSan = uciLineToSan(fen, pvUci, 10);
    if (pvSan.length === 0) return null;

    return {
      multipv,
      depth,
      scoreCp,
      mateIn,
      pvUci,
      pvSan,
      bestFrom: pvUci[0].slice(0, 2),
      bestTo: pvUci[0].slice(2, 4),
    };
  }

  analyzePosition(fen: string, depth = 18, multiPv = 3): void {
    if (this.disposed) return;

    // Immediately cancel any pending Game Review evaluation or bot search
    if (this.singleEvalResolver) {
      const resolve = this.singleEvalResolver;
      this.singleEvalResolver = null;
      this.singleEvalLines.clear();
      resolve(null);
    }
    if (this.botSearchResolver) {
      const resolve = this.botSearchResolver;
      this.botSearchResolver = null;
      this.botSearchLines.clear();
      resolve([], null);
    }

    if (!this.ready || !this.worker) {
      this.pendingSearch = { fen, depth, multiPv };
      return;
    }

    this.startLiveSearch(fen, depth, multiPv);
  }

  private startLiveSearch(fen: string, depth: number, multiPv: number): void {
    // Handle game-over positions (checkmate / stalemate) without invoking UCI search
    try {
      const chess = new Chess(fen);
      if (chess.isGameOver()) {
        this.stop();
        const isMate = chess.isCheckmate();
        const whiteWins = chess.turn() === 'b';
        const lines: EngineLine[] = isMate
          ? [
              {
                multipv: 1,
                depth: 0,
                scoreCp: whiteWins ? 100000 : -100000,
                mateIn: whiteWins ? 0 : -0,
                pvUci: [],
                pvSan: [],
                bestFrom: '',
                bestTo: '',
              },
            ]
          : [
              {
                multipv: 1,
                depth: 0,
                scoreCp: 0,
                mateIn: null,
                pvUci: [],
                pvSan: [],
                bestFrom: '',
                bestTo: '',
              },
            ];
        this.onStatusCb?.('ready');
        this.onUpdateCb?.({ lines, depth: 0, searching: false, finished: true });
        return;
      }
      this.currentTurn = chess.turn();
    } catch {
      return;
    }

    this.currentFen = fen;
    this.linesMap.clear();
    this.maxDepthSeen = 0;

    // Barrier: stop active search, wait for `readyok`, then launch fresh MultiPV search
    const seq = ++this.waitingForReadySeq;
    this.send('stop');
    this.waitingForReady = () => {
      if (this.disposed || this.waitingForReadySeq !== seq) return;
      this.linesMap.clear();
      this.maxDepthSeen = 0;
      this.isSearching = true;
      this.onStatusCb?.('searching');
      this.send('setoption name UCI_LimitStrength value false');
      this.send(`setoption name MultiPV value ${multiPv}`);
      this.send(`position fen ${fen}`);
      this.send(`go depth ${depth}`);
    };
    this.pendingReadyCount++;
    this.send('isready');
  }

  stop(): void {
    this.pendingSearch = null;
    if (this.singleEvalResolver) {
      const resolve = this.singleEvalResolver;
      this.singleEvalResolver = null;
      this.singleEvalLines.clear();
      resolve(null);
    }
    if (this.botSearchResolver) {
      const resolve = this.botSearchResolver;
      this.botSearchResolver = null;
      this.botSearchLines.clear();
      resolve([], null);
    }
    if (this.worker && this.ready) {
      this.send('stop');
    }
    this.isSearching = false;
    if (this.ready) {
      this.onStatusCb?.('ready');
    }
  }

  /**
   * Evaluates a single FEN to a fixed depth (default MultiPV 2 so we get the gap to the 2nd-best move
   * for Great `!` / Brilliant `!!` classification) during sequential Game Review or Move Feedback.
   */
  evaluateSinglePosition(
    fen: string,
    depth = 11,
    multiPv = 2
  ): Promise<SingleEvalResult | null> {
    if (this.disposed || !this.ready || !this.worker) {
      return Promise.resolve(null);
    }

    let turn: 'w' | 'b' = 'w';
    try {
      const chess = new Chess(fen);
      turn = chess.turn();
      if (chess.isCheckmate()) {
        const whiteWon = turn === 'b';
        return Promise.resolve({
          scoreCp: whiteWon ? 100000 : -100000,
          mateIn: whiteWon ? 0 : -0,
          bestMoveUci: null,
          bestMoveSan: null,
          secondBestScoreCp: null,
          secondBestMateIn: null,
        });
      }
      if (chess.isDraw()) {
        return Promise.resolve({
          scoreCp: 0,
          mateIn: null,
          bestMoveUci: null,
          bestMoveSan: null,
          secondBestScoreCp: null,
          secondBestMateIn: null,
        });
      }
    } catch {
      return Promise.resolve(null);
    }

    return new Promise<SingleEvalResult | null>((resolve) => {
      const seq = ++this.waitingForReadySeq;
      this.send('stop');
      this.waitingForReady = () => {
        if (this.disposed || this.waitingForReadySeq !== seq) {
          resolve(null);
          return;
        }
        this.singleEvalFen = fen;
        this.singleEvalTurn = turn;
        this.singleEvalLines.clear();
        this.singleEvalResolver = resolve;
        this.isSearching = true;
        this.send('setoption name UCI_LimitStrength value false');
        this.send(`setoption name MultiPV value ${Math.max(1, multiPv)}`);
        this.send(`position fen ${fen}`);
        this.send(`go depth ${depth}`);
      };
      this.pendingReadyCount++;
      this.send('isready');
    });
  }

  /**
   * Computes the opponent's strongest immediate threat (by flipping the side-to-move bit when legal).
   */
  async findThreatMove(fen: string, depth = 9): Promise<ThreatMoveResult | null> {
    const flippedFen = flipFenTurn(fen);
    if (!flippedFen) return null;
    const res = await this.evaluateSinglePosition(flippedFen, depth, 1);
    if (!res?.bestMoveUci || res.bestMoveUci.length < 4) return null;
    return {
      from: res.bestMoveUci.slice(0, 2),
      to: res.bestMoveUci.slice(2, 4),
      san: res.bestMoveSan ?? res.bestMoveUci,
    };
  }

  /**
   * Computes a calibrated bot move for Levels 1-25 (250-3200 Elo).
   * - Levels 1-9: shallow MultiPV search + Elo-calibrated suboptimal sampling
   * - Levels 10-24: Stockfish UCI_LimitStrength + UCI_Elo
   * - Level 25: uncapped full-strength Stockfish 19
   */
  async findBotMove(fen: string, profile: BotProfile): Promise<BotMoveResult | null> {
    if (this.disposed || !this.ready || !this.worker) return null;

    let turn: 'w' | 'b' = 'w';
    let legalMoves: Array<{ from: string; to: string; promotion?: string }> = [];
    try {
      const chess = new Chess(fen);
      if (chess.isGameOver()) return null;
      turn = chess.turn();
      legalMoves = chess.moves({ verbose: true }).map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
      }));
      if (legalMoves.length === 0) return null;
    } catch {
      return null;
    }

    const searchResult = await new Promise<{ lines: EngineLine[]; bestMove: string | null }>(
      (resolve) => {
        const seq = ++this.waitingForReadySeq;
        this.send('stop');
        this.waitingForReady = () => {
          if (this.disposed || this.waitingForReadySeq !== seq) {
            resolve({ lines: [], bestMove: null });
            return;
          }
          this.botSearchFen = fen;
          this.botSearchTurn = turn;
          this.botSearchLines.clear();
          this.botSearchResolver = (lines, bestMove) => resolve({ lines, bestMove });
          this.isSearching = true;
          this.onStatusCb?.('searching');

          if (profile.useUciLimit) {
            const clampedElo = Math.max(1320, Math.min(3190, profile.elo));
            this.send('setoption name UCI_LimitStrength value true');
            this.send(`setoption name UCI_Elo value ${clampedElo}`);
            this.send('setoption name MultiPV value 1');
          } else {
            this.send('setoption name UCI_LimitStrength value false');
            this.send(`setoption name MultiPV value ${Math.max(1, Math.min(profile.multiPv, legalMoves.length))}`);
          }

          this.send(`position fen ${fen}`);
          if (profile.moveTimeMs > 0 && (profile.useUciLimit || profile.level === 25)) {
            this.send(`go depth ${profile.searchDepth} movetime ${profile.moveTimeMs}`);
          } else {
            this.send(`go depth ${profile.searchDepth}`);
          }
        };
        this.pendingReadyCount++;
        this.send('isready');
      }
    );

    let chosenUci = searchResult.bestMove ?? searchResult.lines[0]?.pvUci[0] ?? null;

    // Calibrated beginner/intermediate humanization for Levels 1-9
    if (!profile.useUciLimit && profile.level <= 9 && searchResult.lines.length > 1) {
      const sign = turn === 'w' ? 1 : -1;
      const topScore = searchResult.lines[0].scoreCp * sign;
      if (Math.random() < profile.blunderChance) {
        // Filter candidates within the profile's tolerated centipawn drop (never ignore a forced mate-in-1 by the bot)
        const pool = searchResult.lines.slice(1).filter((line) => {
          const lineScore = line.scoreCp * sign;
          return topScore - lineScore <= profile.maxCpDrop;
        });
        if (pool.length > 0) {
          // Very low levels pick uniformly across pool; slightly higher levels bias earlier
          const idx =
            profile.level <= 3
              ? Math.floor(Math.random() * pool.length)
              : Math.floor(Math.pow(Math.random(), 1.45) * pool.length);
          chosenUci = pool[Math.min(pool.length - 1, idx)].pvUci[0] ?? chosenUci;
        }
      }
    }

    // Fallback to a legal move if Stockfish returned nothing
    if (!chosenUci || chosenUci.length < 4) {
      const fallback = legalMoves[Math.floor(Math.random() * legalMoves.length)];
      return {
        uci: fallback.from + fallback.to + (fallback.promotion ?? ''),
        from: fallback.from,
        to: fallback.to,
        promotion: fallback.promotion as PromotionPiece | undefined,
      };
    }

    return {
      uci: chosenUci,
      from: chosenUci.slice(0, 2),
      to: chosenUci.slice(2, 4),
      promotion: chosenUci.length >= 5 ? (chosenUci[4] as PromotionPiece) : undefined,
    };
  }

  private terminateWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.ready = false;
    this.isSearching = false;
    this.waitingForReady = null;
    this.pendingReadyCount = 0;
    this.waitingForUciOk = null;
    if (this.singleEvalResolver) {
      const res = this.singleEvalResolver;
      this.singleEvalResolver = null;
      this.singleEvalLines.clear();
      res(null);
    }
    if (this.botSearchResolver) {
      const res = this.botSearchResolver;
      this.botSearchResolver = null;
      this.botSearchLines.clear();
      res([], null);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.pendingSearch = null;
    this.terminateWorker();
  }
}
