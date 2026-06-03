import test from "node:test";
import assert from "node:assert/strict";
import { mergeServerNodesWithPending } from "./pending-node-state";
import type { ExchangeNode } from "./types";

test("mergeServerNodesWithPending keeps unresolved pending nodes after a server refresh", () => {
  const root = exchangeNode({ id: "root", child_count: 1 });
  const completedChild = exchangeNode({
    id: "child-1",
    parent_node_id: "root",
    user_prompt: "first",
  });
  const pendingChild = exchangeNode({
    id: "pending-child-2",
    parent_node_id: "root",
    user_prompt: "second",
    is_pending: true,
  });

  const merged = mergeServerNodesWithPending(
    [root, completedChild],
    [pendingChild],
  );

  assert.deepEqual(
    merged.map((node) => node.id),
    ["root", "child-1", "pending-child-2"],
  );
  assert.equal(merged.find((node) => node.id === "root")?.child_count, 2);
});

function exchangeNode(overrides: Partial<ExchangeNode>): ExchangeNode {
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
