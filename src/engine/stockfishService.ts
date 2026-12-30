import { BotProfile, StockfishVariant } from '../types/chess';
import { EngineNotDownloadedError } from './engineCache';
import {
  BotMoveResult,
  EngineStatus,
  EngineUpdatePayload,
  SingleEvalResult,
  StockfishClient,
  ThreatMoveResult,
} from './stockfishClient';

export interface StockfishOwnerCallbacks {
  onStatus?: (status: EngineStatus, message?: string) => void;
  onUpdate?: (payload: EngineUpdatePayload) => void;
}

/**
 * Shared lazy Stockfish 19 WASM worker service.
 * Keeps a single StockfishClient alive across Local, Bot, and Analysis tabs so switching
 * modes never reloads WASM, while issuing `stop` before handing off ownership so stale
 * UCI `info` lines never leak across workspaces.
 */
class StockfishService {
  private client: StockfishClient | null = null;
  private activeOwner: string | null = null;
  private ownerCallbacks = new Map<string, StockfishOwnerCallbacks>();
  private currentVariant: StockfishVariant | null = null;
  private lastVariant: StockfishVariant = 'lite';
  private initPromise: Promise<void> | null = null;
  private lastStatus: EngineStatus = 'idle';
  private lastStatusMessage: string | undefined = undefined;
  private autoRestartAttempted = false;
  private intentionalTeardown = false;

  private ensureClient(): StockfishClient {
    if (!this.client) {
      const client = new StockfishClient(
        (status, message) => {
          if (this.client !== client) return;
          this.lastStatus = status;
          this.lastStatusMessage = message;
          if (status === 'ready') {
            this.autoRestartAttempted = false;
          }
          if (this.activeOwner) {
            this.ownerCallbacks.get(this.activeOwner)?.onStatus?.(status, message);
          }
        },
        (payload) => {
          if (this.client !== client) return;
          if (this.activeOwner) {
            this.ownerCallbacks.get(this.activeOwner)?.onUpdate?.(payload);
          }
        },
        (message) => {
          if (this.client !== client) return false;
          return this.handleClientCrash(message);
        }
      );
      this.client = client;
    }
    return this.client;
  }

  private handleClientCrash(message: string): boolean {
    if (this.intentionalTeardown || !this.activeOwner) {
      return false;
    }
    if (this.autoRestartAttempted) {
      // Retry already failed — let StockfishClient expose status='error' for manual Restart.
      return false;
    }

    const ownerId = this.activeOwner;
    const variant = this.currentVariant ?? this.lastVariant;
    this.autoRestartAttempted = true;
    console.warn('[StockfishService] Active worker crashed; attempting 1 automatic restart.', {
      ownerId,
      variant,
      message,
    });

    void this.performRestart(ownerId, variant, true).catch((err) => {
      if (err instanceof EngineNotDownloadedError) {
        this.lastStatus = 'error';
        this.lastStatusMessage = err.message;
        if (this.activeOwner === ownerId) {
          this.ownerCallbacks.get(ownerId)?.onStatus?.('error', err.message);
        }
        return;
      }
      if (this.lastStatus !== 'error') {
        const errMsg =
          err instanceof Error && err.message && !err.message.toLowerCase().includes('[object object]')
            ? err.message
            : message;
        this.lastStatus = 'error';
        this.lastStatusMessage = errMsg;
        if (this.activeOwner === ownerId) {
          this.ownerCallbacks.get(ownerId)?.onStatus?.('error', errMsg);
        }
      }
    });

    return true;
  }

  private async performRestart(
    ownerId: string,
    variant: StockfishVariant,
    silent: boolean
  ): Promise<void> {
    this.intentionalTeardown = true;
    try {
      this.client?.dispose();
      this.client = null;
      this.initPromise = null;
      this.currentVariant = null;
    } finally {
      this.intentionalTeardown = false;
    }

    this.activeOwner = ownerId;
    return this.loadVariant(ownerId, variant, silent);
  }

  getVariant(): StockfishVariant {
    return this.currentVariant ?? this.lastVariant;
  }

  getStatus(): EngineStatus {
    return this.lastStatus;
  }

  isOwner(ownerId: string): boolean {
    return this.activeOwner === ownerId;
  }

  isReady(): boolean {
    return Boolean(this.client?.isReady());
  }

  /**
   * Acquires ownership of the shared Stockfish worker for `ownerId`.
   * Automatically stops any previous owner's in-flight search before routing callbacks.
   * Lazily initializes (or switches) the WASM variant only when needed.
   */
  async acquire(
    ownerId: string,
    callbacks: StockfishOwnerCallbacks,
    variant: StockfishVariant = this.currentVariant ?? 'lite'
  ): Promise<void> {
    const existing = this.ownerCallbacks.get(ownerId);
    this.ownerCallbacks.set(
      ownerId,
      existing && callbacks.onUpdate === undefined
        ? { ...callbacks, onUpdate: existing.onUpdate }
        : callbacks
    );

    const client = this.ensureClient();
    const switchingOwner = this.activeOwner !== ownerId;

    if (switchingOwner) {
      if (this.activeOwner && client.isReady()) {
        client.stop();
      }
      this.activeOwner = ownerId;
    }

    if (this.currentVariant === variant && client.isReady()) {
      this.lastStatus = 'ready';
      callbacks.onStatus?.('ready', 'Ready');
      return;
    }

    if (this.currentVariant === variant && this.initPromise) {
      callbacks.onStatus?.(
        'loading',
        this.lastStatusMessage ??
          (variant === 'full' ? 'Loading Stockfish 19 Full...' : 'Loading Stockfish 19 Lite...')
      );
      return this.initPromise;
    }

    return this.loadVariant(ownerId, variant);
  }

  /**
   * Updates callbacks for an already-registered owner without disrupting ownership.
   */
  updateCallbacks(ownerId: string, callbacks: StockfishOwnerCallbacks): void {
    this.ownerCallbacks.set(ownerId, callbacks);
  }

  /**
   * Disposes any crashed/existing client, clears init state, and cleanly re-initializes
   * Stockfish for `ownerId`.
   */
  async restart(ownerId: string, variant?: StockfishVariant): Promise<void> {
    const targetVariant = variant ?? this.currentVariant ?? this.lastVariant;
    this.autoRestartAttempted = false;
    return this.performRestart(ownerId, targetVariant, false);
  }

  /**
   * Switches between Stockfish 19 Lite and Full on demand.
   */
  async setVariant(ownerId: string, variant: StockfishVariant): Promise<void> {
    const client = this.ensureClient();
    if (this.activeOwner !== ownerId) {
      if (this.activeOwner && client.isReady()) {
        client.stop();
      }
      this.activeOwner = ownerId;
    }

    if (this.currentVariant === variant && client.isReady()) {
      this.ownerCallbacks.get(ownerId)?.onStatus?.('ready', 'Ready');
      return;
    }

    return this.loadVariant(ownerId, variant);
  }

  private async loadVariant(
    ownerId: string,
    variant: StockfishVariant,
    silent = false
  ): Promise<void> {
    const client = this.ensureClient();
    this.currentVariant = variant;
    this.lastVariant = variant;
    const msg = silent
      ? variant === 'full'
        ? 'Restarting Stockfish 19 Full...'
        : 'Restarting Stockfish 19 Lite...'
      : variant === 'full'
        ? 'Loading Stockfish 19 Full...'
        : 'Loading Stockfish 19 Lite...';
    this.lastStatus = 'loading';
    this.lastStatusMessage = msg;
    if (this.activeOwner === ownerId) {
      this.ownerCallbacks.get(ownerId)?.onStatus?.('loading', msg);
    }

    const promise = client
      .init(variant)
      .then(() => {
        if (this.client === client && this.currentVariant === variant) {
          this.initPromise = null;
        }
      })
      .catch((err) => {
        if (this.client === client && this.currentVariant === variant) {
          this.initPromise = null;
          this.currentVariant = null;
        }
        throw err;
      });

    this.initPromise = promise;
    return promise;
  }

  /**
   * Stops the active search if owned by `ownerId`.
   */
  stop(ownerId: string): void {
    if (this.activeOwner !== ownerId) return;
    this.client?.stop();
  }

  /**
   * Releases ownership when a workspace hides or unmounts, stopping live searches cleanly
   * while keeping the Stockfish WASM worker warm for instant reuse across tabs.
   */
  release(ownerId: string): void {
    this.ownerCallbacks.delete(ownerId);
    if (this.activeOwner === ownerId) {
      this.client?.stop();
      this.activeOwner = null;
    }
  }

  /**
   * Terminates an active Full worker cleanly when the cached Full WASM is deleted.
   */
  resetToLiteIfFullCleared(): void {
    if (this.currentVariant === 'full' || this.lastVariant === 'full') {
      this.intentionalTeardown = true;
      try {
        this.currentVariant = null;
        this.lastVariant = 'lite';
        this.initPromise = null;
        this.autoRestartAttempted = false;
        this.client?.dispose();
        this.client = null;
        this.lastStatus = 'idle';
        this.lastStatusMessage = undefined;
      } finally {
        this.intentionalTeardown = false;
      }
    }
  }

  analyzePosition(ownerId: string, fen: string, depth = 18, multiPv = 3): void {
    if (this.activeOwner !== ownerId) return;
    this.client?.analyzePosition(fen, depth, multiPv);
  }

  evaluateSinglePosition(
    ownerId: string,
    fen: string,
    depth = 11,
    multiPv = 2
  ): Promise<SingleEvalResult | null> {
    if (this.activeOwner !== ownerId || !this.client) return Promise.resolve(null);
    return this.client.evaluateSinglePosition(fen, depth, multiPv);
  }

  findThreatMove(ownerId: string, fen: string, depth = 9): Promise<ThreatMoveResult | null> {
    if (this.activeOwner !== ownerId || !this.client) return Promise.resolve(null);
    return this.client.findThreatMove(fen, depth);
  }

  findBotMove(ownerId: string, fen: string, profile: BotProfile): Promise<BotMoveResult | null> {
    if (this.activeOwner !== ownerId || !this.client) return Promise.resolve(null);
    return this.client.findBotMove(fen, profile);
  }
}

export const stockfishService = new StockfishService();
