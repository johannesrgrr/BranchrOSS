import sys
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware

BACKEND_SRC = Path(__file__).resolve().parents[1] / "backend" / "src"
if str(BACKEND_SRC) not in sys.path:
    sys.path.insert(0, str(BACKEND_SRC))

from branchr.context import ExchangeNodeRecord, build_exchange_context
from branchr.data import SupabaseRepository
from branchr.llm import OpenRouterClient
from branchr.models import (
    ExchangeNodeCreate,
    ExchangeNodeOut,
    ExchangeNodePositionUpdate,
    ExchangeNodeUpdate,
    ModelOut,
    UserOut,
    WorkspaceInvitationOut,
    WorkspaceInvitationsOut,
    WorkspaceInviteCreate,
    WorkspaceMemberOut,
    WorkspaceMembersOut,
    WorkspaceMemberUpdate,
    WorkspaceCreate,
    WorkspaceDetail,
    WorkspaceOut,
    WorkspaceUpdate,
    WorkspacesOut,
    model_catalog,
)

app = FastAPI(title="Branchr API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

repository = SupabaseRepository.from_env()
openrouter = OpenRouterClient.from_env()


async def current_user(authorization: str | None = Header(default=None)) -> UserOut:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token.",
        )
    token = authorization.removeprefix("Bearer ").strip()
    return UserOut.model_validate(await repository.get_user(token))


async def current_user_id(user: UserOut = Depends(current_user)) -> str:
    return user.id


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/me", response_model=UserOut)
async def me(user: UserOut = Depends(current_user)) -> UserOut:
    return user


@app.get("/api/models", response_model=list[ModelOut])
async def models() -> list[ModelOut]:
    return model_catalog()


@app.get("/api/workspaces", response_model=WorkspacesOut)
async def workspaces(user_id: str = Depends(current_user_id)) -> WorkspacesOut:
    return WorkspacesOut(workspaces=await repository.list_workspaces(user_id))


@app.post("/api/workspaces", response_model=WorkspaceDetail)
async def create_workspace(
    payload: WorkspaceCreate,
    user_id: str = Depends(current_user_id),
) -> WorkspaceDetail:
    workspace = await repository.create_workspace(user_id, payload.title)
    return await repository.get_workspace_detail(user_id, workspace.id)


@app.get("/api/workspaces/{workspace_id}", response_model=WorkspaceDetail)
async def workspace_detail(
    workspace_id: str,
    user_id: str = Depends(current_user_id),
) -> WorkspaceDetail:
    return await repository.get_workspace_detail(user_id, workspace_id)


@app.patch("/api/workspaces/{workspace_id}", response_model=WorkspaceOut)
async def update_workspace(
    workspace_id: str,
    payload: WorkspaceUpdate,
    user_id: str = Depends(current_user_id),
) -> WorkspaceOut:
    return await repository.update_workspace(user_id, workspace_id, payload.title)


@app.delete("/api/workspaces/{workspace_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_workspace(
    workspace_id: str,
    user_id: str = Depends(current_user_id),
) -> Response:
    await repository.delete_workspace(user_id, workspace_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post(
    "/api/workspaces/{workspace_id}/nodes",
    response_model=ExchangeNodeOut,
)
async def create_exchange_node(
    workspace_id: str,
    payload: ExchangeNodeCreate,
    user_id: str = Depends(current_user_id),
) -> ExchangeNodeOut:
    await repository.validate_exchange_node_create(
        user_id,
        workspace_id,
        payload.parent_node_id,
    )
    ancestor_path = await repository.get_ancestor_path(user_id, payload.parent_node_id)
    model_messages = build_exchange_context(
        ancestor_path=[ExchangeNodeRecord.from_node(node) for node in ancestor_path],
        next_user_prompt=payload.user_prompt,
    )
    assistant_response = await openrouter.complete(
        model=payload.model,
        messages=model_messages,
    )
    return await repository.create_exchange_node(
        user_id=user_id,
        workspace_id=workspace_id,
        payload=payload,
        assistant_response=assistant_response,
    )


@app.get("/api/invitations", response_model=WorkspaceInvitationsOut)
async def invitations(
    user: UserOut = Depends(current_user),
) -> WorkspaceInvitationsOut:
    return WorkspaceInvitationsOut(
        invitations=await repository.list_pending_invitations(user.email),
    )


@app.post("/api/invitations/{invitation_id}/accept", response_model=WorkspaceOut)
async def accept_invitation(
    invitation_id: str,
    user: UserOut = Depends(current_user),
) -> WorkspaceOut:
    return await repository.accept_invitation(user.id, user.email, invitation_id)


@app.post("/api/invitations/{invitation_id}/decline", status_code=status.HTTP_204_NO_CONTENT)
async def decline_invitation(
    invitation_id: str,
    user: UserOut = Depends(current_user),
) -> Response:
    await repository.decline_invitation(user.email, invitation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get(
    "/api/workspaces/{workspace_id}/members",
    response_model=WorkspaceMembersOut,
)
async def workspace_members(
    workspace_id: str,
    user_id: str = Depends(current_user_id),
) -> WorkspaceMembersOut:
    return WorkspaceMembersOut(
        members=await repository.list_workspace_members(user_id, workspace_id),
        invitations=await repository.list_workspace_invitations(user_id, workspace_id),
    )


@app.post(
    "/api/workspaces/{workspace_id}/invitations",
    response_model=WorkspaceInvitationOut,
)
async def create_workspace_invitation(
    workspace_id: str,
    payload: WorkspaceInviteCreate,
    user: UserOut = Depends(current_user),
) -> WorkspaceInvitationOut:
    return await repository.create_workspace_invitation(
        user.id,
        user.email,
        workspace_id,
        payload,
    )


@app.patch(
    "/api/workspaces/{workspace_id}/members/{member_id}",
    response_model=WorkspaceMemberOut,
)
async def update_workspace_member(
    workspace_id: str,
    member_id: str,
    payload: WorkspaceMemberUpdate,
    user_id: str = Depends(current_user_id),
) -> WorkspaceMemberOut:
    return await repository.update_workspace_member(
        user_id,
        workspace_id,
        member_id,
        payload,
    )


@app.delete(
    "/api/workspaces/{workspace_id}/members/{member_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def remove_workspace_member(
    workspace_id: str,
    member_id: str,
    user_id: str = Depends(current_user_id),
) -> Response:
    await repository.remove_workspace_member(user_id, workspace_id, member_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.patch("/api/nodes/{node_id}", response_model=ExchangeNodeOut)
async def update_exchange_node(
    node_id: str,
    payload: ExchangeNodeUpdate,
    user_id: str = Depends(current_user_id),
) -> ExchangeNodeOut:
    return await repository.update_node(user_id, node_id, payload)


@app.delete("/api/nodes/{node_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_exchange_node(
    node_id: str,
    user_id: str = Depends(current_user_id),
) -> Response:
    await repository.delete_node(user_id, node_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post("/api/nodes/{node_id}/position", response_model=ExchangeNodeOut)
async def update_exchange_node_position(
    node_id: str,
    payload: ExchangeNodePositionUpdate,
    user_id: str = Depends(current_user_id),
) -> ExchangeNodeOut:
    return await repository.update_node_position(user_id, node_id, payload)
