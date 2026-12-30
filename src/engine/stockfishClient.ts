import { Chess } from 'chess.js';
import { BotProfile, EngineLine, PromotionPiece, StockfishVariant } from '../types/chess';
import {
  EngineNotDownloadedError,
  getFullEngineWasmBlobUrl,
  revokeFullEngineBlobUrl,
} from './engineCache';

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

interface RawInfoLine {
  multipv: number;
  depth: number;
  scoreCp: number;
  mateIn: number | null;
  pvUci: string[];
}

type ActiveJob =
  | {
      kind: 'live';
      fen: string;
      turn: 'w' | 'b';
      lines: Map<number, EngineLine>;
      maxDepth: number;
      cancel: () => void;
    }
  | {
      kind: 'eval';
      fen: string;
      turn: 'w' | 'b';
      lines: Map<number, RawInfoLine>;
      resolve: (res: SingleEvalResult | null) => void;
      cancel: () => void;
    }
  | {
      kind: 'bot';
      fen: string;
      turn: 'w' | 'b';
      lines: Map<number, RawInfoLine>;
      resolve: (res: { lines: EngineLine[]; bestMove: string | null }) => void;
      cancel: () => void;
    };

interface WaitingJob {
  seq: number;
  start: () => void;
  cancel: () => void;
}

const LIVE_THROTTLE_MS = 60;
const BASE_URL = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

function assetUrl(relativePath: string): string {
  const base = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
  return `${base}${relativePath.replace(/^\/+/, '')}`;
}

const WORKER_URLS: Record<StockfishVariant, string> = {
  lite: assetUrl('stockfish/stockfish-19-lite-single.js'),
  full: assetUrl('stockfish/stockfish-19-single.js'),
};

function variantDisplayName(variant: StockfishVariant): string {
  return variant === 'full' ? 'Stockfish 19 Full' : 'Stockfish 19 Lite';
}

function isUnreadableErrorMessage(msg: string): boolean {
  const trimmed = msg.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  return (
    lower.includes('[object object]') ||
    lower === 'uncaught' ||
    lower === 'script error' ||
    lower === 'script error.'
  );
}

function sanitizeErrorMessage(raw: string, fallback: string): string {
  if (isUnreadableErrorMessage(raw)) return fallback;
  const cleaned = raw.trim().replace(/^uncaught\s+/i, '').trim();
  return isUnreadableErrorMessage(cleaned) ? fallback : cleaned;
}

function extractWorkerErrorDetails(err: unknown): Record<string, unknown> {
  if (err === null || err === undefined) return { raw: err };
  if (typeof err === 'string') return { message: err };
  if (err instanceof Error) {
    return { name: err.name, message: err.message, stack: err.stack };
  }
  if (typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    const detail: Record<string, unknown> = {};
    if ('type' in obj) detail.type = obj.type;
    if ('message' in obj) detail.message = obj.message;
    if ('filename' in obj) detail.filename = obj.filename;
    if ('lineno' in obj) detail.lineno = obj.lineno;
    if ('colno' in obj) detail.colno = obj.colno;
    if ('reason' in obj) detail.reason = obj.reason;
    if ('error' in obj) {
      detail.error =
        obj.error instanceof Error
          ? { name: obj.error.name, message: obj.error.message, stack: obj.error.stack }
          : obj.error;
    }
    if (Object.keys(detail).length === 0) {
      detail.raw = err;
    }
    return detail;
  }
  return { raw: String(err) };
}

/**
 * Formats Worker errors (`ErrorEvent`, `MessageEvent`, `Error`, strings, or plain objects)
 * into a concise, readable user-facing message that never exposes `[object Object]`.
 */
export function formatWorkerError(err: unknown, variant: StockfishVariant): string {
  const label = variantDisplayName(variant);
  const fallback = `${label} encountered an unexpected engine error. Try restarting the engine.`;

  if (typeof err === 'string') {
    const msg = sanitizeErrorMessage(err, '');
    return msg ? (msg.includes('Stockfish') ? msg : `${label}: ${msg}`) : fallback;
  }

  if (err instanceof Error) {
    const msg = sanitizeErrorMessage(err.message ?? '', '');
    return msg ? (msg.includes('Stockfish') ? msg : `${label}: ${msg}`) : fallback;
  }

  if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;

    // ErrorEvent (or ErrorEvent-like object)
    if (typeof obj.message === 'string') {
      const cleaned = sanitizeErrorMessage(obj.message, '');
      if (cleaned) {
        const location =
          typeof obj.filename === 'string' && obj.filename.trim()
            ? ` (${obj.filename.split('/').pop() ?? obj.filename}${
                typeof obj.lineno === 'number' && obj.lineno > 0 ? `:${obj.lineno}` : ''
              })`
            : '';
        const text = cleaned.includes('Stockfish')
          ? `${cleaned}${location}`
          : `${label} error: ${cleaned}${location}`;
        return isUnreadableErrorMessage(text) ? fallback : text;
      }
    }

    // Fallback to nested error / reason field when message is empty or unreadable
    if ('error' in obj && obj.error !== undefined && obj.error !== null && obj.error !== err) {
      const nested = formatWorkerError(obj.error, variant);
      if (nested !== fallback) return nested;
    }

    if (typeof obj.reason === 'string') {
      const cleaned = sanitizeErrorMessage(obj.reason, '');
      if (cleaned) return cleaned.includes('Stockfish') ? cleaned : `${label}: ${cleaned}`;
    }

    if (obj.type === 'messageerror') {
      return `${label} lost communication with the engine worker. Try restarting the engine.`;
    }
  }

  return fallback;
}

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
 * Uses a strict serialized state machine (`activeJob` + `waitingJob` + FIFO `isready` barrier)
 * so overlapping searches, cancellations, and stale UCI `info`/`bestmove` lines never leak.
 */
export class StockfishClient {
  private worker: Worker | null = null;
  private variant: StockfishVariant = 'lite';
  private ready = false;
  private disposed = false;

  private onUpdateCb: ((payload: EngineUpdatePayload) => void) | null = null;
  private onStatusCb: ((status: EngineStatus, message?: string) => void) | null = null;
  private onCrashCb: ((message: string) => boolean | void) | null = null;

  // Init handshake state
  private initGen = 0;
  private waitingForUciOk = false;
  private awaitingInitReady = false;
  private initResolve: (() => void) | null = null;
  private initReject: ((err: Error) => void) | null = null;

  // Serialized search state machine
  private activeJob: ActiveJob | null = null;
  private waitingJob: WaitingJob | null = null;
  private barrierSeq = 0;
  private pendingReadyAcks = 0;
  private awaitingBestMove = false;
  private stopSentForCurrentSearch = false;
  private pendingLiveRequest: { fen: string; depth: number; multiPv: number } | null = null;

  // Trailing throttle for live MultiPV UI updates
  private liveThrottleTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingLivePayload: EngineUpdatePayload | null = null;
  private lastLiveEmitTime = 0;

  constructor(
    onStatus?: (status: EngineStatus, message?: string) => void,
    onUpdate?: (payload: EngineUpdatePayload) => void,
    onCrash?: (message: string) => boolean | void
  ) {
    this.onStatusCb = onStatus ?? null;
    this.onUpdateCb = onUpdate ?? null;
    this.onCrashCb = onCrash ?? null;
  }

  getVariant(): StockfishVariant {
    return this.variant;
  }

  isReady(): boolean {
    return this.ready && !this.disposed;
  }

  private clearLiveThrottle(): void {
    if (this.liveThrottleTimer !== null) {
      clearTimeout(this.liveThrottleTimer);
      this.liveThrottleTimer = null;
    }
    this.pendingLivePayload = null;
  }

  private emitLiveUpdate(payload: EngineUpdatePayload): void {
    if (payload.finished) {
      this.clearLiveThrottle();
      this.lastLiveEmitTime = Date.now();
      this.onUpdateCb?.(payload);
      return;
    }

    this.pendingLivePayload = payload;
    const elapsed = Date.now() - this.lastLiveEmitTime;
    if (elapsed >= LIVE_THROTTLE_MS && this.liveThrottleTimer === null) {
      this.pendingLivePayload = null;
      this.lastLiveEmitTime = Date.now();
      this.onUpdateCb?.(payload);
      return;
    }

    if (this.liveThrottleTimer === null) {
      const wait = Math.max(0, LIVE_THROTTLE_MS - elapsed);
      this.liveThrottleTimer = setTimeout(() => {
        this.liveThrottleTimer = null;
        const next = this.pendingLivePayload;
        this.pendingLivePayload = null;
        if (next && !this.disposed && this.activeJob?.kind === 'live') {
          this.lastLiveEmitTime = Date.now();
          this.onUpdateCb?.(next);
        }
      }, wait);
    }
  }

  private rejectInit(err: Error): void {
    const reject = this.initReject;
    this.initResolve = null;
    this.initReject = null;
    this.waitingForUciOk = false;
    this.awaitingInitReady = false;
    reject?.(err);
  }

  private cancelInFlightJobs(): boolean {
    let hadJob = false;

    if (this.waitingJob) {
      const w = this.waitingJob;
      this.waitingJob = null;
      this.barrierSeq++;
      hadJob = true;
      w.cancel();
    }

    if (this.activeJob) {
      const a = this.activeJob;
      this.activeJob = null;
      hadJob = true;
      a.cancel();
    }

    this.clearLiveThrottle();
    return hadJob;
  }

  private tryStartWaitingJob(): void {
    if (this.disposed || this.awaitingInitReady) return;
    if (this.awaitingBestMove || this.pendingReadyAcks > 0) return;
    if (!this.waitingJob) return;

    const job = this.waitingJob;
    this.waitingJob = null;
    if (job.seq === this.barrierSeq) {
      this.stopSentForCurrentSearch = false;
      job.start();
    }
  }

  private scheduleJob(start: () => void, cancel: () => void): void {
    this.cancelInFlightJobs();

    const seq = ++this.barrierSeq;
    this.waitingJob = { seq, start, cancel };
    if (this.awaitingBestMove && !this.stopSentForCurrentSearch) {
      this.stopSentForCurrentSearch = true;
      if (!this.send('stop')) return;
    }
    this.pendingReadyAcks++;
    this.send('isready');
  }

  private handleWorkerCrash(msg: string, wasInitializing: boolean): void {
    this.ready = false;
    this.pendingLiveRequest = null;
    if (wasInitializing) {
      this.rejectInit(new Error(msg));
    }
    this.terminateWorker();
    if (wasInitializing) {
      this.onStatusCb?.('error', msg);
      return;
    }
    const handled = this.onCrashCb?.(msg) === true;
    if (!handled) {
      this.onStatusCb?.('error', msg);
    }
  }

  private validateFen(fen: string, context: string): Chess | null {
    const label = variantDisplayName(this.variant);
    if (typeof fen !== 'string' || !fen.trim()) {
      const msg = `Invalid chess position (empty FEN) for ${label}.`;
      console.error('[Stockfish]', {
        variant: this.variant,
        event: 'invalid_fen',
        context,
        fen,
      });
      this.onStatusCb?.('error', msg);
      return null;
    }
    try {
      return new Chess(fen);
    } catch (err) {
      const reason =
        err instanceof Error && !isUnreadableErrorMessage(err.message)
          ? err.message
          : 'Unrecognized FEN format';
      const msg = `Invalid chess position sent to ${label}: ${reason}`;
      console.error('[Stockfish]', {
        variant: this.variant,
        event: 'invalid_fen',
        context,
        fen,
        error: extractWorkerErrorDetails(err),
      });
      this.onStatusCb?.('error', msg);
      return null;
    }
  }

  async init(variant: StockfishVariant): Promise<void> {
    this.disposed = false;
    const gen = ++this.initGen;
    this.terminateWorker();
    this.variant = variant;
    this.ready = false;
    this.onStatusCb?.(
      'loading',
      variant === 'full' ? 'Loading Stockfish 19 Full...' : 'Loading Stockfish 19 Lite...'
    );

    let workerUrl = WORKER_URLS[variant];
    if (variant === 'full') {
      const wasmBlobUrl = await getFullEngineWasmBlobUrl();
      if (this.disposed || this.initGen !== gen) {
        if (wasmBlobUrl) revokeFullEngineBlobUrl();
        throw new Error('Stockfish initialization cancelled.');
      }
      if (!wasmBlobUrl) {
        const err = new EngineNotDownloadedError();
        this.onStatusCb?.('error', err.message);
        throw err;
      }
      workerUrl = `${WORKER_URLS.full}#${encodeURIComponent(wasmBlobUrl)}`;
    } else {
      revokeFullEngineBlobUrl();
    }

    return new Promise<void>((resolve, reject) => {
      if (this.disposed || this.initGen !== gen) {
        reject(new Error('Stockfish initialization cancelled.'));
        return;
      }

      this.initResolve = resolve;
      this.initReject = reject;

      try {
        const worker = new Worker(workerUrl);
        this.worker = worker;

        worker.onerror = (err) => {
          if (this.worker !== worker || this.disposed) return;
          if (typeof err?.preventDefault === 'function') {
            try {
              err.preventDefault();
            } catch {
              // Ignore preventDefault failures
            }
          }
          const wasInit = this.initReject !== null;
          const msg = formatWorkerError(err, variant);
          console.error('[Stockfish]', {
            variant,
            event: 'onerror',
            wasInitializing: wasInit,
            detail: extractWorkerErrorDetails(err),
            formatted: msg,
          });
          this.handleWorkerCrash(msg, wasInit);
        };

        worker.onmessageerror = (event) => {
          if (this.worker !== worker || this.disposed) return;
          const wasInit = this.initReject !== null;
          const msg = formatWorkerError(event, variant);
          console.error('[Stockfish]', {
            variant,
            event: 'onmessageerror',
            wasInitializing: wasInit,
            detail: extractWorkerErrorDetails(event),
            formatted: msg,
          });
          this.handleWorkerCrash(msg, wasInit);
        };

        worker.onmessage = (event: MessageEvent) => {
          if (this.worker !== worker || this.disposed) return;
          const raw = typeof event.data === 'string' ? event.data : String(event.data ?? '');
          for (const line of raw.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (trimmed) this.handleUciLine(trimmed);
          }
        };

        this.waitingForUciOk = true;
        this.send('uci');
      } catch (err) {
        const msg = formatWorkerError(err, variant);
        console.error('[Stockfish]', {
          variant,
          event: 'init_exception',
          detail: extractWorkerErrorDetails(err),
          formatted: msg,
        });
        this.handleWorkerCrash(msg, true);
      }
    });
  }

  private send(cmd: string): boolean {
    if (!this.worker || this.disposed) return false;
    try {
      this.worker.postMessage(cmd);
      return true;
    } catch (err) {
      const wasInit = this.initReject !== null;
      const msg = formatWorkerError(err, this.variant);
      console.error('[Stockfish]', {
        variant: this.variant,
        event: 'postMessage_error',
        cmd,
        wasInitializing: wasInit,
        detail: extractWorkerErrorDetails(err),
        formatted: msg,
      });
      this.handleWorkerCrash(msg, wasInit);
      return false;
    }
  }

  private handleUciLine(line: string): void {
    if (this.disposed) return;

    if (line === 'uciok') {
      if (!this.waitingForUciOk) return;
      this.waitingForUciOk = false;
      this.awaitingInitReady = true;
      if (!this.send('setoption name MultiPV value 3')) return;
      if (!this.send('setoption name Hash value 32')) return;
      if (!this.send('setoption name UCI_LimitStrength value false')) return;
      this.send('isready');
      return;
    }

    if (line === 'readyok') {
      if (this.awaitingInitReady) {
        this.awaitingInitReady = false;
        this.ready = true;
        const resolve = this.initResolve;
        this.initResolve = null;
        this.initReject = null;
        this.onStatusCb?.('ready');
        resolve?.();
        if (this.pendingLiveRequest) {
          const next = this.pendingLiveRequest;
          this.pendingLiveRequest = null;
          this.startLiveSearch(next.fen, next.depth, next.multiPv);
        }
        return;
      }

      if (this.pendingReadyAcks > 0) {
        this.pendingReadyAcks--;
      }
      this.tryStartWaitingJob();
      return;
    }

    // Consume stale bestmove lines from a cancelled search before allowing the next job to start
    if (line.startsWith('bestmove ') && (this.awaitingInitReady || this.pendingReadyAcks > 0 || this.waitingJob !== null || !this.activeJob)) {
      this.awaitingBestMove = false;
      this.stopSentForCurrentSearch = false;
      this.tryStartWaitingJob();
      return;
    }

    // Ignore stale info lines while waiting for a stop/isready barrier
    if (this.awaitingInitReady || this.pendingReadyAcks > 0 || this.waitingJob !== null) {
      return;
    }

    const job = this.activeJob;
    if (!job) return;

    if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
      const raw = this.parseRawInfoLine(line, job.turn);
      if (!raw) return;

      if (job.kind === 'bot') {
        // Bot search only needs scoreCp and pvUci[0]; skip SAN conversion entirely
        job.lines.set(raw.multipv, raw);
        return;
      }

      if (job.kind === 'eval') {
        // Skip SAN conversion on intermediate info lines; compute once on bestmove
        job.lines.set(raw.multipv, raw);
        return;
      }

      // Live MultiPV analysis needs SAN for display
      const pvSan = uciLineToSan(job.fen, raw.pvUci, 10);
      if (pvSan.length === 0) return;
      const engineLine: EngineLine = {
        multipv: raw.multipv,
        depth: raw.depth,
        scoreCp: raw.scoreCp,
        mateIn: raw.mateIn,
        pvUci: raw.pvUci,
        pvSan,
        bestFrom: raw.pvUci[0].slice(0, 2),
        bestTo: raw.pvUci[0].slice(2, 4),
      };
      job.lines.set(engineLine.multipv, engineLine);
      if (engineLine.depth > job.maxDepth) {
        job.maxDepth = engineLine.depth;
      }
      const sorted = Array.from(job.lines.values()).sort((a, b) => a.multipv - b.multipv);
      this.emitLiveUpdate({
        lines: sorted,
        depth: job.maxDepth,
        searching: true,
        finished: false,
      });
      return;
    }

    if (line.startsWith('bestmove ')) {
      const parts = line.split(/\s+/);
      const bm = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
      this.activeJob = null;
      this.awaitingBestMove = false;
      this.stopSentForCurrentSearch = false;

      if (job.kind === 'bot') {
        const lines: EngineLine[] = Array.from(job.lines.values())
          .sort((a, b) => a.multipv - b.multipv)
          .map((raw) => ({
            multipv: raw.multipv,
            depth: raw.depth,
            scoreCp: raw.scoreCp,
            mateIn: raw.mateIn,
            pvUci: raw.pvUci,
            pvSan: [],
            bestFrom: raw.pvUci[0].slice(0, 2),
            bestTo: raw.pvUci[0].slice(2, 4),
          }));
        this.onStatusCb?.('ready');
        job.resolve({ lines, bestMove: bm });
        return;
      }

      if (job.kind === 'eval') {
        const line1 = job.lines.get(1);
        const line2 = job.lines.get(2);
        const bestMoveUci = line1?.pvUci[0] ?? bm;
        const bestMoveSan = bestMoveUci
          ? uciLineToSan(job.fen, [bestMoveUci], 1)[0] ?? null
          : null;
        const result: SingleEvalResult = line1
          ? {
              scoreCp: line1.scoreCp,
              mateIn: line1.mateIn,
              bestMoveUci,
              bestMoveSan,
              secondBestScoreCp: line2 ? line2.scoreCp : null,
              secondBestMateIn: line2 ? line2.mateIn : null,
            }
          : {
              scoreCp: 0,
              mateIn: null,
              bestMoveUci: bm,
              bestMoveSan,
              secondBestScoreCp: null,
              secondBestMateIn: null,
            };
        job.resolve(result);
        return;
      }

      // Live search finished
      this.onStatusCb?.('ready');
      const sorted = Array.from(job.lines.values()).sort((a, b) => a.multipv - b.multipv);
      this.emitLiveUpdate({
        lines: sorted,
        depth: job.maxDepth,
        searching: false,
        finished: true,
      });
    }
  }

  private parseRawInfoLine(line: string, turn: 'w' | 'b'): RawInfoLine | null {
    // Skip upperbound / lowerbound fail-high aspiration noise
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

    return { multipv, depth, scoreCp, mateIn, pvUci };
  }

  analyzePosition(fen: string, depth = 18, multiPv = 3): void {
    if (this.disposed) return;

    const chess = this.validateFen(fen, 'analyzePosition');
    if (!chess) {
      this.pendingLiveRequest = null;
      return;
    }

    if (!this.ready || !this.worker) {
      this.cancelInFlightJobs();
      this.pendingLiveRequest = { fen, depth, multiPv };
      return;
    }

    this.startLiveSearch(fen, depth, multiPv, chess);
  }

  private startLiveSearch(fen: string, depth: number, multiPv: number, prevalidated?: Chess): void {
    const chess = prevalidated ?? this.validateFen(fen, 'startLiveSearch');
    if (!chess) return;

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
      this.emitLiveUpdate({ lines, depth: 0, searching: false, finished: true });
      return;
    }

    const turn: 'w' | 'b' = chess.turn();

    this.scheduleJob(
      () => {
        this.activeJob = {
          kind: 'live',
          fen,
          turn,
          lines: new Map(),
          maxDepth: 0,
          cancel: () => {
            this.clearLiveThrottle();
          },
        };
        this.onStatusCb?.('searching');
        if (!this.send('setoption name UCI_LimitStrength value false')) return;
        if (!this.send(`setoption name MultiPV value ${multiPv}`)) return;
        if (!this.send(`position fen ${fen}`)) return;
        this.awaitingBestMove = true;
        this.stopSentForCurrentSearch = false;
        this.send(`go depth ${depth}`);
      },
      () => {
        this.clearLiveThrottle();
      }
    );
  }

  stop(): void {
    this.pendingLiveRequest = null;
    this.cancelInFlightJobs();

    if (this.worker && this.ready && this.awaitingBestMove && !this.stopSentForCurrentSearch) {
      this.stopSentForCurrentSearch = true;
      this.pendingReadyAcks++;
      if (!this.send('stop')) return;
      this.send('isready');
    }

    if (this.ready && !this.disposed) {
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

    const chess = this.validateFen(fen, 'evaluateSinglePosition');
    if (!chess) {
      return Promise.resolve(null);
    }

    const turn: 'w' | 'b' = chess.turn();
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

    return new Promise<SingleEvalResult | null>((resolve) => {
      let settled = false;
      const settle = (val: SingleEvalResult | null) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };

      this.scheduleJob(
        () => {
          this.activeJob = {
            kind: 'eval',
            fen,
            turn,
            lines: new Map(),
            resolve: settle,
            cancel: () => settle(null),
          };
          if (!this.send('setoption name UCI_LimitStrength value false')) return;
          if (!this.send(`setoption name MultiPV value ${Math.max(1, multiPv)}`)) return;
          if (!this.send(`position fen ${fen}`)) return;
          this.awaitingBestMove = true;
          this.stopSentForCurrentSearch = false;
          this.send(`go depth ${depth}`);
        },
        () => settle(null)
      );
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

    const chess = this.validateFen(fen, 'findBotMove');
    if (!chess) return null;
    if (chess.isGameOver()) return null;

    const turn: 'w' | 'b' = chess.turn();
    const legalMoves: Array<{ from: string; to: string; promotion?: string }> = chess
      .moves({ verbose: true })
      .map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
      }));
    if (legalMoves.length === 0) return null;

    const searchResult = await new Promise<{ lines: EngineLine[]; bestMove: string | null }>(
      (resolve) => {
        let settled = false;
        const settle = (val: { lines: EngineLine[]; bestMove: string | null }) => {
          if (settled) return;
          settled = true;
          resolve(val);
        };

        this.scheduleJob(
          () => {
            this.activeJob = {
              kind: 'bot',
              fen,
              turn,
              lines: new Map(),
              resolve: settle,
              cancel: () => settle({ lines: [], bestMove: null }),
            };
            this.onStatusCb?.('searching');

            if (profile.useUciLimit) {
              const clampedElo = Math.max(1320, Math.min(3190, profile.elo));
              if (!this.send('setoption name UCI_LimitStrength value true')) return;
              if (!this.send(`setoption name UCI_Elo value ${clampedElo}`)) return;
              if (!this.send('setoption name MultiPV value 1')) return;
            } else {
              if (!this.send('setoption name UCI_LimitStrength value false')) return;
              if (
                !this.send(
                  `setoption name MultiPV value ${Math.max(1, Math.min(profile.multiPv, legalMoves.length))}`
                )
              ) {
                return;
              }
            }

            if (!this.send(`position fen ${fen}`)) return;
            this.awaitingBestMove = true;
            this.stopSentForCurrentSearch = false;
            if (profile.moveTimeMs > 0 && (profile.useUciLimit || profile.level === 25)) {
              this.send(`go depth ${profile.searchDepth} movetime ${profile.moveTimeMs}`);
            } else {
              this.send(`go depth ${profile.searchDepth}`);
            }
          },
          () => settle({ lines: [], bestMove: null })
        );
      }
    );

    let chosenUci = searchResult.bestMove ?? searchResult.lines[0]?.pvUci[0] ?? null;

    // Calibrated beginner/intermediate humanization for Levels 1-9
    if (!profile.useUciLimit && profile.level <= 9 && searchResult.lines.length > 1) {
      const sign = turn === 'w' ? 1 : -1;
      const topScore = searchResult.lines[0].scoreCp * sign;
      if (Math.random() < profile.blunderChance) {
        const pool = searchResult.lines.slice(1).filter((line) => {
          const lineScore = line.scoreCp * sign;
          return topScore - lineScore <= profile.maxCpDrop;
        });
        if (pool.length > 0) {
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
    this.clearLiveThrottle();
    if (this.worker) {
      this.worker.onerror = null;
      this.worker.onmessageerror = null;
      this.worker.onmessage = null;
      this.worker.terminate();
      this.worker = null;
    }
    this.ready = false;
    this.pendingReadyAcks = 0;
    this.awaitingBestMove = false;
    this.stopSentForCurrentSearch = false;
    this.barrierSeq++;
    this.cancelInFlightJobs();
    this.rejectInit(new Error('Stockfish worker terminated.'));
  }

  dispose(): void {
    this.disposed = true;
    this.pendingLiveRequest = null;
    this.terminateWorker();
  }
}
