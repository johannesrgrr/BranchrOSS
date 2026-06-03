import test from "node:test";
import assert from "node:assert/strict";
import { buildLayerRows } from "./layer-rows.ts";

test("buildLayerRows keeps collapsed descendants hidden when there is no search query", () => {
  const root = exchangeNode({ id: "root", user_prompt: "Root question" });
  const matchingChild = exchangeNode({
    id: "matching-child",
    parent_node_id: root.id,
    user_prompt: "Cool child",
  });

  const rows = buildLayerRows([root, matchingChild], new Set([root.id]), "");

  assert.deepEqual(
    rows.map((row) => row.node.id),
    [root.id],
  );
  assert.equal(rows[0]?.isCollapsed, true);
});

test("buildLayerRows shows search matches as top-level rows without ancestors", () => {
  const root = exchangeNode({ id: "root", user_prompt: "Was bist du?" });
  const matchingChild = exchangeNode({
    id: "matching-child",
    parent_node_id: root.id,
    user_prompt: "Cool was kannst du",
  });
  const hiddenGrandchild = exchangeNode({
    id: "hidden-grandchild",
    parent_node_id: matchingChild.id,
    user_prompt: "Wie brainstormt Branchr?",
  });
  const sibling = exchangeNode({
    id: "sibling",
    parent_node_id: root.id,
    user_prompt: "Andere Richtung",
  });

  const rows = buildLayerRows(
    [root, matchingChild, hiddenGrandchild, sibling],
    new Set([root.id]),
    "cool",
  );

  assert.deepEqual(
    rows.map((row) => ({
      id: row.node.id,
      depth: row.depth,
      hasChildren: row.hasChildren,
      isCollapsed: row.isCollapsed,
    })),
    [
      {
        id: matchingChild.id,
        depth: 0,
        hasChildren: false,
        isCollapsed: false,
      },
    ],
  );
});

function exchangeNode(overrides) {
  return {
    id: "node",
    workspace_id: "workspace",
    parent_node_id: null,
    user_prompt: "prompt",
    assistant_response: "response",
    model: "openrouter/owl-alpha",
    position_x: 0,
    position_y: 0,
    sort_order: 0,
    created_at: "2026-06-01T00:00:00.000Z",
    child_count: 0,
    ...overrides,
  };
}
