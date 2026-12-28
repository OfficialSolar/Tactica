import React from 'react';
import { Eraser, Hand } from 'lucide-react';
import { Side } from '../../types/chess';
import { CastlingRights, EditorPiece, PieceType } from '../../utils/boardEditor';
import { ChessPiece } from '../ChessPieces';

export type EditorTool =
  | { kind: 'place'; piece: EditorPiece }
  | { kind: 'move' }
  | { kind: 'erase' };

const PIECE_ORDER: PieceType[] = ['k', 'q', 'r', 'b', 'n', 'p'];

interface AnalysisEditorPanelProps {
  editorTool: EditorTool;
  editorTurn: Side;
  editorCastling: CastlingRights;
  editorAvailableCastling: CastlingRights;
  editorFenInput: string;
  editorFenError: string | null;
  editorValidation: { valid: boolean; error?: string };
  onSetEditorTool: (tool: EditorTool) => void;
  onSetEditorTurn: (side: Side) => void;
  onToggleCastling: (flag: keyof CastlingRights) => void;
  onSetFenInput: (fen: string) => void;
  onEmptyBoard: () => void;
  onStartPosition: () => void;
  onFlipBoard: () => void;
  onLoadFen: () => void;
  onAnalyzeCustomPosition: () => void;
}

export const AnalysisEditorPanel: React.FC<AnalysisEditorPanelProps> = React.memo(
  ({
    editorTool,
    editorTurn,
    editorCastling,
    editorAvailableCastling,
    editorFenInput,
    editorFenError,
    editorValidation,
    onSetEditorTool,
    onSetEditorTurn,
    onToggleCastling,
    onSetFenInput,
    onEmptyBoard,
    onStartPosition,
    onFlipBoard,
    onLoadFen,
    onAnalyzeCustomPosition,
  }) => (
    <div className="p-4 space-y-4">
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onEmptyBoard}
          className="h-9 px-2 rounded-lg text-xs font-medium border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Empty Board
        </button>
        <button
          type="button"
          onClick={onStartPosition}
          className="h-9 px-2 rounded-lg text-xs font-medium border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Start Pos
        </button>
        <button
          type="button"
          onClick={onFlipBoard}
          className="h-9 px-2 rounded-lg text-xs font-medium border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Flip Board
        </button>
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
            Place Pieces
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSetEditorTool({ kind: 'move' })}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                editorTool.kind === 'move'
                  ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                  : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
              }`}
            >
              <Hand className="w-3 h-3" />
              Move
            </button>
            <button
              type="button"
              onClick={() => onSetEditorTool({ kind: 'erase' })}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                editorTool.kind === 'erase'
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
              }`}
            >
              <Eraser className="w-3 h-3" />
              Erase
            </button>
          </div>
        </div>

        <div className="grid grid-cols-6 gap-1.5">
          {PIECE_ORDER.map((type) => {
            const selected =
              editorTool.kind === 'place' &&
              editorTool.piece.color === 'w' &&
              editorTool.piece.type === type;
            return (
              <button
                key={`w-${type}`}
                type="button"
                aria-label={`Place White ${type.toUpperCase()}`}
                onClick={() => onSetEditorTool({ kind: 'place', piece: { color: 'w', type } })}
                className={`aspect-square rounded-lg flex items-center justify-center border transition-all cursor-pointer ${
                  selected
                    ? 'bg-[#2F6F4E]/15 border-[#2F6F4E] ring-1 ring-[#2F6F4E]'
                    : 'bg-[#F6F7F5] dark:bg-[#0E1116] border-[#E4E7EC] dark:border-[#242B35] hover:border-[#9CA3AF]'
                }`}
              >
                <ChessPiece color="w" type={type} className="w-[80%] h-[80%]" />
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-6 gap-1.5">
          {PIECE_ORDER.map((type) => {
            const selected =
              editorTool.kind === 'place' &&
              editorTool.piece.color === 'b' &&
              editorTool.piece.type === type;
            return (
              <button
                key={`b-${type}`}
                type="button"
                aria-label={`Place Black ${type.toUpperCase()}`}
                onClick={() => onSetEditorTool({ kind: 'place', piece: { color: 'b', type } })}
                className={`aspect-square rounded-lg flex items-center justify-center border transition-all cursor-pointer ${
                  selected
                    ? 'bg-[#2F6F4E]/15 border-[#2F6F4E] ring-1 ring-[#2F6F4E]'
                    : 'bg-[#F6F7F5] dark:bg-[#0E1116] border-[#E4E7EC] dark:border-[#242B35] hover:border-[#9CA3AF]'
                }`}
              >
                <ChessPiece color="b" type={type} className="w-[80%] h-[80%]" />
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">
          Click squares to place or toggle pieces. Right-click any square to erase.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#ECEEEB] dark:border-[#242B35]">
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
            Side to Move
          </span>
          <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#F2F4F1] dark:bg-[#0E1116]">
            {(
              [
                { value: 'w', label: 'White' },
                { value: 'b', label: 'Black' },
              ] as const
            ).map((side) => (
              <button
                key={side.value}
                type="button"
                onClick={() => onSetEditorTurn(side.value)}
                className={`py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer ${
                  editorTurn === side.value
                    ? 'bg-white dark:bg-[#1F2630] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                    : 'text-[#525866] dark:text-[#8B949E]'
                }`}
              >
                {side.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
            Castling
          </span>
          <div className="grid grid-cols-4 gap-1">
            {(['K', 'Q', 'k', 'q'] as const).map((flag) => {
              const available = editorAvailableCastling[flag];
              const active = available && editorCastling[flag];
              return (
                <button
                  key={flag}
                  type="button"
                  disabled={!available}
                  onClick={() => onToggleCastling(flag)}
                  title={
                    flag === 'K'
                      ? 'White kingside (O-O)'
                      : flag === 'Q'
                      ? 'White queenside (O-O-O)'
                      : flag === 'k'
                      ? 'Black kingside (O-O)'
                      : 'Black queenside (O-O-O)'
                  }
                  className={`h-8 rounded-md text-xs font-mono font-semibold border transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                    active
                      ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                      : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#525866] dark:text-[#8B949E]'
                  }`}
                >
                  {flag}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="space-y-1.5 pt-2 border-t border-[#ECEEEB] dark:border-[#242B35]">
        <label
          htmlFor="editor-fen-input"
          className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]"
        >
          FEN Position
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id="editor-fen-input"
            type="text"
            value={editorFenInput}
            onChange={(e) => onSetFenInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onLoadFen();
            }}
            spellCheck={false}
            className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116] border border-[#E4E7EC] dark:border-[#2A323E] text-[11px] font-mono text-[#111827] dark:text-[#E6EDF3] focus:outline-none focus:border-[#2F6F4E]"
          />
          <button
            type="button"
            onClick={onLoadFen}
            className="h-9 px-3 rounded-lg text-xs font-medium border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load
          </button>
        </div>
        {editorFenError && (
          <p className="text-[11px] text-rose-600 dark:text-rose-400">{editorFenError}</p>
        )}
      </div>

      <div className="space-y-2 pt-1">
        {!editorValidation.valid && (
          <p className="text-xs text-rose-600 dark:text-rose-400 leading-snug">
            {editorValidation.error}
          </p>
        )}
        <button
          type="button"
          disabled={!editorValidation.valid}
          onClick={onAnalyzeCustomPosition}
          className="w-full h-11 rounded-xl bg-[#2F6F4E] hover:bg-[#275D41] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors cursor-pointer"
        >
          Analyze Position
        </button>
      </div>
    </div>
  )
);

AnalysisEditorPanel.displayName = 'AnalysisEditorPanel';
