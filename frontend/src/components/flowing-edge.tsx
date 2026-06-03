"use client";

import {
  BaseEdge,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";

type FlowingEdgeData = {
  active?: boolean;
};

export type FlowingEdgeType = Edge<FlowingEdgeData, "flowing">;

export function FlowingEdge(props: EdgeProps<FlowingEdgeType>) {
  const { id, data } = props;
  const [edgePath] = getBezierPath({
    ...props,
    curvature: 0.34,
  });
  const isActive = Boolean(data?.active);

  return (
    <>
      <path
        d={edgePath}
        className={isActive ? "branchr-edge-glow" : "branchr-edge-glow-muted"}
        fill="none"
      />
      <BaseEdge
        id={id}
        path={edgePath}
        className={isActive ? "branchr-flow-edge is-active" : "branchr-flow-edge"}
        interactionWidth={18}
      />
      {isActive ? (
        <path d={edgePath} className="branchr-edge-pulse" fill="none" />
      ) : null}
    </>
  );
}
