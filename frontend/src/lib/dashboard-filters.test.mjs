import test from "node:test";
import assert from "node:assert/strict";
import {
  filterDashboardWorkspaces,
  visibleDashboardWorkspaces,
} from "./dashboard-filters.ts";

test("filterDashboardWorkspaces returns all projects matching the search query", () => {
  const workspaces = [
    workspace({ id: "owned", title: "Research", access_role: "owner" }),
    workspace({ id: "shared", title: "Shared notes", access_role: "user" }),
  ];

  assert.deepEqual(
    filterDashboardWorkspaces(workspaces, "all", "share").map((item) => item.id),
    ["shared"],
  );
});

test("filterDashboardWorkspaces returns only shared projects for shared tab", () => {
  const workspaces = [
    workspace({ id: "owned", access_role: "owner" }),
    workspace({ id: "admin", access_role: "admin" }),
    workspace({ id: "user", access_role: "user" }),
  ];

  assert.deepEqual(
    filterDashboardWorkspaces(workspaces, "shared", "").map((item) => item.id),
    ["admin", "user"],
  );
});

test("visibleDashboardWorkspaces sorts recent projects by updated_at", () => {
  const workspaces = [
    workspace({ id: "older", updated_at: "2026-05-01T00:00:00.000Z" }),
    workspace({ id: "newer", updated_at: "2026-06-01T00:00:00.000Z" }),
  ];

  assert.deepEqual(
    visibleDashboardWorkspaces(workspaces, "recent", "").map((item) => item.id),
    ["newer", "older"],
  );
});

function workspace(overrides) {
  return {
    id: "workspace",
    user_id: "user",
    title: "Project",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    node_count: 0,
    access_role: "owner",
    ...overrides,
  };
}
