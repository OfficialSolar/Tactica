import React, { useMemo } from 'react';
import { AnalysisNode } from '../../types/chess';
import { AnalysisTree } from '../../utils/analysisTree';
import { CLASSIFICATION_META } from '../../utils/moveClassification';
import { getMoveLabelMeta } from './analysisHelpers';

interface MoveTreeViewProps {
  tree: AnalysisTree;
  currentNodeId: string;
  activeMoveBtnRef: React.MutableRefObject<HTMLButtonElement | null>;
  onSelectNode: (nodeId: string) => void;
}

export const MoveTreeView: React.FC<MoveTreeViewProps> = React.memo(
  ({ tree, currentNodeId, activeMoveBtnRef, onSelectNode }) => {
    const rendered = useMemo(() => {
      const rootNode = tree.nodes[tree.rootId];
      if (!rootNode || rootNode.children.length === 0) return null;

      const renderBranch = (startNodeId: string, isVariation: boolean): React.ReactNode => {
        const items: React.ReactNode[] = [];
        let curId: string | undefined = startNodeId;
        let forceMoveNumber = true;
        let safety = 0;

        while (curId && safety < 500) {
          safety++;
          const node: AnalysisNode | undefined = tree.nodes[curId];
          if (!node || !node.move || !node.parentId) break;
          const parent: AnalysisNode | undefined = tree.nodes[node.parentId];
          if (!parent) break;

          const { moveNum, isWhite } = getMoveLabelMeta(parent.fen);
          const isActive = node.id === currentNodeId;
          const cls = node.review?.classification;
          const clsMeta = cls ? CLASSIFICATION_META[cls] : null;
          const showNumber = isWhite || forceMoveNumber;

          items.push(
            <span key={node.id} className="inline-flex items-baseline">
              {showNumber && (
                <span className="text-[11px] font-mono text-[#8A92A0] dark:text-[#6E7681] mr-0.5 select-none">
                  {isWhite ? `${moveNum}.` : `${moveNum}...`}
                </span>
              )}
              <button
                ref={isActive ? activeMoveBtnRef : undefined}
                type="button"
                onClick={() => onSelectNode(node.id)}
                className={`px-1 py-0.5 rounded text-[12px] font-mono transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#2F6F4E] text-white font-semibold'
                    : isVariation
                    ? 'text-[#525866] dark:text-[#9CA3AF] hover:bg-[#ECEEEB] dark:hover:bg-[#242B35]'
                    : 'text-[#111827] dark:text-[#E6EDF3] hover:bg-[#ECEEEB] dark:hover:bg-[#242B35]'
                }`}
              >
                {node.move.san}
                {clsMeta && cls && cls !== 'good' && cls !== 'best' && (
                  <span
                    className={`ml-0.5 font-semibold ${
                      isActive ? 'text-white/95' : clsMeta.textClass
                    }`}
                  >
                    {cls === 'book' ? '' : clsMeta.symbol}
                  </span>
                )}
              </button>
            </span>
          );

          forceMoveNumber = false;

          // Render sibling variations branching off parent uniformly after node,
          // regardless of whether we're in the main line or a nested variation.
          if (parent.children.length > 1 && parent.children[0] === node.id) {
            const siblings = parent.children.slice(1);
            for (const sibId of siblings) {
              items.push(
                <span
                  key={`var-${sibId}`}
                  className={
                    isVariation
                      ? 'inline-flex flex-wrap items-baseline gap-x-1 mx-0.5'
                      : 'inline-flex flex-wrap items-baseline gap-x-1 gap-y-0.5 mx-1 px-1.5 py-0.5 rounded bg-[#F3F4F2] dark:bg-[#0E1116] text-[11px] text-[#6B7280] dark:text-[#8B949E]'
                  }
                >
                  <span className="select-none opacity-65">(</span>
                  {renderBranch(sibId, true)}
                  <span className="select-none opacity-65">)</span>
                </span>
              );
            }
            // Force move number (e.g. N...) on the next move after a variation block
            forceMoveNumber = true;
          }

          curId = node.children[0];
        }

        return items;
      };

      return renderBranch(rootNode.children[0], false);
    }, [tree, currentNodeId, activeMoveBtnRef, onSelectNode]);

    if (!rendered) {
      return (
        <p className="text-xs text-[#6B7280] dark:text-[#8B949E] py-8 text-center">
          Play moves for either side on the board, click a Stockfish line, or load a PGN.
        </p>
      );
    }

    return <div className="flex flex-wrap items-baseline gap-x-1 gap-y-1">{rendered}</div>;
  }
);

MoveTreeView.displayName = 'MoveTreeView';
