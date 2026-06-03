import type { ExchangeNode } from "./types";

export function mergeServerNodesWithPending(
  serverNodes: ExchangeNode[],
  pendingNodes: ExchangeNode[],
) {
  const serverNodeIds = new Set(serverNodes.map((node) => node.id));
  const unresolvedPendingNodes = pendingNodes.filter(
    (node) => node.is_pending && !serverNodeIds.has(node.id),
  );
  const mergedNodes = [...serverNodes, ...unresolvedPendingNodes];
  const childCounts = new Map<string, number>();

  for (const node of mergedNodes) {
    if (!node.parent_node_id) {
      continue;
    }
    childCounts.set(
      node.parent_node_id,
      (childCounts.get(node.parent_node_id) ?? 0) + 1,
    );
  }

  return mergedNodes.map((node) => ({
    ...node,
    child_count: Math.max(node.child_count, childCounts.get(node.id) ?? 0),
  }));
}
