import type {
  AssignableWorkspaceRole,
  ExchangeNode,
  Workspace,
  WorkspaceDetail,
  WorkspaceInvitation,
  WorkspaceMember,
} from "@/lib/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "/api";

type ApiOptions = RequestInit & {
  token: string;
};

async function apiRequest<T>(path: string, { token, headers, ...init }: ApiOptions) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...headers,
    },
  });

  if (!response.ok) {
    let message = `Request failed with ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) {
        message = body.detail;
      }
    } catch {
      // Keep the status-based fallback.
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function listWorkspaces(token: string) {
  return apiRequest<{ workspaces: Workspace[] }>("/workspaces", { token });
}

export function createWorkspace(token: string, title: string) {
  return apiRequest<WorkspaceDetail>("/workspaces", {
    token,
    method: "POST",
    body: JSON.stringify({ title }),
  });
}

export function updateWorkspace(token: string, workspaceId: string, title: string) {
  return apiRequest<Workspace>(`/workspaces/${workspaceId}`, {
    token,
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export function deleteWorkspace(token: string, workspaceId: string) {
  return apiRequest<void>(`/workspaces/${workspaceId}`, {
    token,
    method: "DELETE",
  });
}

export function getWorkspace(token: string, workspaceId: string) {
  return apiRequest<WorkspaceDetail>(`/workspaces/${workspaceId}`, { token });
}

export function listInvitations(token: string) {
  return apiRequest<{ invitations: WorkspaceInvitation[] }>("/invitations", {
    token,
  });
}

export function acceptInvitation(token: string, invitationId: string) {
  return apiRequest<Workspace>(`/invitations/${invitationId}/accept`, {
    token,
    method: "POST",
  });
}

export function declineInvitation(token: string, invitationId: string) {
  return apiRequest<void>(`/invitations/${invitationId}/decline`, {
    token,
    method: "POST",
  });
}

export function createWorkspaceInvitation(
  token: string,
  workspaceId: string,
  payload: { email: string; role: AssignableWorkspaceRole },
) {
  return apiRequest<WorkspaceInvitation>(`/workspaces/${workspaceId}/invitations`, {
    token,
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateWorkspaceMember(
  token: string,
  workspaceId: string,
  memberId: string,
  payload: { role: AssignableWorkspaceRole },
) {
  return apiRequest<WorkspaceMember>(
    `/workspaces/${workspaceId}/members/${memberId}`,
    {
      token,
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function removeWorkspaceMember(
  token: string,
  workspaceId: string,
  memberId: string,
) {
  return apiRequest<void>(`/workspaces/${workspaceId}/members/${memberId}`, {
    token,
    method: "DELETE",
  });
}

export function createExchangeNode(
  token: string,
  workspaceId: string,
  payload: {
    parent_node_id: string | null;
    user_prompt: string;
    model: string;
  },
) {
  return apiRequest<ExchangeNode>(`/workspaces/${workspaceId}/nodes`, {
    token,
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateExchangeNodePosition(
  token: string,
  nodeId: string,
  payload: { position_x: number; position_y: number; sort_order?: number },
) {
  return apiRequest<ExchangeNode>(`/nodes/${nodeId}/position`, {
    token,
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteExchangeNode(token: string, nodeId: string) {
  return apiRequest<void>(`/nodes/${nodeId}`, {
    token,
    method: "DELETE",
  });
}
