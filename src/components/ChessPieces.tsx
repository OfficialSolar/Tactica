import React, { useState } from 'react';

interface ChessPieceProps {
  color: 'w' | 'b';
  type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  className?: string;
  disableShadow?: boolean;
}

const BASE_URL = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

export function assetUrl(relativePath: string): string {
  const base = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
  return `${base}${relativePath.replace(/^\/+/, '')}`;
}

export const PIECE_SPRITES: Record<'w' | 'b', Record<'p' | 'n' | 'b' | 'r' | 'q' | 'k', string>> = {
  w: {
    k: assetUrl('assets/aistudio/White_King.png_ba1e0c4e.png'),
    q: assetUrl('assets/aistudio/White_Queen.png_f61f8b19.png'),
    r: assetUrl('assets/aistudio/White_Rook.png_a65e688c.png'),
    b: assetUrl('assets/aistudio/White_Bishop.png_4545ec79.png'),
    n: assetUrl('assets/aistudio/White_Knight.png_ac893e1b.png'),
    p: assetUrl('assets/aistudio/White_Pawn.png_fa95a806.png'),
  },
  b: {
    k: assetUrl('assets/aistudio/Black_King.png_2e615dc7.png'),
    q: assetUrl('assets/aistudio/Black_Queen.png_a22d929f.png'),
    r: assetUrl('assets/aistudio/Black_Rook.png_d25adb17.png'),
    b: assetUrl('assets/aistudio/Black_Bishop.png_36290da7.png'),
    n: assetUrl('assets/aistudio/Black_Knight.png_97314ab4.png'),
    p: assetUrl('assets/aistudio/Black_Pawn.png_7b3948cf.png'),
  },
};

// Preload all 12 piece sprites once so moves, captures, and promotions never flash an old or missing sprite
if (typeof window !== 'undefined') {
  for (const side of ['w', 'b'] as const) {
    for (const type of ['k', 'q', 'r', 'b', 'n', 'p'] as const) {
      const img = new Image();
      img.decoding = 'sync';
      img.src = PIECE_SPRITES[side][type];
    }
  }
}

const blockNativeInteraction = (e: React.SyntheticEvent) => {
  e.preventDefault();
};

/**
 * Renders the local tirth3575 2D Chess Asset Pack PNG sprites with automatic
 * vector SVG fallback so no piece ever renders broken.
 */
export const ChessPiece: React.FC<ChessPieceProps> = React.memo(
  ({ color, type, className, disableShadow = false }) => {
    const [imgFailed, setImgFailed] = useState(false);
    const src = PIECE_SPRITES[color][type];

    if (!imgFailed) {
      return (
        <img
          src={src}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="sync"
          onContextMenu={blockNativeInteraction}
          onDragStart={blockNativeInteraction}
          onError={() => setImgFailed(true)}
          className={`object-contain pointer-events-none select-none chess-piece-static ${className ?? ''}`}
          style={{
            filter: disableShadow ? undefined : 'drop-shadow(0 1.5px 1.5px rgba(0, 0, 0, 0.2))',
            WebkitTouchCallout: 'none',
            WebkitUserSelect: 'none',
          }}
        />
      );
    }

    // Resilient crisp Staunton SVG fallback
    const isWhite = color === 'w';
    const fill = isWhite ? '#FFFFFF' : '#1E242B';
    const stroke = isWhite ? '#1E242B' : '#11161B';
    const detailStroke = isWhite ? '#1E242B' : '#E5E9F0';

    return (
      <svg
        viewBox="0 0 45 45"
        className={`pointer-events-none select-none chess-piece-static ${className ?? ''}`}
        aria-hidden="true"
        onContextMenu={blockNativeInteraction}
        style={{
          filter: disableShadow ? undefined : 'drop-shadow(0 1.5px 1.5px rgba(0, 0, 0, 0.22))',
          WebkitTouchCallout: 'none',
          WebkitUserSelect: 'none',
        }}
      >
      {type === 'p' && (
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
      {type === 'r' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
        </g>
      )}
      {type === 'n' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
        </g>
      )}
      {type === 'b' && (
        <g fill="none" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <g fill={fill}>
            <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
            <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
            <circle cx="22.5" cy="8" r="2.5" />
          </g>
          <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke={detailStroke} />
        </g>
      )}
      {type === 'q' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="12" r="2.5" />
          <circle cx="14" cy="9" r="2.5" />
          <circle cx="22.5" cy="8" r="2.5" />
          <circle cx="31" cy="9" r="2.5" />
          <circle cx="39" cy="12" r="2.5" />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
        </g>
      )}
      {type === 'k' && (
        <g fill="none" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 11.63V6M20 8h5" stroke={stroke} />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill={fill} />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" fill={fill} />
        </g>
      )}
    </svg>
  );
});

ChessPiece.displayName = 'ChessPiece';
