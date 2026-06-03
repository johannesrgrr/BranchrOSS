export type Workspace = {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
  node_count: number;
  access_role: WorkspaceRole;
};

export type WorkspaceRole = "owner" | "admin" | "user";

export type AssignableWorkspaceRole = "admin" | "user";

export type ExchangeNode = {
  id: string;
  workspace_id: string;
  parent_node_id: string | null;
  user_prompt: string;
  assistant_response: string;
  model: string;
  position_x: number;
  position_y: number;
  sort_order: number;
  created_at: string;
  child_count: number;
  is_pending?: boolean;
};

export type WorkspaceDetail = {
  workspace: Workspace;
  nodes: ExchangeNode[];
  members: WorkspaceMember[];
  invitations: WorkspaceInvitation[];
};

export type WorkspaceMember = {
  id: string;
  workspace_id: string;
  user_id: string;
  email: string | null;
  role: AssignableWorkspaceRole;
  created_at: string;
};

export type WorkspaceInvitation = {
  id: string;
  workspace_id: string;
  workspace_title: string | null;
  inviter_user_id: string;
  invitee_email: string;
  role: AssignableWorkspaceRole;
  status: "pending" | "accepted" | "declined";
  email_sent: boolean;
  created_at: string;
  responded_at: string | null;
};
