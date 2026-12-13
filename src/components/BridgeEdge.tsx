import {
  BaseEdge,
  getSmoothStepPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import type { DependencyEdge, LinkType } from '../types/mcu';

export interface BridgeEdgeData extends Record<string, unknown> {
  dependency: DependencyEdge;
  isCrossLane: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  isSelected: boolean;
  isHovered: boolean;
  stepOffset?: number;
}

export type BridgeFlowEdge = Edge<BridgeEdgeData, 'bridgeEdge'>;

const LINK_COLOR: Record<LinkType, string> = {
  sequel: '#64748b',
  mcu_thread: '#f43f5e',
  multiverse_bridge: '#f59e0b',
  canon_bridge: '#c084fc',
  post_credits: '#22d3ee',
  cameo_nod: '#2dd4bf',
};

export function BridgeEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<BridgeFlowEdge>) {
  if (!data) return null;

  const {
    dependency,
    isCrossLane,
    isHighlighted,
    isDimmed,
    isSelected,
    isHovered,
    stepOffset = 24,
  } = data;

  const baseColor = LINK_COLOR[dependency.linkType];

  const [edgePath] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 16,
    offset: stepOffset,
  });

  const active = isSelected || isHovered || isHighlighted;
  const strokeWidth = isSelected || isHovered ? 3.5 : isHighlighted ? 2.4 : isCrossLane ? 2 : 1.4;
  const opacity = isDimmed
    ? 0.08
    : isSelected || isHovered
      ? 1
      : isHighlighted
        ? 0.92
        : isCrossLane
          ? 0.85
          : 0.55;
  const isDashed =
    dependency.linkType === 'cameo_nod' || dependency.linkType === 'post_credits';

  return (
    <BaseEdge
      id={id}
      path={edgePath}
      interactionWidth={24}
      style={{
        stroke: baseColor,
        strokeWidth,
        opacity,
        strokeDasharray: isDashed ? '6 4' : undefined,
        filter:
          active && (isCrossLane || isSelected || isHovered)
            ? `drop-shadow(0 0 6px ${baseColor})`
            : undefined,
        transition: 'opacity 160ms ease, stroke-width 160ms ease',
        cursor: 'pointer',
      }}
    />
  );
}
