import React from 'react';
import { Side } from '../../types/chess';
import { ChessPiece } from '../ChessPieces';

export type BoardPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface FlyingPieceItem {
  id: string;
  fromCol: number;
  fromRow: number;
  toCol: number;
  toRow: number;
  dxValue: string;
  dyValue: string;
  toSq: string;
  color: Side;
  type: BoardPieceType;
}

export interface CaptureGhostItem {
  id: string;
  col: number;
  row: number;
  color: Side;
  type: BoardPieceType;
}

export interface ActiveFlightBatch {
  token: number;
  moving: FlyingPieceItem[];
  ghosts: CaptureGhostItem[];
  maskedSquares: Set<string>;
}

interface BoardFlightLayerProps {
  flight: ActiveFlightBatch;
  onComplete: (token: number) => void;
}

export const BoardFlightLayer: React.FC<BoardFlightLayerProps> = React.memo(
  ({ flight, onComplete }) => (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[25] overflow-hidden"
    >
      {flight.ghosts.map((g) => (
        <div
          key={g.id}
          style={{
            left: `${g.col * 12.5}%`,
            top: `${g.row * 12.5}%`,
            width: '12.5%',
            height: '12.5%',
          }}
          className="absolute flex items-center justify-center animate-capture-ghost"
        >
          <ChessPiece
            color={g.color}
            type={g.type}
            disableShadow={true}
            className="w-[86%] h-[86%] pointer-events-none"
          />
        </div>
      ))}
      {flight.moving.map((m, idx) => (
        <div
          key={m.id}
          onAnimationEnd={(e) => {
            if (idx !== 0 || e.target !== e.currentTarget) return;
            onComplete(flight.token);
          }}
          style={
            {
              left: `${m.toCol * 12.5}%`,
              top: `${m.toRow * 12.5}%`,
              width: '12.5%',
              height: '12.5%',
              '--glide-dx': m.dxValue,
              '--glide-dy': m.dyValue,
            } as React.CSSProperties
          }
          className="absolute flex items-center justify-center animate-piece-glide"
        >
          <ChessPiece
            color={m.color}
            type={m.type}
            disableShadow={true}
            className="w-[86%] h-[86%] pointer-events-none"
          />
        </div>
      ))}
    </div>
  )
);

BoardFlightLayer.displayName = 'BoardFlightLayer';
