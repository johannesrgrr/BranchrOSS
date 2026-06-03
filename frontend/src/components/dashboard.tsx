"use client";

import type { Session } from "@supabase/supabase-js";
import {
  Bell,
  Clock3,
  FileText,
  Folder,
  GitBranch,
  Grid2X2,
  Loader2,
  LogOut,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import {
  acceptInvitation,
  createWorkspace,
  declineInvitation,
  listInvitations,
  listWorkspaces,
} from "@/lib/api";
import {
  type DashboardProjectView,
  visibleDashboardWorkspaces,
} from "@/lib/dashboard-filters";
import type { Workspace, WorkspaceInvitation } from "@/lib/types";

type DashboardProps = {
  session: Session;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSignOut: () => void;
};

export function Dashboard({
  session,
  darkMode,
  onToggleDarkMode,
  onSignOut,
}: DashboardProps) {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [projectView, setProjectView] =
    useState<DashboardProjectView>("recent");
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [respondingInvitationId, setRespondingInvitationId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const response = await listWorkspaces(session.access_token);
        const invitationResponse = await listInvitations(session.access_token);
        if (!ignore) {
          setWorkspaces(response.workspaces);
          setInvitations(invitationResponse.invitations);
        }
      } catch (loadError) {
        if (!ignore) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load projects.",
          );
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, [session.access_token]);

  const visibleWorkspaces = useMemo(
    () => visibleDashboardWorkspaces(workspaces, projectView, search),
    [projectView, search, workspaces],
  );
  const sidebarWorkspaces = useMemo(
    () => visibleDashboardWorkspaces(workspaces, "recent", "").slice(0, 8),
    [workspaces],
  );
  const searchActive = search.trim().length > 0;

  async function handleCreateProject() {
    setCreating(true);
    setError(null);
    try {
      const detail = await createWorkspace(
        session.access_token,
        `Untitled project ${workspaces.length + 1}`,
      );
      router.push(`/app/workspaces/${detail.workspace.id}`);
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Could not create project.",
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleAcceptInvitation(invitation: WorkspaceInvitation) {
    setRespondingInvitationId(invitation.id);
    setError(null);
    try {
      const workspace = await acceptInvitation(session.access_token, invitation.id);
      setInvitations((current) =>
        current.filter((item) => item.id !== invitation.id),
      );
      const response = await listWorkspaces(session.access_token);
      setWorkspaces(response.workspaces);
      router.push(`/app/workspaces/${workspace.id}`);
    } catch (acceptError) {
      setError(
        acceptError instanceof Error
          ? acceptError.message
          : "Could not accept invitation.",
      );
    } finally {
      setRespondingInvitationId(null);
    }
  }

  async function handleDeclineInvitation(invitationId: string) {
    setRespondingInvitationId(invitationId);
    setError(null);
    try {
      await declineInvitation(session.access_token, invitationId);
      setInvitations((current) =>
        current.filter((item) => item.id !== invitationId),
      );
    } catch (declineError) {
      setError(
        declineError instanceof Error
          ? declineError.message
          : "Could not decline invitation.",
      );
    } finally {
      setRespondingInvitationId(null);
    }
  }

  return (
    <main className="grid min-h-screen grid-cols-[280px_1fr] bg-[#f3f3f1] text-[#070707]">
      <aside className="flex min-h-screen flex-col border-r border-black/[0.06] bg-white/82 shadow-[18px_0_70px_rgba(7,7,7,0.04)] backdrop-blur-xl">
        <div className="flex h-14 items-center justify-between px-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#070707] text-sm font-semibold text-white">
              {session.user.email?.[0]?.toUpperCase() ?? "B"}
            </div>
            <span className="truncate text-sm font-semibold text-black/78">
              {session.user.email ?? "Branchr"}
            </span>
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setInboxOpen((current) => !current)}
              className="relative flex h-8 w-8 items-center justify-center rounded-full text-black/55 transition hover:bg-black/[0.06] hover:text-black"
              aria-label="Open invitations"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {invitations.length > 0 ? (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#24b880] shadow-[0_0_12px_rgba(36,184,128,0.42)]" />
              ) : null}
            </button>
            {inboxOpen ? (
              <section className="absolute left-0 top-10 z-40 w-[320px] rounded-[0.8rem] border border-black/[0.06] bg-white p-3 text-black shadow-[0_24px_80px_rgba(7,7,7,0.12)]">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Invitations</h2>
                  <span className="rounded-full bg-[#f3f3f1] px-2 py-1 text-xs text-black/52">
                    {invitations.length}
                  </span>
                </div>
                {invitations.length === 0 ? (
                  <p className="rounded-[0.7rem] bg-[#f3f3f1] px-3 py-4 text-sm leading-6 text-black/52">
                    No pending invitations.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {invitations.map((invitation) => (
                      <article
                        key={invitation.id}
                        className="rounded-[0.7rem] border border-black/[0.06] bg-[#f8f8f6] p-3"
                      >
                        <p className="truncate text-sm font-semibold">
                          {invitation.workspace_title ?? "Shared project"}
                        </p>
                        <p className="mt-1 text-xs text-black/52">
                          {roleLabel(invitation.role)} access
                        </p>
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleAcceptInvitation(invitation)}
                            disabled={respondingInvitationId === invitation.id}
                            className="rounded-full bg-[#070707] px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-55"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeclineInvitation(invitation.id)}
                            disabled={respondingInvitationId === invitation.id}
                            className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold text-black/62 hover:bg-black/[0.04] disabled:cursor-not-allowed disabled:opacity-55"
                          >
                            Decline
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            ) : null}
          </div>
        </div>

        <nav className="space-y-1 px-3 text-sm">
          <DashboardNavItem
            active={projectView === "recent"}
            icon={<Clock3 />}
            label="Recent"
            onClick={() => setProjectView("recent")}
          />
          <DashboardNavItem
            active={projectView === "all"}
            icon={<Grid2X2 />}
            label="All projects"
            onClick={() => setProjectView("all")}
          />
          <DashboardNavItem icon={<Folder />} label="Resources" />
          <DashboardNavItem icon={<Settings />} label="Settings" />
        </nav>

        <div className="mt-5 border-t border-black/[0.06] px-3 py-4">
          <div className="mb-2 flex items-center justify-between px-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-black/38">
              Projects
            </p>
            <button
              type="button"
              onClick={handleCreateProject}
              className="flex h-7 w-7 items-center justify-center rounded-full text-black/58 hover:bg-black/[0.06]"
              aria-label="Create project"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="space-y-1">
            {sidebarWorkspaces.map((workspace) => (
              <button
                key={workspace.id}
                type="button"
                onClick={() => router.push(`/app/workspaces/${workspace.id}`)}
                className="flex w-full items-center gap-2 rounded-full px-2.5 py-2 text-left text-sm text-black/62 hover:bg-black/[0.05] hover:text-black"
              >
                <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{workspace.title}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-auto flex gap-2 border-t border-black/[0.06] p-3">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="flex h-9 w-9 items-center justify-center rounded-full text-black/58 hover:bg-black/[0.06] hover:text-black"
            aria-label="Toggle theme"
          >
            {darkMode ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="flex h-9 w-9 items-center justify-center rounded-full text-black/58 hover:bg-black/[0.06] hover:text-black"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </aside>

      <section className="min-w-0">
        <header className="flex h-14 items-center justify-between border-b border-black/[0.06] bg-[#f3f3f1]/82 px-8 backdrop-blur-xl">
          <h1 className="text-base font-black tracking-[-0.02em]">Projects</h1>
          <button
            type="button"
            onClick={handleCreateProject}
            disabled={creating}
            className="flex items-center gap-2 rounded-full bg-[#070707] px-4 py-2 text-sm font-semibold text-white shadow-[0_14px_36px_rgba(7,7,7,0.12)] transition hover:-translate-y-0.5 hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            New project
          </button>
        </header>

        <div className="px-10 py-9">
          <div className="mb-7 max-w-[520px]">
            <label className="flex h-11 items-center gap-2 rounded-full border border-black/[0.06] bg-white px-4 text-sm text-black/50 shadow-[0_14px_44px_rgba(7,7,7,0.04)]">
              <Search className="h-4 w-4" aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-black outline-none placeholder:text-black/35"
                placeholder="Search projects"
              />
            </label>
          </div>

          <div className="mb-7 flex items-center gap-3">
            <DashboardFilterButton
              active={projectView === "recent"}
              onClick={() => setProjectView("recent")}
            >
              Recently opened
            </DashboardFilterButton>
            <DashboardFilterButton
              active={projectView === "shared"}
              onClick={() => setProjectView("shared")}
            >
              Shared with me
            </DashboardFilterButton>
            <DashboardFilterButton
              active={projectView === "all"}
              onClick={() => setProjectView("all")}
            >
              All projects
            </DashboardFilterButton>
          </div>

          {error ? (
            <p className="mb-5 rounded-[0.7rem] border border-ember-500/30 bg-ember-400/10 px-4 py-3 text-sm text-ember-500">
              {error}
            </p>
          ) : null}

          {loading ? (
            <div className="flex h-64 items-center justify-center text-black/42">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,360px))] gap-6">
              {!searchActive && projectView !== "shared" ? (
                <button
                  type="button"
                  onClick={handleCreateProject}
                  className="group flex h-[230px] flex-col justify-between rounded-[0.8rem] border border-dashed border-black/14 bg-white p-5 text-left shadow-[0_18px_54px_rgba(7,7,7,0.055)] transition hover:-translate-y-0.5 hover:border-black/28"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#070707] text-white transition group-hover:scale-105">
                    <Plus className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black tracking-[-0.02em]">Start a project</h2>
                    <p className="mt-2 text-sm text-black/52">
                      Create a clean-context canvas.
                    </p>
                  </div>
                </button>
              ) : null}

              {visibleWorkspaces.map((workspace) => (
                <ProjectCard
                  key={workspace.id}
                  workspace={workspace}
                  onOpen={() => router.push(`/app/workspaces/${workspace.id}`)}
                />
              ))}
              {visibleWorkspaces.length === 0 &&
              (searchActive || projectView === "shared") ? (
                <div className="flex h-[230px] flex-col justify-center rounded-[0.8rem] border border-black/[0.06] bg-white p-5 text-left shadow-[0_18px_54px_rgba(7,7,7,0.045)]">
                  <h2 className="text-lg font-black tracking-[-0.02em]">
                    {searchActive ? "No matching projects" : "No shared projects"}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-black/52">
                    {searchActive
                      ? "Try a different project name."
                      : "Projects shared with you will appear here."}
                  </p>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function DashboardNavItem({
  active = false,
  icon,
  label,
  onClick,
}: {
  active?: boolean;
  icon: ReactNode;
  label: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left ${
        active
          ? "bg-[#070707] text-white"
          : "text-black/62 hover:bg-black/[0.05] hover:text-black"
      }`}
    >
      <span className="[&>svg]:h-4 [&>svg]:w-4">{icon}</span>
      {label}
    </button>
  );
}

function DashboardFilterButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-2 text-sm font-semibold transition ${
        active
          ? "bg-[#070707] text-white"
          : "text-black/45 hover:bg-black/[0.05] hover:text-black/72"
      }`}
    >
      {children}
    </button>
  );
}

function ProjectCard({
  workspace,
  onOpen,
}: {
  workspace: Workspace;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group overflow-hidden rounded-[0.8rem] border border-black/[0.06] bg-white text-left shadow-[0_20px_64px_rgba(7,7,7,0.06)] transition hover:-translate-y-0.5 hover:border-black/12"
    >
      <div className="branchr-project-art relative h-36 overflow-hidden bg-[#f3f3f1]">
        <div className="absolute left-8 top-8 h-20 w-44 rounded-[0.7rem] bg-white/92 shadow-[0_18px_40px_rgba(7,7,7,0.13)]" />
        <div className="absolute left-24 top-16 h-16 w-48 rounded-[0.7rem] bg-white/72 shadow-[0_18px_40px_rgba(7,7,7,0.08)]" />
        <div className="absolute right-6 top-6 flex h-9 w-9 items-center justify-center rounded-full bg-[#070707] text-white">
          <GitBranch className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
      <div className="p-5">
        <h2 className="truncate text-base font-black tracking-[-0.02em]">
          {workspace.title}
        </h2>
        <p className="mt-1 text-sm text-black/52">
          {workspace.node_count} nodes · Updated {formatDate(workspace.updated_at)}
        </p>
        {workspace.access_role !== "owner" ? (
          <p className="mt-3 inline-flex rounded-full bg-[#f3f3f1] px-3 py-1 text-xs font-semibold text-black/48">
            Shared · {roleLabel(workspace.access_role)}
          </p>
        ) : null}
      </div>
    </button>
  );
}

function roleLabel(role: Workspace["access_role"]) {
  if (role === "owner") {
    return "Owner";
  }
  if (role === "admin") {
    return "Admin";
  }
  return "User";
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}
