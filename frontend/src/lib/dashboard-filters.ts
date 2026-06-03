import type { Workspace } from "./types";

export type DashboardProjectView = "recent" | "shared" | "all";

export function visibleDashboardWorkspaces(
  workspaces: Workspace[],
  view: DashboardProjectView,
  searchQuery: string,
) {
  const filtered = filterDashboardWorkspaces(workspaces, view, searchQuery);
  if (view !== "recent") {
    return filtered;
  }

  return [...filtered].sort((left, right) =>
    right.updated_at.localeCompare(left.updated_at),
  );
}

export function filterDashboardWorkspaces(
  workspaces: Workspace[],
  view: DashboardProjectView,
  searchQuery: string,
) {
  const normalizedSearch = searchQuery.trim().toLowerCase();

  return workspaces.filter((workspace) => {
    if (view === "shared" && workspace.access_role === "owner") {
      return false;
    }

    if (!normalizedSearch) {
      return true;
    }

    return workspace.title.toLowerCase().includes(normalizedSearch);
  });
}
