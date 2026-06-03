"use client";

import {
  Background,
  BackgroundVariant,
  ControlButton,
  Controls,
  ReactFlow,
  type Edge,
  type EdgeTypes,
  type NodeTypes,
  type OnSelectionChangeParams,
  type ReactFlowInstance,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import { CircleDot } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExchangeNodeCard, type ExchangeFlowNode } from "@/components/exchange-node-card";
import { FlowingEdge } from "@/components/flowing-edge";
import type { ExchangeNode } from "@/lib/types";

const nodeTypes: NodeTypes = {
  exchange: ExchangeNodeCard,
};

const edgeTypes: EdgeTypes = {
  flowing: FlowingEdge,
};

type ExchangeCanvasProps = {
  nodes: ExchangeNode[];
  activeNodeId: string | null;
  selectedNodeIds: string[];
  activePathIds: Set<string>;
  centerNodeRequest: { nodeId: string; requestId: number } | null;
  canDeleteNodes: boolean;
  onSelectNode: (nodeId: string) => void;
  onSelectionChange: (nodeIds: string[]) => void;
  onCreateChild: (node: ExchangeNode, prompt: string) => Promise<void>;
  onDeleteNode: (node: ExchangeNode) => void;
  onPositionChange: (nodeId: string, x: number, y: number) => void;
};

export function ExchangeCanvas({
  nodes,
  activeNodeId,
  selectedNodeIds,
  activePathIds,
  centerNodeRequest,
  canDeleteNodes,
  onSelectNode,
  onSelectionChange,
  onCreateChild,
  onDeleteNode,
  onPositionChange,
}: ExchangeCanvasProps) {
  const flowNodes = useMemo<ExchangeFlowNode[]>(
    () =>
      nodes.map((node) => ({
        id: node.id,
        type: "exchange",
        position: {
          x: node.position_x,
          y: node.position_y,
        },
        selected: selectedNodeIds.includes(node.id),
        data: {
          node,
          active: node.id === activeNodeId,
          pathActive: activePathIds.has(node.id),
          root: !node.parent_node_id,
          connectionCount: node.child_count + (node.parent_node_id ? 1 : 0),
          canDelete: canDeleteNodes,
          onCreateChild,
          onDeleteNode,
        },
      })),
    [
      activeNodeId,
      activePathIds,
      nodes,
      onCreateChild,
      onDeleteNode,
      canDeleteNodes,
      selectedNodeIds,
    ],
  );

  const flowEdges = useMemo<Edge[]>(
    () => {
      const nodeById = new Map(nodes.map((node) => [node.id, node]));
      return nodes
        .filter((node) => node.parent_node_id)
        .map((node) => {
          const parent = nodeById.get(node.parent_node_id as string);
          const inActivePath =
            activePathIds.has(node.id) &&
            node.parent_node_id &&
            activePathIds.has(node.parent_node_id);
          const handles = parent
            ? getDirectionalHandles(parent, node)
            : { sourceHandle: "source-right", targetHandle: "target-left" };
          return {
            id: `${node.parent_node_id}-${node.id}`,
            source: node.parent_node_id as string,
            target: node.id,
            sourceHandle: handles.sourceHandle,
            targetHandle: handles.targetHandle,
            type: "flowing",
            data: {
              active: Boolean(inActivePath),
            },
          };
        });
    },
    [activePathIds, nodes],
  );

  const [flowNodeState, setFlowNodes, onNodesChange] = useNodesState(flowNodes);
  const [flowEdgeState, setFlowEdges, onEdgesChange] = useEdgesState(flowEdges);
  const [flowInstance, setFlowInstance] =
    useState<ReactFlowInstance<ExchangeFlowNode, Edge> | null>(null);
  const centeredRequestIdRef = useRef<number | null>(null);
  const rootNode = useMemo(() => findRootNode(nodes), [nodes]);

  useEffect(() => setFlowNodes(flowNodes), [flowNodes, setFlowNodes]);
  useEffect(() => setFlowEdges(flowEdges), [flowEdges, setFlowEdges]);

  useEffect(() => {
    if (!flowInstance || !centerNodeRequest) {
      return;
    }
    if (centeredRequestIdRef.current === centerNodeRequest.requestId) {
      return;
    }

    const flowNode = flowInstance.getNode(centerNodeRequest.nodeId);
    const exchangeNode = nodes.find((node) => node.id === centerNodeRequest.nodeId);
    if (!flowNode || !exchangeNode) {
      return;
    }

    centeredRequestIdRef.current = centerNodeRequest.requestId;
    centerFlowNode(flowInstance, flowNode, exchangeNode, {
      duration: 420,
      zoom: Math.max(flowInstance.getZoom(), 0.82),
    });
  }, [centerNodeRequest, flowInstance, nodes]);

  const centerRootNode = useCallback(() => {
    if (!flowInstance || !rootNode) {
      return;
    }

    const flowNode = flowInstance.getNode(rootNode.id);
    if (!flowNode) {
      return;
    }

    centerFlowNode(flowInstance, flowNode, rootNode, {
      duration: 420,
      zoom: flowInstance.getZoom(),
    });
  }, [flowInstance, rootNode]);

  const handleSelectionChange = useCallback(
    (params: OnSelectionChangeParams) => {
      onSelectionChange(params.nodes.map((node) => node.id));
    },
    [onSelectionChange],
  );

  return (
    <div className="branchr-canvas-surface h-full w-full bg-[#f3f3f1]">
      <ReactFlow
        nodes={flowNodeState}
        edges={flowEdgeState}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onInit={setFlowInstance}
        onSelectionChange={handleSelectionChange}
        onNodeClick={(_event, node) => onSelectNode(node.id)}
        onNodeDragStop={(_event, node) => {
          onPositionChange(node.id, node.position.x, node.position.y);
        }}
        fitView
        minZoom={0.28}
        maxZoom={1.55}
        panOnScroll
        proOptions={{ hideAttribution: true }}
        selectionOnDrag
      >
        <Background
          id="branchr-ledger-grid"
          variant={BackgroundVariant.Lines}
          gap={168}
          size={1}
          color="rgba(7,7,7,0.045)"
        />
        <Background
          id="branchr-paper-dots"
          variant={BackgroundVariant.Dots}
          gap={30}
          size={1.35}
          color="rgba(7,7,7,0.18)"
        />
        <Controls
          position="bottom-left"
          showInteractive={false}
          className="branchr-flow-controls"
        >
          <ControlButton
            onClick={centerRootNode}
            disabled={!rootNode}
            title="Center root node"
            aria-label="Center root node"
          >
            <CircleDot className="h-4 w-4" aria-hidden="true" />
          </ControlButton>
        </Controls>
      </ReactFlow>
    </div>
  );
}

function centerFlowNode(
  flowInstance: ReactFlowInstance<ExchangeFlowNode, Edge>,
  flowNode: ExchangeFlowNode,
  exchangeNode: ExchangeNode,
  options: { duration: number; zoom: number },
) {
  const width = flowNode.measured?.width ?? estimatedNodeWidth(exchangeNode);
  const height = flowNode.measured?.height ?? estimatedNodeHeight(exchangeNode);
  void flowInstance.setCenter(
    flowNode.position.x + width / 2,
    flowNode.position.y + height / 2,
    options,
  );
}

function findRootNode(nodes: ExchangeNode[]) {
  const roots = nodes.filter((node) => !node.parent_node_id);
  if (roots.length === 0) {
    return null;
  }

  return roots.sort((left, right) => left.created_at.localeCompare(right.created_at))[0];
}

function estimatedNodeWidth(node: ExchangeNode) {
  const connectionCount = node.child_count + (node.parent_node_id ? 1 : 0);
  return 292 + Math.min(connectionCount, 4) * 18 + (!node.parent_node_id ? 10 : 0);
}

function estimatedNodeHeight(node: ExchangeNode) {
  const connectionCount = node.child_count + (node.parent_node_id ? 1 : 0);
  return 148 + Math.min(connectionCount, 4) * 10 + (!node.parent_node_id ? 8 : 0);
}

function getDirectionalHandles(source: ExchangeNode, target: ExchangeNode) {
  const deltaX = target.position_x - source.position_x;
  const deltaY = target.position_y - source.position_y;

  if (Math.abs(deltaX) >= Math.abs(deltaY)) {
    return deltaX >= 0
      ? { sourceHandle: "source-right", targetHandle: "target-left" }
      : { sourceHandle: "source-left", targetHandle: "target-right" };
  }

  return deltaY >= 0
    ? { sourceHandle: "source-bottom", targetHandle: "target-top" }
    : { sourceHandle: "source-top", targetHandle: "target-bottom" };
}
