import React from 'react';
import { MoveClassification } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/moveClassification';

interface MoveIconProps {
  classification: MoveClassification;
  className?: string;
  withBorder?: boolean;
}

/**
 * Crisp Chess.com-inspired circular move classification icons (100% inline SVG).
 */
export const MoveIcon: React.FC<MoveIconProps> = React.memo(({
  classification,
  className = 'w-4 h-4',
  withBorder = false,
}) => {
  const meta = CLASSIFICATION_META[classification];

  return (
    <svg
      viewBox="0 0 36 36"
      className={className}
      aria-label={meta.label}
      role="img"
    >
      {/* Solid colored circle with optional subtle light rim for on-board contrast */}
      <circle
        cx="18"
        cy="18"
        r={withBorder ? '16.5' : '17.5'}
        fill={meta.badgeBg}
        stroke={withBorder ? 'rgba(255,255,255,0.92)' : 'none'}
        strokeWidth={withBorder ? '2' : '0'}
      />

      {/* Brilliant: bold double exclamation (!!) */}
      {classification === 'brilliant' && (
        <g fill="#FFFFFF">
          <path d="M11.6 8.5h4.3l-.9 12.1h-2.5l-.9-12.1zm.2 14.3h3.9v4.1h-3.9v-4.1z" />
          <path d="M20.1 8.5h4.3l-.9 12.1h-2.5l-.9-12.1zm.2 14.3h3.9v4.1h-3.9v-4.1z" />
        </g>
      )}

      {/* Great: bold single exclamation (!) */}
      {classification === 'great' && (
        <g fill="#FFFFFF">
          <path d="M15.4 8.2h5.2l-1.1 12.6h-3l-1.1-12.6zm.2 14.9h4.8v4.6h-4.8v-4.6z" />
        </g>
      )}

      {/* Best: solid crisp five-point star */}
      {classification === 'best' && (
        <path
          fill="#FFFFFF"
          d="M18 7.6l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L18 22.8l-6.1 3.4 1.4-6.8-5.1-4.7 6.9-.8L18 7.6z"
        />
      )}

      {/* Good: bold rounded checkmark */}
      {classification === 'good' && (
        <path
          d="M10.8 18.6l4.7 4.7 9.7-10.2"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {/* Book: open book silhouette */}
      {classification === 'book' && (
        <g fill="#FFFFFF">
          <path d="M17.1 12.2c-2.2-1.4-5.1-1.9-8-1.5v13.8c2.9-.4 5.8.1 8 1.5V12.2z" />
          <path d="M18.9 12.2c2.2-1.4 5.1-1.9 8-1.5v13.8c-2.9-.4-5.8.1-8 1.5V12.2z" />
          <rect x="17.2" y="12.2" width="1.6" height="14" opacity="0.25" />
        </g>
      )}

      {/* Inaccuracy: ?! */}
      {classification === 'inaccuracy' && (
        <g fill="#FFFFFF">
          <path d="M10.2 12.9c.3-2.9 2.6-4.7 5.6-4.7 3.2 0 5.3 1.7 5.3 4.3 0 2-1.1 3.2-2.7 4.1-1.3.7-1.7 1.2-1.7 2.5v.8h-3.2v-1c0-2.1.8-3.3 2.3-4.1 1.2-.7 1.7-1.2 1.7-2.2 0-1-.7-1.7-1.9-1.7-1.3 0-2 .7-2.2 2.1l-3.2-.1zm3.1 9.8h3.7v4h-3.7v-4z" />
          <path d="M22.9 8.6h3.8l-.8 11.7h-2.2l-.8-11.7zm.1 14.1h3.6v4h-3.6v-4z" />
        </g>
      )}

      {/* Mistake: bold single question mark (?) */}
      {classification === 'mistake' && (
        <g fill="#FFFFFF">
          <path d="M11.6 13.6c.3-3.4 2.9-5.6 6.7-5.6 3.7 0 6.2 2 6.2 5.1 0 2.3-1.2 3.7-3.1 4.7-1.5.8-1.9 1.4-1.9 2.9v.8h-3.8v-1c0-2.4.9-3.8 2.7-4.8 1.4-.8 2-1.4 2-2.6 0-1.2-.8-2-2.2-2-1.5 0-2.4.8-2.6 2.5h-4zm4.1 10.1h4.4v4.4h-4.4v-4.4z" />
        </g>
      )}

      {/* Miss: crisp bold cross (X) */}
      {classification === 'miss' && (
        <path
          d="M11.8 11.8l12.4 12.4M24.2 11.8L11.8 24.2"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
      )}

      {/* Blunder: bold double question marks (??) */}
      {classification === 'blunder' && (
        <g fill="#FFFFFF">
          <path d="M7.6 13.4c.2-2.8 2.2-4.6 4.9-4.6 2.7 0 4.6 1.6 4.6 4.2 0 1.9-.9 3-2.3 3.8-1.1.6-1.4 1.1-1.4 2.2v.6h-2.9v-.8c0-1.9.7-3 2-3.8 1-.6 1.4-1.1 1.4-2 0-.9-.6-1.5-1.6-1.5-1.1 0-1.7.6-1.9 1.9H7.6zm2.9 9.4h3.4v3.8h-3.4v-3.8z" />
          <path d="M18.9 13.4c.2-2.8 2.2-4.6 4.9-4.6 2.7 0 4.6 1.6 4.6 4.2 0 1.9-.9 3-2.3 3.8-1.1.6-1.4 1.1-1.4 2.2v.6h-2.9v-.8c0-1.9.7-3 2-3.8 1-.6 1.4-1.1 1.4-2 0-.9-.6-1.5-1.6-1.5-1.1 0-1.7.6-1.9 1.9h-2.8zm2.9 9.4h3.4v3.8h-3.4v-3.8z" />
        </g>
      )}
    </svg>
  );
});

MoveIcon.displayName = 'MoveIcon';
