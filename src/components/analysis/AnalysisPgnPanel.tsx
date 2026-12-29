import React, { useRef, useState } from 'react';
import { Check, Copy, Download, FileUp } from 'lucide-react';
import { downloadPgnFile } from '../../utils/exportShare';
import { SlidingSegmentedControl } from '../SlidingSegmentedControl';

type ImportFormat = 'pgn' | 'fen';

interface AnalysisPgnPanelProps {
  pgnText: string;
  currentFen?: string;
  pgnError: string | null;
  copiedFlag: 'fen' | 'pgn' | null;
  canCopyPgn?: boolean;
  onChangePgn: (value: string) => void;
  onUploadFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onCopyPgn: () => void;
  onLoadPgn: () => void;
}

export const AnalysisPgnPanel: React.FC<AnalysisPgnPanelProps> = React.memo(
  ({
    pgnText,
    currentFen,
    pgnError,
    copiedFlag,
    canCopyPgn,
    onChangePgn,
    onUploadFile,
    onCopyPgn,
    onLoadPgn,
  }) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [format, setFormat] = useState<ImportFormat>('pgn');
    const copyDisabled = canCopyPgn !== undefined ? !canCopyPgn : !pgnText.trim();
    const canExport =
      format === 'fen'
        ? Boolean((currentFen || pgnText).trim())
        : !copyDisabled;

    const handleExport = () => {
      if (format === 'fen') {
        const text = (pgnText.trim().split('/').length === 8 ? pgnText : currentFen ?? '').trim();
        if (!text) return;
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'tactica-position.fen';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      if (pgnText.trim()) downloadPgnFile(pgnText.trim(), 'tactica-analysis.pgn');
    };

    return (
      <div className="p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="w-[120px] shrink-0">
            <SlidingSegmentedControl<ImportFormat>
              ariaLabel="Import format"
              size="sm"
              textClassName="text-[11px]"
              value={format}
              onChange={setFormat}
              options={[
                { value: 'pgn', label: 'PGN' },
                { value: 'fen', label: 'FEN' },
              ]}
            />
          </div>
          <div className="flex items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pgn,.fen,.txt"
              onChange={onUploadFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" />
              Upload
            </button>
            <button
              type="button"
              disabled={!canExport}
              onClick={handleExport}
              title={format === 'fen' ? 'Export .fen file' : 'Export .pgn file'}
              className="h-9 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export
            </button>
            <button
              type="button"
              disabled={copyDisabled}
              onClick={onCopyPgn}
              className="h-9 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedFlag === 'pgn' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedFlag === 'pgn' ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        <textarea
          value={pgnText}
          onChange={(e) => onChangePgn(e.target.value)}
          rows={9}
          placeholder={
            format === 'fen'
              ? 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'
              : '[Event "Friendly Game"]\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...'
          }
          spellCheck={false}
          className="w-full p-3 rounded-xl bg-[#F6F7F5] dark:bg-[#0E1116] border border-[#E4E7EC] dark:border-[#2A323E] text-xs font-mono text-[#111827] dark:text-[#E6EDF3] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6E7681] focus:outline-none focus:border-[#2F6F4E] resize-none"
        />

        {pgnError && (
          <p className="text-xs text-rose-600 dark:text-rose-400 leading-snug">{pgnError}</p>
        )}

        <button
          type="button"
          onClick={onLoadPgn}
          className="w-full h-11 rounded-xl bg-[#2F6F4E] hover:bg-[#275D41] text-white text-sm font-medium transition-colors cursor-pointer"
        >
          {format === 'fen' ? 'Load into Analysis' : 'Load into Analysis'}
        </button>

        <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] leading-relaxed">
          Paste either a <strong className="font-medium text-[#374151] dark:text-[#C9D1D9]">PGN</strong>{' '}
          or <strong className="font-medium text-[#374151] dark:text-[#C9D1D9]">FEN</strong> — Tactica
          auto-detects the format on load.
        </p>
      </div>
    );
  }
);

AnalysisPgnPanel.displayName = 'AnalysisPgnPanel';
