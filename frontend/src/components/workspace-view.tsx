"use client";

import type { Session } from "@supabase/supabase-js";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  FileText,
  GitBranch,
  Languages,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Pencil,
  PanelRightOpen,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  createExchangeNode,
  createWorkspaceInvitation,
  deleteExchangeNode,
  getWorkspace,
  removeWorkspaceMember,
  updateWorkspaceMember,
  updateExchangeNodePosition,
  updateWorkspace,
} from "@/lib/api";
import {
  initialAccountMenuState,
  reduceAccountMenuState,
} from "@/lib/account-menu-state";
import { buildLayerRows } from "@/lib/layer-rows";
import { DEFAULT_MODEL_ID } from "@/lib/models";
import { mergeServerNodesWithPending } from "@/lib/pending-node-state";
import { workspaceTitleUpdateValue } from "@/lib/workspace-title";
import type {
  AssignableWorkspaceRole,
  ExchangeNode,
  Workspace,
  WorkspaceInvitation,
  WorkspaceMember,
} from "@/lib/types";
import { ExchangeCanvas } from "@/components/exchange-canvas";
import { NodeDetailPanel } from "@/components/node-detail-panel";

type WorkspaceViewProps = {
  workspaceId: string;
  session: Session;
  onSignOut: () => void;
};

export function WorkspaceView({
  workspaceId,
  session,
  onSignOut,
}: WorkspaceViewProps) {
  const router = useRouter();
  const positionSaveVersions = useRef(new Map<string, number>());
  const nodesRef = useRef<ExchangeNode[]>([]);
  const pendingNodesRef = useRef(new Map<string, ExchangeNode>());
  const pendingNodePositions = useRef(new Map<string, { x: number; y: number }>());
  const workspaceTitleInputRef = useRef<HTMLInputElement>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [nodes, setNodes] = useState<ExchangeNode[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [layerSearch, setLayerSearch] = useState("");
  const [centerNodeRequest, setCenterNodeRequest] = useState<{
    nodeId: string;
    requestId: number;
  } | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(292);
  const [collapsedNodeIds, setCollapsedNodeIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [detailPanelWidth, setDetailPanelWidth] = useState(410);
  const [detailPanelOpen, setDetailPanelOpen] = useState(true);
  const [sharePanelOpen, setSharePanelOpen] = useState(false);
  const [accountMenuState, dispatchAccountMenu] = useReducer(
    reduceAccountMenuState,
    initialAccountMenuState,
  );
  const [editingWorkspaceTitle, setEditingWorkspaceTitle] = useState(false);
  const [workspaceTitleDraft, setWorkspaceTitleDraft] = useState("");
  const [savingWorkspaceTitle, setSavingWorkspaceTitle] = useState(false);
  const [model, setModel] = useState(DEFAULT_MODEL_ID);
  const [loading, setLoading] = useState(true);
  const [deletingNodeId, setDeletingNodeId] = useState<string | null>(null);
  const [nodePendingDeletion, setNodePendingDeletion] =
    useState<ExchangeNode | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeNode = useMemo(
    () => nodes.find((node) => node.id === activeNodeId) ?? null,
    [activeNodeId, nodes],
  );
  const canManageWorkspace =
    workspace?.access_role === "owner" || workspace?.access_role === "admin";

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    if (!editingWorkspaceTitle) {
      return;
    }

    workspaceTitleInputRef.current?.focus();
    workspaceTitleInputRef.current?.select();
  }, [editingWorkspaceTitle]);

  const selectedNodes = useMemo(
    () =>
      selectedNodeIds
        .map((nodeId) => nodes.find((node) => node.id === nodeId))
        .filter((node): node is ExchangeNode => Boolean(node)),
    [nodes, selectedNodeIds],
  );

  const activePath = useMemo(
    () => buildAncestorPath(nodes, activeNodeId),
    [activeNodeId, nodes],
  );

  const activePathIds = useMemo(
    () => new Set(activePath.map((node) => node.id)),
    [activePath],
  );

  const latestGeneratedNodeId = useMemo(() => {
    return nodes.reduce<string | null>((latestNodeId, node) => {
      if (!latestNodeId) {
        return node.id;
      }

      const latestNode = nodes.find((item) => item.id === latestNodeId);
      if (!latestNode) {
        return node.id;
      }

      return node.created_at > latestNode.created_at ? node.id : latestNodeId;
    }, null);
  }, [nodes]);

  const layerRows = useMemo(
    () => buildLayerRows(nodes, collapsedNodeIds, layerSearch),
    [collapsedNodeIds, layerSearch, nodes],
  );
  const layerSearchActive = layerSearch.trim().length > 0;
  const pendingDeletionDescendantCount = useMemo(
    () =>
      nodePendingDeletion
        ? countDescendants(nodes, nodePendingDeletion.id)
        : 0,
    [nodePendingDeletion, nodes],
  );

  const refreshWorkspace = useCallback(async () => {
    const detail = await getWorkspace(session.access_token, workspaceId);
    const mergedNodes = mergeServerNodesWithPending(
      detail.nodes,
      Array.from(pendingNodesRef.current.values()),
    );
    setWorkspace(detail.workspace);
    nodesRef.current = mergedNodes;
    setNodes(mergedNodes);
    setMembers(detail.members);
    setInvitations(detail.invitations);
    setActiveNodeId((current) => {
      if (current && mergedNodes.some((node) => node.id === current)) {
        return current;
      }
      return mergedNodes[0]?.id ?? null;
    });
    setSelectedNodeIds((current) =>
      current.filter((nodeId) => mergedNodes.some((node) => node.id === nodeId)),
    );
    return detail;
  }, [session.access_token, workspaceId]);

  useEffect(() => {
    let ignore = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const detail = await getWorkspace(session.access_token, workspaceId);
        if (!ignore) {
          setWorkspace(detail.workspace);
          nodesRef.current = detail.nodes;
          setNodes(detail.nodes);
          setMembers(detail.members);
          setInvitations(detail.invitations);
          setActiveNodeId(detail.nodes[0]?.id ?? null);
          setSelectedNodeIds(detail.nodes[0] ? [detail.nodes[0].id] : []);
        }
      } catch (loadError) {
        if (!ignore) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load project.",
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
  }, [session.access_token, workspaceId]);

  function beginSidebarResize(event: React.MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = sidebarWidth;

    function handleMove(moveEvent: MouseEvent) {
      setSidebarWidth(
        Math.min(420, Math.max(230, startWidth + moveEvent.clientX - startX)),
      );
    }

    function handleUp() {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    }

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
  }

  function beginDetailPanelResize(event: React.MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = detailPanelWidth;

    function handleMove(moveEvent: MouseEvent) {
      setDetailPanelWidth(
        Math.min(640, Math.max(340, startWidth + startX - moveEvent.clientX)),
      );
    }

    function handleUp() {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    }

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
  }

  const completePendingNode = useCallback(
    async (pendingNode: ExchangeNode, parentNode: ExchangeNode | null) => {
      try {
        const created = await createExchangeNode(session.access_token, workspaceId, {
          parent_node_id: parentNode?.id ?? null,
          user_prompt: pendingNode.user_prompt,
          model: pendingNode.model,
        });
        const finalPendingPosition =
          pendingNodePositions.current.get(pendingNode.id) ?? {
            x: pendingNode.position_x,
            y: pendingNode.position_y,
          };
        if (
          positionsDiffer(
            created.position_x,
            created.position_y,
            finalPendingPosition.x,
            finalPendingPosition.y,
          )
        ) {
          await updateExchangeNodePosition(session.access_token, created.id, {
            position_x: finalPendingPosition.x,
            position_y: finalPendingPosition.y,
          });
        }
        pendingNodesRef.current.delete(pendingNode.id);
        pendingNodePositions.current.delete(pendingNode.id);
        const detail = await getWorkspace(session.access_token, workspaceId);
        const mergedNodes = mergeServerNodesWithPending(
          detail.nodes,
          Array.from(pendingNodesRef.current.values()),
        );
        setWorkspace(detail.workspace);
        nodesRef.current = mergedNodes;
        setNodes(mergedNodes);
        setActiveNodeId((current) =>
          current === pendingNode.id || !current ? created.id : current,
        );
        setSelectedNodeIds((current) =>
          current.map((nodeId) =>
            nodeId === pendingNode.id ? created.id : nodeId,
          ),
        );
      } catch (createError) {
        pendingNodesRef.current.delete(pendingNode.id);
        pendingNodePositions.current.delete(pendingNode.id);
        setNodes((current) => {
          const nextNodes = current
            .filter((node) => node.id !== pendingNode.id)
            .map((node) =>
              parentNode && node.id === parentNode.id
                ? { ...node, child_count: Math.max(0, node.child_count - 1) }
                : node,
            );
          nodesRef.current = nextNodes;
          return nextNodes;
        });
        setActiveNodeId((current) =>
          current === pendingNode.id
            ? parentNode?.id ?? nodesRef.current[0]?.id ?? null
            : current,
        );
        setSelectedNodeIds((current) =>
          current.filter((nodeId) => nodeId !== pendingNode.id),
        );
        setError(
          createError instanceof Error
            ? createError.message
            : "Could not create node.",
        );
      }
    },
    [session.access_token, workspaceId],
  );

  const createNodeFromParent = useCallback(
    async (parentNode: ExchangeNode | null, prompt: string) => {
      if (parentNode?.is_pending) {
        return;
      }

      const pendingNode = buildPendingNode({
        nodes: nodesRef.current,
        parentNode,
        prompt,
        model,
        workspaceId,
      });
      pendingNodesRef.current.set(pendingNode.id, pendingNode);
      pendingNodePositions.current.set(pendingNode.id, {
        x: pendingNode.position_x,
        y: pendingNode.position_y,
      });

      setDetailPanelOpen(true);
      setNodes((current) => {
        const nextNodes = current
          .map((node) =>
            parentNode && node.id === parentNode.id
              ? { ...node, child_count: node.child_count + 1 }
              : node,
          )
          .concat(pendingNode);
        nodesRef.current = nextNodes;
        return nextNodes;
      });
      setActiveNodeId(pendingNode.id);
      setSelectedNodeIds([pendingNode.id]);
      if (parentNode) {
        setCollapsedNodeIds((current) =>
          expandAncestorSet(current, nodesRef.current, parentNode.id, true),
        );
      }
      setError(null);
      void completePendingNode(pendingNode, parentNode);
    },
    [completePendingNode, model, workspaceId],
  );

  async function handleCreateNode(prompt: string) {
    await createNodeFromParent(activeNode?.is_pending ? null : activeNode, prompt);
  }

  const requestDeleteNode = useCallback((node: ExchangeNode) => {
    setNodePendingDeletion(node);
  }, []);

  const confirmDeleteNode = useCallback(async () => {
    if (!nodePendingDeletion) {
      return;
    }
    if (!canManageWorkspace) {
      setError("Only admins can delete nodes.");
      setNodePendingDeletion(null);
      return;
    }

    setDeletingNodeId(nodePendingDeletion.id);
    setError(null);
    try {
      await deleteExchangeNode(session.access_token, nodePendingDeletion.id);
      setNodePendingDeletion(null);
      await refreshWorkspace();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Could not delete exchange.",
      );
    } finally {
      setDeletingNodeId(null);
    }
  }, [canManageWorkspace, nodePendingDeletion, refreshWorkspace, session.access_token]);

  async function handleInviteMember(
    email: string,
    role: AssignableWorkspaceRole,
  ) {
    const invitation = await createWorkspaceInvitation(
      session.access_token,
      workspaceId,
      { email, role },
    );
    setInvitations((current) => [
      invitation,
      ...current.filter((item) => item.id !== invitation.id),
    ]);
  }

  async function handleUpdateMemberRole(
    memberId: string,
    role: AssignableWorkspaceRole,
  ) {
    const member = await updateWorkspaceMember(
      session.access_token,
      workspaceId,
      memberId,
      { role },
    );
    setMembers((current) =>
      current.map((item) => (item.id === member.id ? member : item)),
    );
  }

  async function handleRemoveMember(memberId: string) {
    await removeWorkspaceMember(session.access_token, workspaceId, memberId);
    setMembers((current) => current.filter((item) => item.id !== memberId));
  }

  async function handlePositionChange(nodeId: string, x: number, y: number) {
    const draggedNode = nodes.find((node) => node.id === nodeId);
    if (draggedNode?.is_pending) {
      pendingNodesRef.current.set(nodeId, {
        ...draggedNode,
        position_x: x,
        position_y: y,
      });
      pendingNodePositions.current.set(nodeId, { x, y });
      setNodes((current) => {
        const nextNodes = current.map((node) =>
          node.id === nodeId
            ? { ...node, position_x: x, position_y: y }
            : node,
        );
        nodesRef.current = nextNodes;
        return nextNodes;
      });
      return;
    }

    const saveVersion = (positionSaveVersions.current.get(nodeId) ?? 0) + 1;
    positionSaveVersions.current.set(nodeId, saveVersion);

    setNodes((current) => {
      const nextNodes = current.map((node) =>
        node.id === nodeId
          ? { ...node, position_x: x, position_y: y }
          : node,
      );
      nodesRef.current = nextNodes;
      return nextNodes;
    });

    try {
      const updated = await updateExchangeNodePosition(session.access_token, nodeId, {
        position_x: x,
        position_y: y,
      });
      if (positionSaveVersions.current.get(nodeId) !== saveVersion) {
        return;
      }
      setNodes((current) => {
        const nextNodes = current.map((node) =>
          node.id === updated.id ? updated : node,
        );
        nodesRef.current = nextNodes;
        return nextNodes;
      });
    } catch (positionError) {
      if (positionSaveVersions.current.get(nodeId) !== saveVersion) {
        return;
      }
      setError(
        positionError instanceof Error
          ? positionError.message
          : "Could not save node position.",
      );
      await refreshWorkspace();
    }
  }

  function handleSelectNode(nodeId: string) {
    setDetailPanelOpen(true);
    setCollapsedNodeIds((current) =>
      expandAncestorSet(current, nodes, nodeId, false),
    );
    setActiveNodeId((current) => (current === nodeId ? current : nodeId));
    setSelectedNodeIds((current) =>
      current.length === 1 && current[0] === nodeId ? current : [nodeId],
    );
  }

  function handleSelectNodeFromSidebar(nodeId: string) {
    handleSelectNode(nodeId);
    setCenterNodeRequest((current) => ({
      nodeId,
      requestId: (current?.requestId ?? 0) + 1,
    }));
  }

  const handleSelectionChange = useCallback((ids: string[]) => {
    setSelectedNodeIds((current) =>
      sameStringSet(current, ids) ? current : ids,
    );
  }, []);

  const handleCreateChild = useCallback(
    async (node: ExchangeNode, prompt: string) => {
      await createNodeFromParent(node, prompt);
    },
    [createNodeFromParent],
  );

  const toggleLayerCollapsed = useCallback((nodeId: string) => {
    setCollapsedNodeIds((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, []);

  function startWorkspaceTitleEdit() {
    if (!workspace || savingWorkspaceTitle) {
      return;
    }

    setWorkspaceTitleDraft(workspace.title);
    setEditingWorkspaceTitle(true);
    setError(null);
  }

  function cancelWorkspaceTitleEdit() {
    setEditingWorkspaceTitle(false);
    setWorkspaceTitleDraft("");
  }

  async function saveWorkspaceTitle() {
    if (!workspace || savingWorkspaceTitle) {
      return;
    }

    const nextTitle = workspaceTitleUpdateValue(
      workspace.title,
      workspaceTitleDraft,
    );
    if (!nextTitle) {
      cancelWorkspaceTitleEdit();
      return;
    }

    setSavingWorkspaceTitle(true);
    setError(null);
    try {
      const updatedWorkspace = await updateWorkspace(
        session.access_token,
        workspaceId,
        nextTitle,
      );
      setWorkspace(updatedWorkspace);
      setEditingWorkspaceTitle(false);
      setWorkspaceTitleDraft("");
    } catch (renameError) {
      setError(
        renameError instanceof Error
          ? renameError.message
          : "Could not rename project.",
      );
    } finally {
      setSavingWorkspaceTitle(false);
    }
  }

  return (
    <main className="grid h-screen grid-cols-[auto_1fr_auto] overflow-hidden bg-[#f3f3f1] text-[#070707]">
      <aside
        style={{ width: sidebarWidth }}
        className="relative hidden h-full shrink-0 flex-col border-r border-black/[0.06] bg-white/82 shadow-[18px_0_70px_rgba(7,7,7,0.04)] backdrop-blur-xl lg:flex"
      >
        <div className="flex h-14 items-center justify-between border-b border-black/[0.06] px-3">
          <button
            type="button"
            onClick={() => router.push("/app")}
            className="flex items-center gap-2 rounded-full px-2.5 py-2 text-sm font-semibold text-black/62 hover:bg-black/[0.05] hover:text-black"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Projects
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSharePanelOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-black/58 hover:bg-black/[0.06] hover:text-black"
              aria-label="Manage collaborators"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="border-b border-black/[0.06] p-3">
          {editingWorkspaceTitle ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void saveWorkspaceTitle();
              }}
              className="flex items-center gap-1"
            >
              <input
                ref={workspaceTitleInputRef}
                value={workspaceTitleDraft}
                onChange={(event) => setWorkspaceTitleDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    cancelWorkspaceTitleEdit();
                  }
                }}
                disabled={savingWorkspaceTitle}
                className="min-w-0 flex-1 rounded-[0.55rem] border border-black/[0.1] bg-white px-2 py-1 text-lg font-black tracking-[-0.03em] outline-none ring-black/20 focus:ring-2 disabled:opacity-60"
                aria-label="Project name"
              />
              <button
                type="submit"
                disabled={savingWorkspaceTitle}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-black/58 transition hover:bg-black/[0.06] hover:text-black disabled:cursor-not-allowed disabled:opacity-45"
                aria-label="Save project name"
              >
                {savingWorkspaceTitle ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={cancelWorkspaceTitleEdit}
                disabled={savingWorkspaceTitle}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-black/42 transition hover:bg-black/[0.06] hover:text-black disabled:cursor-not-allowed disabled:opacity-45"
                aria-label="Cancel project rename"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={startWorkspaceTitleEdit}
              disabled={!workspace}
              className="group flex max-w-full items-center gap-1.5 rounded-md text-left disabled:pointer-events-none"
              aria-label="Rename project"
            >
              <span className="min-w-0 truncate text-lg font-black tracking-[-0.03em] group-hover:underline group-hover:decoration-black/18 group-hover:underline-offset-4">
                {workspace?.title ?? "Project"}
              </span>
              <Pencil
                className="h-3.5 w-3.5 shrink-0 text-black/28 transition group-hover:text-black/58"
                aria-hidden="true"
              />
            </button>
          )}
          <label className="mt-3 flex h-9 items-center gap-2 rounded-full border border-black/[0.06] bg-[#f3f3f1] px-3 text-sm text-black/45">
            <Search className="h-4 w-4" aria-hidden="true" />
            <input
              value={layerSearch}
              onChange={(event) => setLayerSearch(event.target.value)}
              className="min-w-0 flex-1 bg-transparent text-black outline-none placeholder:text-black/34"
              placeholder="Find nodes"
            />
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          <div className="mb-2 flex items-center justify-between px-2 py-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-black/38">
              Layers
            </p>
            <GitBranch className="h-4 w-4 text-black/34" aria-hidden="true" />
          </div>
          {nodes.length === 0 ? (
            <p className="px-2 py-3 text-sm leading-6 text-black/48">
              No nodes yet. Ask your first question from the composer.
            </p>
          ) : layerRows.length === 0 ? (
            <p className="px-2 py-3 text-sm leading-6 text-black/48">
              No matching nodes.
            </p>
          ) : (
            <div className="space-y-0.5">
              {layerRows.map(({ node, depth, hasChildren, isCollapsed }) => {
                const isActive = node.id === activeNodeId;
                const isSelected = selectedNodeIds.includes(node.id);
                const isLatestGenerated = node.id === latestGeneratedNodeId;

                return (
                  <div
                    key={node.id}
                    style={{ paddingLeft: 8 + depth * 18 }}
                    className="group relative flex items-center gap-1 pr-4"
                  >
                    {!layerSearchActive ? (
                      <button
                        type="button"
                        onClick={() => toggleLayerCollapsed(node.id)}
                        disabled={!hasChildren}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition ${
                          hasChildren
                            ? "text-black/34 hover:bg-black/[0.05] hover:text-black/78"
                            : "pointer-events-none opacity-0"
                        }`}
                        aria-label={
                          isCollapsed
                            ? `Expand ${firstLine(node.user_prompt)}`
                            : `Collapse ${firstLine(node.user_prompt)}`
                        }
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleSelectNodeFromSidebar(node.id)}
                      className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg py-2 pl-2 pr-2 text-left text-sm transition ${
                        isActive
                          ? "bg-[#070707] text-white shadow-[0_10px_28px_rgba(7,7,7,0.12)]"
                          : isSelected
                            ? "bg-black/[0.08] text-black"
                            : "text-black/58 hover:bg-black/[0.05] hover:text-black"
                      }`}
                    >
                      {depth > 0 ? (
                        <span className="h-px w-3 shrink-0 bg-black/16" />
                      ) : null}
                      <FileText
                        className={`h-4 w-4 shrink-0 ${
                          isActive || isSelected
                            ? "text-[#24b880]"
                            : "text-black/32 group-hover:text-black/52"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {firstLine(node.user_prompt)}
                      </span>
                    </button>
                    {isLatestGenerated ? (
                      <span
                        className="absolute right-1 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-[#24b880] shadow-[0_0_12px_rgba(36,184,128,0.42)]"
                        aria-label="Latest generated node"
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="relative border-t border-black/[0.06] p-3">
          {accountMenuState.isMenuOpen ? (
            <div className="absolute bottom-[calc(100%+8px)] left-3 right-3 z-30 overflow-hidden rounded-[0.8rem] border border-black/[0.08] bg-white shadow-[0_18px_70px_rgba(7,7,7,0.16)]">
              <button
                type="button"
                onClick={() => {
                  dispatchAccountMenu({ type: "close-menu" });
                  router.push("/app");
                }}
                className="flex w-full items-center gap-3 px-3 py-3 text-left text-sm font-medium text-black/70 hover:bg-black/[0.04] hover:text-black"
              >
                <LayoutDashboard className="h-4 w-4 text-black/42" aria-hidden="true" />
                Dashboard
              </button>
              <div className="flex items-center gap-3 border-t border-black/[0.06] px-3 py-3 text-sm text-black/48">
                <Languages className="h-4 w-4 text-black/34" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-black/62">Language</p>
                  <p className="mt-0.5 text-xs text-black/38">English</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dispatchAccountMenu({ type: "request-sign-out" })}
                className="flex w-full items-center gap-3 border-t border-black/[0.06] px-3 py-3 text-left text-sm font-semibold text-ember-500 hover:bg-ember-400/10"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => dispatchAccountMenu({ type: "toggle-menu" })}
            aria-expanded={accountMenuState.isMenuOpen}
            className="flex w-full items-center gap-3 rounded-[0.8rem] border border-black/[0.06] bg-[#f8f8f6] px-3 py-2.5 text-left transition hover:border-black/[0.1] hover:bg-white"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#070707] text-white">
              <CircleUserRound className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-black/76">
                Account management
              </span>
              <span className="block truncate text-xs text-black/42">
                {session.user.email ?? "Signed in"}
              </span>
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-black/36 transition ${
                accountMenuState.isMenuOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>
        </div>

        <div
          onMouseDown={beginSidebarResize}
          className="absolute right-0 top-0 h-full w-1 cursor-col-resize bg-transparent hover:bg-black/20"
          aria-hidden="true"
        />
      </aside>

      <section className="relative min-w-0">
        {!detailPanelOpen ? (
          <button
            type="button"
            onClick={() => setDetailPanelOpen(true)}
            className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.08] bg-white/82 text-black/62 shadow-[0_18px_50px_rgba(7,7,7,0.12)] backdrop-blur-xl hover:bg-white hover:text-black"
            aria-label="Show detail panel"
          >
            <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}

        {error ? (
          <div className="absolute left-4 top-4 z-20 rounded-[0.7rem] border border-ember-500/30 bg-white/88 px-4 py-3 text-sm text-ember-500 shadow-[0_18px_54px_rgba(7,7,7,0.08)] backdrop-blur">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-black/48" />
          </div>
        ) : (
          <ExchangeCanvas
            nodes={nodes}
            activeNodeId={activeNodeId}
            selectedNodeIds={selectedNodeIds}
            activePathIds={activePathIds}
            centerNodeRequest={centerNodeRequest}
            onSelectNode={handleSelectNode}
            onSelectionChange={handleSelectionChange}
            onCreateChild={handleCreateChild}
            onDeleteNode={requestDeleteNode}
            canDeleteNodes={canManageWorkspace}
            onPositionChange={handlePositionChange}
          />
        )}

      </section>

      {detailPanelOpen ? (
        <NodeDetailPanel
          activeNode={activeNode}
          selectedNodes={selectedNodes}
          width={detailPanelWidth}
          model={model}
          onResizeStart={beginDetailPanelResize}
          onClose={() => setDetailPanelOpen(false)}
          onModelChange={setModel}
          onCreateNode={handleCreateNode}
        />
      ) : null}

      {nodePendingDeletion ? (
        <DeleteNodeDialog
          node={nodePendingDeletion}
          descendantCount={pendingDeletionDescendantCount}
          deleting={deletingNodeId === nodePendingDeletion.id}
          onCancel={() => setNodePendingDeletion(null)}
          onConfirm={confirmDeleteNode}
        />
      ) : null}

      {accountMenuState.isSignOutConfirmationOpen ? (
        <SignOutDialog
          onCancel={() => dispatchAccountMenu({ type: "cancel-sign-out" })}
          onConfirm={onSignOut}
        />
      ) : null}

      {sharePanelOpen && workspace ? (
        <SharePanel
          workspace={workspace}
          members={members}
          invitations={invitations}
          canManage={canManageWorkspace}
          currentUserEmail={session.user.email ?? null}
          currentUserId={session.user.id}
          onClose={() => setSharePanelOpen(false)}
          onInvite={handleInviteMember}
          onUpdateMemberRole={handleUpdateMemberRole}
          onRemoveMember={handleRemoveMember}
        />
      ) : null}
    </main>
  );
}

function SignOutDialog({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/32 px-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="sign-out-title"
        className="w-full max-w-[380px] rounded-[0.8rem] border border-black/[0.06] bg-white p-5 text-[#070707] shadow-[0_28px_120px_rgba(7,7,7,0.2)]"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-ember-400/12 text-ember-500">
          <LogOut className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 id="sign-out-title" className="mt-5 text-xl font-black tracking-[-0.02em]">
          Bist du sicher?
        </h2>
        <p className="mt-3 text-sm leading-6 text-black/58">
          Du wirst aus Branchr ausgeloggt.
        </p>
        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-black/10 px-4 py-2 text-sm font-semibold text-black/62 transition hover:bg-black/[0.05] hover:text-black"
          >
            Abbrechen
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-full bg-[#070707] px-4 py-2 text-sm font-semibold text-white transition hover:bg-black/80"
          >
            Ausloggen
          </button>
        </div>
      </section>
    </div>
  );
}

function SharePanel({
  workspace,
  members,
  invitations,
  canManage,
  currentUserEmail,
  currentUserId,
  onClose,
  onInvite,
  onUpdateMemberRole,
  onRemoveMember,
}: {
  workspace: Workspace;
  members: WorkspaceMember[];
  invitations: WorkspaceInvitation[];
  canManage: boolean;
  currentUserEmail: string | null;
  currentUserId: string;
  onClose: () => void;
  onInvite: (email: string, role: AssignableWorkspaceRole) => Promise<void>;
  onUpdateMemberRole: (
    memberId: string,
    role: AssignableWorkspaceRole,
  ) => Promise<void>;
  onRemoveMember: (memberId: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AssignableWorkspaceRole>("user");
  const [submitting, setSubmitting] = useState(false);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || submitting) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onInvite(email.trim(), role);
      setEmail("");
      setRole("user");
    } catch (inviteError) {
      setError(
        inviteError instanceof Error
          ? inviteError.message
          : "Could not send invitation.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function updateRole(memberId: string, nextRole: AssignableWorkspaceRole) {
    setUpdatingMemberId(memberId);
    setError(null);
    try {
      await onUpdateMemberRole(memberId, nextRole);
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Could not update member.",
      );
    } finally {
      setUpdatingMemberId(null);
    }
  }

  async function removeMember(memberId: string) {
    setUpdatingMemberId(memberId);
    setError(null);
    try {
      await onRemoveMember(memberId);
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? removeError.message
          : "Could not remove member.",
      );
    } finally {
      setUpdatingMemberId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/32 backdrop-blur-sm">
      <aside className="flex h-full w-full max-w-[420px] flex-col border-l border-black/[0.08] bg-white text-[#070707] shadow-[0_28px_120px_rgba(7,7,7,0.2)]">
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.06] p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-black/38">
              Collaboration
            </p>
            <h2 className="mt-2 text-xl font-black tracking-[-0.02em]">{workspace.title}</h2>
            <p className="mt-1 text-sm text-black/52">
              Your access: {workspaceRoleLabel(workspace.access_role)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.08] text-black/58 hover:bg-black/[0.05] hover:text-black"
            aria-label="Close collaboration panel"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {error ? (
            <p className="mb-4 rounded-[0.7rem] border border-ember-500/30 bg-ember-400/10 px-3 py-2 text-sm text-ember-500">
              {error}
            </p>
          ) : null}

          {canManage ? (
            <form
              onSubmit={handleSubmit}
              className="rounded-[0.8rem] border border-black/[0.06] bg-[#f8f8f6] p-3"
            >
              <label className="block text-sm font-medium">
                Invite by email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-2 w-full rounded-full border border-black/[0.08] bg-white px-3 py-2 text-sm outline-none ring-black/20 focus:ring-2"
                  placeholder="teammate@example.com"
                  required
                />
              </label>
              <div className="mt-3 flex items-center gap-2">
                <select
                  value={role}
                  onChange={(event) =>
                    setRole(event.target.value as AssignableWorkspaceRole)
                  }
                  className="min-w-0 flex-1 rounded-full border border-black/[0.08] bg-white px-3 py-2 text-sm outline-none ring-black/20 focus:ring-2"
                >
                  <option value="user">User access</option>
                  <option value="admin">Admin access</option>
                </select>
                <button
                  type="submit"
                  disabled={submitting || !email.trim()}
                  className="flex h-10 items-center gap-2 rounded-full bg-[#070707] px-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                  )}
                  Invite
                </button>
              </div>
            </form>
          ) : (
            <p className="rounded-[0.8rem] border border-black/[0.06] bg-[#f8f8f6] p-4 text-sm leading-6 text-black/58">
              User access can add branches, but only admins can invite people or delete nodes.
            </p>
          )}

          <section className="mt-6">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Shield className="h-4 w-4 text-[#24b880]" aria-hidden="true" />
              Members
            </div>
            <div className="space-y-2">
              <MemberRow
                email={
                  workspace.access_role === "owner" && currentUserEmail
                    ? currentUserEmail
                    : "Project owner"
                }
                role="owner"
                current={workspace.access_role === "owner"}
              />
              {members.map((member) => (
                <MemberRow
                  key={member.id}
                  email={member.email ?? member.user_id}
                  role={member.role}
                  current={member.user_id === currentUserId}
                  disabled={!canManage || updatingMemberId === member.id}
                  onRoleChange={
                    canManage
                      ? (nextRole) => void updateRole(member.id, nextRole)
                      : undefined
                  }
                  onRemove={
                    canManage ? () => void removeMember(member.id) : undefined
                  }
                />
              ))}
            </div>
          </section>

          <section className="mt-6">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Mail className="h-4 w-4 text-[#005eff]" aria-hidden="true" />
              Pending invites
            </div>
            {invitations.length === 0 ? (
              <p className="rounded-[0.7rem] border border-black/[0.06] bg-[#f8f8f6] px-3 py-4 text-sm text-black/48">
                No pending invitations.
              </p>
            ) : (
              <div className="space-y-2">
                {invitations.map((invitation) => (
                  <div
                    key={invitation.id}
                    className="rounded-[0.7rem] border border-black/[0.06] bg-[#f8f8f6] px-3 py-3"
                  >
                    <p className="truncate text-sm font-medium">
                      {invitation.invitee_email}
                    </p>
                    <p className="mt-1 text-xs text-black/48">
                      {workspaceRoleLabel(invitation.role)} access ·{" "}
                      {invitation.email_sent ? "Email sent" : "In-app only"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}

function MemberRow({
  email,
  role,
  current = false,
  disabled = false,
  onRoleChange,
  onRemove,
}: {
  email: string;
  role: Workspace["access_role"];
  current?: boolean;
  disabled?: boolean;
  onRoleChange?: (role: AssignableWorkspaceRole) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-[0.7rem] border border-black/[0.06] bg-[#f8f8f6] px-3 py-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#070707] text-sm font-semibold text-white">
        {email[0]?.toUpperCase() ?? "U"}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{email}</p>
        {current ? <p className="mt-1 text-xs text-black/42">You</p> : null}
      </div>
      {role === "owner" || !onRoleChange ? (
        <span className="rounded-full bg-[#f3f3f1] px-2.5 py-1 text-xs font-semibold text-black/52">
          {workspaceRoleLabel(role)}
        </span>
      ) : (
        <select
          value={role}
          disabled={disabled}
          onChange={(event) =>
            onRoleChange(event.target.value as AssignableWorkspaceRole)
          }
          className="rounded-full border border-black/[0.08] bg-white px-2 py-1.5 text-xs outline-none disabled:cursor-not-allowed disabled:opacity-55"
        >
          <option value="user">User</option>
          <option value="admin">Admin</option>
        </select>
      )}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          className="flex h-8 w-8 items-center justify-center rounded-full text-ember-500 hover:bg-ember-400/10 disabled:cursor-not-allowed disabled:opacity-45"
          aria-label={`Remove ${email}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function DeleteNodeDialog({
  node,
  descendantCount,
  deleting,
  onCancel,
  onConfirm,
}: {
  node: ExchangeNode;
  descendantCount: number;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const affectedCount = descendantCount + 1;
  const descendantCopy =
    descendantCount === 0
      ? "No child exchanges will be removed."
      : `This will also delete ${descendantCount} child exchange${
          descendantCount === 1 ? "" : "s"
        }.`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/32 px-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-node-title"
        className="w-full max-w-[420px] rounded-[0.8rem] border border-black/[0.06] bg-white p-5 text-[#070707] shadow-[0_28px_120px_rgba(7,7,7,0.2)]"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ember-400/12 text-ember-500">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-black/52 transition hover:bg-black/[0.06] hover:text-black disabled:cursor-not-allowed disabled:opacity-45"
            aria-label="Cancel deletion"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <h2 id="delete-node-title" className="mt-5 text-xl font-black tracking-[-0.02em]">
          Delete this exchange?
        </h2>
        <p className="mt-3 line-clamp-2 rounded-[0.7rem] border border-black/[0.06] bg-[#f8f8f6] px-4 py-3 text-sm leading-6 text-black/70">
          {firstLine(node.user_prompt)}
        </p>
        <p className="mt-4 text-sm leading-6 text-black/58">
          {descendantCopy} {affectedCount} exchange
          {affectedCount === 1 ? "" : "s"} will be permanently removed.
        </p>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="rounded-full border border-black/10 px-4 py-2 text-sm font-semibold text-black/62 transition hover:bg-black/[0.05] hover:text-black disabled:cursor-not-allowed disabled:opacity-45"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              void onConfirm();
            }}
            disabled={deleting}
            className="flex items-center gap-2 rounded-full bg-ember-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ember-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {deleting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            )}
            Delete
          </button>
        </div>
      </section>
    </div>
  );
}

function buildAncestorPath(nodes: ExchangeNode[], activeNodeId: string | null) {
  if (!activeNodeId) {
    return [];
  }
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const path: ExchangeNode[] = [];
  let current = byId.get(activeNodeId) ?? null;
  while (current) {
    path.push(current);
    current = current.parent_node_id
      ? byId.get(current.parent_node_id) ?? null
      : null;
  }
  return path.reverse();
}

function buildPendingNode({
  nodes,
  parentNode,
  prompt,
  model,
  workspaceId,
}: {
  nodes: ExchangeNode[];
  parentNode: ExchangeNode | null;
  prompt: string;
  model: string;
  workspaceId: string;
}): ExchangeNode {
  const [positionX, positionY] = initialPendingNodePosition(nodes, parentNode);
  const sortOrder = nodes.filter(
    (node) => node.parent_node_id === (parentNode?.id ?? null),
  ).length;

  return {
    id: `pending-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`,
    workspace_id: workspaceId,
    parent_node_id: parentNode?.id ?? null,
    user_prompt: prompt,
    assistant_response: "",
    model,
    position_x: positionX,
    position_y: positionY,
    sort_order: sortOrder,
    created_at: new Date().toISOString(),
    child_count: 0,
    is_pending: true,
  };
}

function initialPendingNodePosition(
  nodes: ExchangeNode[],
  parentNode: ExchangeNode | null,
) {
  if (!parentNode && nodes.length === 0) {
    return [80, 120] as const;
  }

  const anchorX = parentNode?.position_x ?? 80;
  const anchorY = parentNode?.position_y ?? 120;
  const candidates = branchPositionCandidates(anchorX, anchorY);
  return candidates.reduce((best, candidate) =>
    minimumNodeDistance(candidate[0], candidate[1], nodes) >
    minimumNodeDistance(best[0], best[1], nodes)
      ? candidate
      : best,
  );
}

function branchPositionCandidates(anchorX: number, anchorY: number) {
  const radius = 390;
  const angles = [
    0,
    Math.PI / 2,
    -Math.PI / 2,
    Math.PI,
    Math.PI / 4,
    -Math.PI / 4,
    (3 * Math.PI) / 4,
    (-3 * Math.PI) / 4,
  ];
  const radii = [radius, radius * 1.28];

  return radii.flatMap((candidateRadius) =>
    angles.map((angle) => [
      Math.round((anchorX + Math.cos(angle) * candidateRadius) * 1000) / 1000,
      Math.round((anchorY + Math.sin(angle) * candidateRadius) * 1000) / 1000,
    ] as const),
  );
}

function minimumNodeDistance(x: number, y: number, nodes: ExchangeNode[]) {
  if (nodes.length === 0) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.min(
    ...nodes.map(
      (node) =>
        ((x - node.position_x) ** 2 + (y - node.position_y) ** 2) ** 0.5,
    ),
  );
}

function positionsDiffer(
  leftX: number,
  leftY: number,
  rightX: number,
  rightY: number,
) {
  return Math.abs(leftX - rightX) > 0.5 || Math.abs(leftY - rightY) > 0.5;
}

function expandAncestorSet(
  collapsedNodeIds: Set<string>,
  nodes: ExchangeNode[],
  nodeId: string,
  includeSelf: boolean,
) {
  const next = new Set(collapsedNodeIds);
  let changed = false;
  for (const expandedNodeId of getAncestorIds(nodes, nodeId, includeSelf)) {
    if (next.delete(expandedNodeId)) {
      changed = true;
    }
  }

  return changed ? next : collapsedNodeIds;
}

function getAncestorIds(
  nodes: ExchangeNode[],
  nodeId: string,
  includeSelf: boolean,
) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const ids: string[] = [];
  let current = includeSelf ? byId.get(nodeId) : null;

  if (!includeSelf) {
    const selectedNode = byId.get(nodeId);
    current = selectedNode?.parent_node_id
      ? byId.get(selectedNode.parent_node_id)
      : undefined;
  }

  while (current) {
    ids.push(current.id);
    current = current.parent_node_id
      ? byId.get(current.parent_node_id)
      : undefined;
  }

  return ids;
}

function countDescendants(nodes: ExchangeNode[], nodeId: string) {
  const childrenByParent = new Map<string, ExchangeNode[]>();

  for (const node of nodes) {
    if (!node.parent_node_id) {
      continue;
    }

    const children = childrenByParent.get(node.parent_node_id) ?? [];
    children.push(node);
    childrenByParent.set(node.parent_node_id, children);
  }

  let count = 0;
  const stack = [...(childrenByParent.get(nodeId) ?? [])];

  while (stack.length > 0) {
    const child = stack.pop();
    if (!child) {
      continue;
    }

    count += 1;
    stack.push(...(childrenByParent.get(child.id) ?? []));
  }

  return count;
}

function firstLine(value: string) {
  return value.split("\n").find(Boolean)?.trim() || "Untitled exchange";
}

function workspaceRoleLabel(role: Workspace["access_role"]) {
  if (role === "owner") {
    return "Owner";
  }
  if (role === "admin") {
    return "Admin";
  }
  return "User";
}

function sameStringSet(left: string[], right: string[]) {
  if (left.length !== right.length) {
    return false;
  }

  const rightSet = new Set(right);
  return left.every((value) => rightSet.has(value));
}
