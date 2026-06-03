import type { ExchangeNode } from "./types";

export type LayerRow = {
  node: ExchangeNode;
  depth: number;
  hasChildren: boolean;
  isCollapsed: boolean;
};

export function buildLayerRows(
  nodes: ExchangeNode[],
  collapsedNodeIds: Set<string>,
  searchQuery = "",
): LayerRow[] {
  const childrenByParent = new Map<string, ExchangeNode[]>();
  const nodeIds = new Set(nodes.map((node) => node.id));
  const roots: ExchangeNode[] = [];
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const searchActive = normalizedSearchQuery.length > 0;

  for (const node of nodes) {
    if (!node.parent_node_id || !nodeIds.has(node.parent_node_id)) {
      roots.push(node);
      continue;
    }

    const children = childrenByParent.get(node.parent_node_id) ?? [];
    children.push(node);
    childrenByParent.set(node.parent_node_id, children);
  }

  if (searchActive) {
    return sortLayerNodes(
      nodes.filter((node) =>
        node.user_prompt.toLowerCase().includes(normalizedSearchQuery),
      ),
    ).map((node) => ({
      node,
      depth: 0,
      hasChildren: false,
      isCollapsed: false,
    }));
  }

  const rows: LayerRow[] = [];

  function visit(node: ExchangeNode, depth: number) {
    const children = sortLayerNodes(childrenByParent.get(node.id) ?? []);
    const hasChildren = children.length > 0;
    const isCollapsed = collapsedNodeIds.has(node.id);
    rows.push({ node, depth, hasChildren, isCollapsed });

    if (isCollapsed) {
      return;
    }

    for (const child of children) {
      visit(child, depth + 1);
    }
  }

  for (const root of sortLayerNodes(roots)) {
    visit(root, 0);
  }

  return rows;
}

function sortLayerNodes(items: ExchangeNode[]) {
  return [...items].sort((left, right) => {
    if (left.sort_order !== right.sort_order) {
      return left.sort_order - right.sort_order;
    }

    return left.created_at.localeCompare(right.created_at);
  });
}
