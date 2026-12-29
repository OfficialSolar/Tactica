import React, { useCallback, useRef, useState } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  badge?: number | null;
  highlightBadge?: boolean;
  ariaLabel?: string;
}

interface SlidingSegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  role?: 'tablist' | 'radiogroup';
  size?: 'sm' | 'md';
  textClassName?: string;
  className?: string;
}

/**
 * Dynamic tactile segmented pill control where holding and dragging the thumb
 * continuously tracks the cursor with gentle press feedback and snaps smoothly on release.
 */
export function SlidingSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  role = 'tablist',
  size = 'md',
  textClassName,
  className = '',
}: SlidingSegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const previewIndexRef = useRef<number | null>(null);

  // Float position in [0, count - 1] while holding/dragging; null when resting on selected index
  const [dragPos, setDragPos] = useState<number | null>(null);
  const [isPressed, setIsPressed] = useState<boolean>(false);

  const count = options.length;
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const displayPos = dragPos !== null ? dragPos : selectedIndex;
  const highlightedIndex =
    dragPos !== null ? Math.min(count - 1, Math.max(0, Math.round(dragPos))) : selectedIndex;

  const clientXToFloatIndex = useCallback(
    (clientX: number): number => {
      const el = trackRef.current;
      if (!el || count <= 1) return 0;
      const rect = el.getBoundingClientRect();
      const pad = 4;
      const innerW = Math.max(1, rect.width - pad * 2);
      const segW = innerW / count;
      const raw = (clientX - rect.left - pad - segW / 2) / segW;
      return Math.max(0, Math.min(count - 1, raw));
    },
    [count]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || count <= 1) return;
      pointerIdRef.current = e.pointerId;
      dragStartXRef.current = e.clientX;
      isDraggingRef.current = false;
      previewIndexRef.current = null;
      setIsPressed(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unavailable
      }
      // Gently jump toward pointer if grabbed directly on another segment during hold
      const pos = clientXToFloatIndex(e.clientX);
      previewIndexRef.current = Math.min(count - 1, Math.max(0, Math.round(pos)));
      setDragPos(pos);
    },
    [clientXToFloatIndex, count]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (pointerIdRef.current !== e.pointerId) return;
      if (Math.abs(e.clientX - dragStartXRef.current) > 3) {
        isDraggingRef.current = true;
      }
      const pos = clientXToFloatIndex(e.clientX);
      previewIndexRef.current = Math.min(count - 1, Math.max(0, Math.round(pos)));
      setDragPos(pos);
    },
    [clientXToFloatIndex, count]
  );

  const finishPointer = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, commit: boolean) => {
      if (pointerIdRef.current !== e.pointerId) return;
      pointerIdRef.current = null;
      const targetIdx =
        commit && previewIndexRef.current !== null ? previewIndexRef.current : null;
      isDraggingRef.current = false;
      previewIndexRef.current = null;
      setIsPressed(false);
      setDragPos(null);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release errors
      }
      if (targetIdx !== null && options[targetIdx] && options[targetIdx].value !== value) {
        onChange(options[targetIdx].value);
      }
    },
    [onChange, options, value]
  );

  const isRadio = role === 'radiogroup';
  const heightCls = size === 'sm' ? 'h-8' : 'h-[34px]';
  const padCls = 'p-1';
  const thumbWidth = `calc((100% - 8px) / ${count})`;

  return (
    <div
      ref={trackRef}
      role={role}
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, true)}
      onPointerCancel={(e) => finishPointer(e, false)}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      className={`relative grid ${padCls} rounded-xl bg-[#F1F3F2] dark:bg-[#0E1116] border border-[#E9ECEF]/80 dark:border-[#1E242E] select-none touch-none cursor-pointer ${className}`}
    >
      {/* Dynamic floating picker thumb (tracks cursor continuously while held/dragged) */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-white dark:bg-[#212833] ring-1 ring-black/5 dark:ring-white/8 ${
          isPressed
            ? 'shadow-md'
            : 'shadow-xs'
        }`}
        style={{
          width: thumbWidth,
          transform: `translate3d(${displayPos * 100}%, 0, 0) scale(${isPressed ? 0.97 : 1}, ${isPressed ? 1.03 : 1})`,
          transition:
            dragPos !== null
              ? 'box-shadow 140ms ease, scale 140ms ease'
              : 'transform 240ms cubic-bezier(0.22, 1.18, 0.36, 1), box-shadow 160ms ease',
        }}
      />

      {options.map((opt, idx) => {
        const active = highlightedIndex === idx;
        const selected = opt.value === value;
        const sizeText = textClassName ?? (size === 'sm' ? 'text-[11px]' : 'text-xs');
        return (
          <button
            key={opt.value}
            type="button"
            role={isRadio ? 'radio' : 'tab'}
            aria-label={opt.ariaLabel}
            aria-selected={isRadio ? undefined : selected}
            aria-checked={isRadio ? selected : undefined}
            onClick={(e) => {
              e.currentTarget.blur();
              // Keyboard activation (detail === 0) or non-drag click fallback
              if (e.detail === 0 && opt.value !== value) {
                onChange(opt.value);
              }
            }}
            className={`relative z-10 ${heightCls} px-1 ${sizeText} rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 ${
              active
                ? 'text-[#111827] dark:text-[#F0F3F7] font-semibold'
                : 'text-[#525866] dark:text-[#8B949E] font-medium hover:text-[#111827] dark:hover:text-[#F0F3F7]'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
            {opt.badge !== undefined && opt.badge !== null && opt.badge > 0 && (
              <span
                className={`min-w-[16px] h-[16px] px-1 inline-flex items-center justify-center text-[10px] leading-none font-mono tabular-nums rounded-full ${
                  opt.highlightBadge
                    ? 'bg-[#2F6F4E]/15 text-[#2F6F4E] dark:bg-emerald-400/20 dark:text-emerald-300 font-semibold'
                    : 'bg-black/6 dark:bg-white/8 text-[#525866] dark:text-[#9CA3AF]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
