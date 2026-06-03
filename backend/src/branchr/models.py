from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


DEFAULT_MODEL_ID = "openrouter/owl-alpha"


class ModelOut(BaseModel):
    id: str
    label: str
    description: str


def model_catalog() -> list[ModelOut]:
    return [
        ModelOut(
            id=DEFAULT_MODEL_ID,
            label="OpenRouter Owl Alpha",
            description="OpenRouter-hosted alpha model for exploratory chat.",
        ),
    ]


class UserOut(BaseModel):
    id: str
    email: str | None = None


WorkspaceRole = Literal["owner", "admin", "user"]
AssignableWorkspaceRole = Literal["admin", "user"]
InvitationStatus = Literal["pending", "accepted", "declined"]


class WorkspaceOut(BaseModel):
    id: str
    user_id: str
    title: str
    created_at: datetime
    updated_at: datetime
    node_count: int = 0
    access_role: WorkspaceRole = "owner"


class WorkspacesOut(BaseModel):
    workspaces: list[WorkspaceOut]


class ExchangeNodeOut(BaseModel):
    id: str
    workspace_id: str
    parent_node_id: str | None
    user_prompt: str
    assistant_response: str
    model: str
    position_x: float
    position_y: float
    sort_order: int
    created_at: datetime
    child_count: int = 0


class WorkspaceDetail(BaseModel):
    workspace: WorkspaceOut
    nodes: list[ExchangeNodeOut]
    members: list["WorkspaceMemberOut"] = Field(default_factory=list)
    invitations: list["WorkspaceInvitationOut"] = Field(default_factory=list)


class WorkspaceCreate(BaseModel):
    title: str = Field(min_length=1, max_length=120)


class WorkspaceUpdate(BaseModel):
    title: str = Field(min_length=1, max_length=120)


class ExchangeNodeCreate(BaseModel):
    parent_node_id: str | None = None
    user_prompt: str = Field(min_length=1, max_length=12000)
    model: str = DEFAULT_MODEL_ID


class ExchangeNodeUpdate(BaseModel):
    user_prompt: str | None = Field(default=None, min_length=1, max_length=12000)
    assistant_response: str | None = Field(default=None, min_length=1)
    model: str | None = None


class ExchangeNodePositionUpdate(BaseModel):
    position_x: float
    position_y: float
    sort_order: int | None = None


class WorkspaceInviteCreate(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    role: AssignableWorkspaceRole = "user"


class WorkspaceMemberUpdate(BaseModel):
    role: AssignableWorkspaceRole


class WorkspaceMemberOut(BaseModel):
    id: str
    workspace_id: str
    user_id: str
    email: str | None = None
    role: AssignableWorkspaceRole
    created_at: datetime


class WorkspaceInvitationOut(BaseModel):
    id: str
    workspace_id: str
    workspace_title: str | None = None
    inviter_user_id: str
    invitee_email: str
    role: AssignableWorkspaceRole
    status: InvitationStatus
    email_sent: bool = False
    created_at: datetime
    responded_at: datetime | None = None


class WorkspaceMembersOut(BaseModel):
    members: list[WorkspaceMemberOut]
    invitations: list[WorkspaceInvitationOut]


class WorkspaceInvitationsOut(BaseModel):
    invitations: list[WorkspaceInvitationOut]


WorkspaceDetail.model_rebuild()
