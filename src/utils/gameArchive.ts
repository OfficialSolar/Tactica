import { SavedGameRecord } from '../types/chess';

const ARCHIVE_KEY = 'tactica_game_archive_v1';
const MAX_SAVED_GAMES = 50;

export function sanitizeSavedGame(raw: unknown): SavedGameRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Partial<SavedGameRecord>;
  if (typeof g.id !== 'string' || !g.id.trim()) return null;
  if (g.mode !== 'local' && g.mode !== 'bot') return null;
  if (g.result !== '1-0' && g.result !== '0-1' && g.result !== '1/2-1/2') return null;
  if (typeof g.pgn !== 'string' || !g.pgn.trim()) return null;

  return {
    id: g.id.slice(0, 64),
    playedAt:
      typeof g.playedAt === 'string' && g.playedAt.length <= 64
        ? g.playedAt
        : new Date().toISOString(),
    mode: g.mode,
    botElo:
      g.mode === 'bot' && typeof g.botElo === 'number' && Number.isFinite(g.botElo)
        ? Math.round(Math.max(100, Math.min(4000, g.botElo)))
        : undefined,
    humanSide: g.humanSide === 'w' || g.humanSide === 'b' ? g.humanSide : undefined,
    result: g.result,
    resultText:
      typeof g.resultText === 'string' && g.resultText.trim()
        ? g.resultText.slice(0, 80)
        : g.result === '1/2-1/2'
        ? 'Draw'
        : `${g.result === '1-0' ? 'White' : 'Black'} won`,
    openingName:
      typeof g.openingName === 'string' && g.openingName.trim()
        ? g.openingName.slice(0, 100)
        : undefined,
    moveCount:
      typeof g.moveCount === 'number' && Number.isFinite(g.moveCount)
        ? Math.max(0, Math.round(g.moveCount))
        : 0,
    pgn: g.pgn.slice(0, 20000),
  };
}

export function sanitizeGameArchive(raw: unknown): SavedGameRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedGameRecord[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const clean = sanitizeSavedGame(item);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    out.push(clean);
    if (out.length >= MAX_SAVED_GAMES) break;
  }
  return out;
}

export function loadSavedGames(): SavedGameRecord[] {
  try {
    const raw = localStorage.getItem(ARCHIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return sanitizeGameArchive(parsed);
  } catch {
    return [];
  }
}

export function saveGamesArchive(games: SavedGameRecord[]): void {
  let slice = games.slice(0, MAX_SAVED_GAMES);
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      localStorage.setItem(ARCHIVE_KEY, JSON.stringify(slice));
      return;
    } catch (err) {
      const isQuota =
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
      if (!isQuota || slice.length === 0) return;
      slice = slice.slice(0, Math.floor(slice.length * 0.7));
    }
  }
}

export function appendSavedGame(
  record: Omit<SavedGameRecord, 'id' | 'playedAt'> & { id?: string; playedAt?: string },
  current?: SavedGameRecord[]
): SavedGameRecord[] {
  const entry: SavedGameRecord = {
    ...record,
    id:
      record.id ??
      `game_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    playedAt: record.playedAt ?? new Date().toISOString(),
  };
  const existing = current ?? loadSavedGames();
  const next = [entry, ...existing.filter((g) => g.id !== entry.id)].slice(
    0,
    MAX_SAVED_GAMES
  );
  saveGamesArchive(next);
  return next;
}

export function deleteSavedGame(id: string, current?: SavedGameRecord[]): SavedGameRecord[] {
  const existing = current ?? loadSavedGames();
  const next = existing.filter((g) => g.id !== id);
  saveGamesArchive(next);
  return next;
}

export function clearSavedGames(): SavedGameRecord[] {
  saveGamesArchive([]);
  return [];
}

export function formatRelativeDate(isoDate: string): string {
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return isoDate.slice(0, 10);
  }
}
