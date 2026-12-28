import React, { useId, useMemo } from 'react';
import { AnalysisNode, MoveClassification } from '../types/chess';
import { evalToWhiteWinProb } from '../utils/analysisTree';
import { CLASSIFICATION_META } from '../utils/moveClassification';

interface GameReviewGraphProps {
  mainLineNodes: AnalysisNode[];
  activeNodeId: string;
  onSelectNode: (nodeId: string) => void;
}

const DOT_CLASSES = new Set<MoveClassification>([
  'brilliant',
  'great',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
]);

export const GameReviewGraph: React.FC<GameReviewGraphProps> = React.memo(({
  mainLineNodes,
  activeNodeId,
  onSelectNode,
}) => {
  const uid = useId().replace(/:/g, '');
  const whiteClipId = `eval-white-clip-${uid}`;
  const blackClipId = `eval-black-clip-${uid}`;

  const points = useMemo(() => {
    const pts: Array<{
      nodeId: string;
      index: number;
      winProb: number;
      classification?: MoveClassification;
    }> = [];

    for (let i = 0; i < mainLineNodes.length; i++) {
      const node = mainLineNodes[i];
      if (!node.review) continue;
      const winProb = evalToWhiteWinProb(node.review.scoreCp, node.review.mateIn);
      pts.push({
        nodeId: node.id,
        index: i,
        winProb,
        classification: node.review.classification,
      });
    }

    return pts;
  }, [mainLineNodes]);

  if (points.length < 2) return null;

  const width = 320;
  const height = 74;
  const padX = 4;
  const padY = 5;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const maxIndex = Math.max(1, mainLineNodes.length - 1);

  const toX = (idx: number) => padX + (idx / maxIndex) * plotW;
  const toY = (winProb: number) => padY + ((100 - winProb) / 100) * plotH;
  const midY = padY + plotH / 2;

  const linePoints = points.map((p) => `${toX(p.index).toFixed(1)},${toY(p.winProb).toFixed(1)}`).join(' ');

  const firstX = toX(points[0].index).toFixed(1);
  const lastX = toX(points[points.length - 1].index).toFixed(1);
  const areaPath = `M ${firstX} ${midY.toFixed(1)} L ${points
    .map((p) => `${toX(p.index).toFixed(1)} ${toY(p.winProb).toFixed(1)}`)
    .join(' L ')} L ${lastX} ${midY.toFixed(1)} Z`;

  const activePoint = points.find((p) => p.nodeId === activeNodeId) ?? null;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * width;
    const relX = Math.max(0, Math.min(1, (svgX - padX) / plotW));
    const targetIdx = Math.round(relX * maxIndex);
    // Snap to closest reviewed node
    let closest = points[0];
    let bestDist = Infinity;
    for (const p of points) {
      const dist = Math.abs(p.index - targetIdx);
      if (dist < bestDist) {
        bestDist = dist;
        closest = p;
      }
    }
    if (closest) onSelectNode(closest.nodeId);
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      onClick={handleSvgClick}
      role="img"
      aria-label="Game evaluation graph. Click anywhere to jump to that move."
      className="w-full h-[74px] rounded-lg bg-[#20242A] dark:bg-[#0D1117] border border-[#E4E7EC] dark:border-[#242B35] cursor-pointer overflow-hidden"
    >
      <defs>
        <clipPath id={whiteClipId}>
          <rect x={0} y={0} width={width} height={midY} />
        </clipPath>
        <clipPath id={blackClipId}>
          <rect x={0} y={midY} width={width} height={height - midY} />
        </clipPath>
      </defs>

      {/* White advantage fill (above 50%) */}
      <path d={areaPath} fill="#EEF0EC" fillOpacity={0.92} clipPath={`url(#${whiteClipId})`} />

      {/* Black advantage fill (below 50%) */}
      <path d={areaPath} fill="#3B424D" fillOpacity={0.95} clipPath={`url(#${blackClipId})`} />

      {/* 50% equilibrium line */}
      <line
        x1={padX}
        y1={midY}
        x2={width - padX}
        y2={midY}
        stroke="rgba(148, 163, 184, 0.4)"
        strokeWidth={1}
        strokeDasharray="2 2"
      />

      {/* Eval curve */}
      <polyline
        fill="none"
        stroke="#10B981"
        strokeWidth={1.6}
        strokeLinejoin="round"
        strokeLinecap="round"
        points={linePoints}
      />

      {/* Notable move markers (Brilliant / Great / Inaccuracy / Mistake / Miss / Blunder) */}
      {points.map((p) => {
        if (!p.classification || !DOT_CLASSES.has(p.classification)) return null;
        const fill = CLASSIFICATION_META[p.classification].badgeBg;
        return (
          <circle
            key={p.nodeId}
            cx={toX(p.index)}
            cy={toY(p.winProb)}
            r={2.5}
            fill={fill}
            stroke="#0D1117"
            strokeWidth={0.8}
          />
        );
      })}

      {/* Active ply vertical cursor */}
      {activePoint && (
        <g>
          <line
            x1={toX(activePoint.index)}
            y1={0}
            x2={toX(activePoint.index)}
            y2={height}
            stroke="#10B981"
            strokeWidth={1.25}
            strokeOpacity={0.85}
          />
          <circle
            cx={toX(activePoint.index)}
            cy={toY(activePoint.winProb)}
            r={3.4}
            fill="#10B981"
            stroke="#FFFFFF"
            strokeWidth={1.2}
          />
        </g>
      )}
    </svg>
  );
});

GameReviewGraph.displayName = 'GameReviewGraph';
