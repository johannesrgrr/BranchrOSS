import os
from collections import Counter
from datetime import UTC, datetime
from math import cos, pi, sin
from typing import Any, Iterable

import httpx
from fastapi import HTTPException, status

from branchr.models import (
    ExchangeNodeCreate,
    ExchangeNodeOut,
    ExchangeNodePositionUpdate,
    ExchangeNodeUpdate,
    WorkspaceInvitationOut,
    WorkspaceInviteCreate,
    WorkspaceMemberOut,
    WorkspaceMemberUpdate,
    WorkspaceOut,
)

WORKSPACE_FIELDS = "id,user_id,title,created_at,updated_at"
WORKSPACE_MEMBER_FIELDS = "id,workspace_id,user_id,email,role,created_at"
WORKSPACE_INVITATION_FIELDS = (
    "id,workspace_id,inviter_user_id,invitee_email,role,status,email_sent,"
    "created_at,responded_at"
)
EXCHANGE_NODE_FIELDS = (
    "id,workspace_id,parent_node_id,user_prompt,assistant_response,model,"
    "position_x,position_y,sort_order,created_at"
)
MANAGE_ROLES = {"owner", "admin"}
WRITE_ROLES = {"owner", "admin", "user"}
ROOT_POSITION_X = 80.0
ROOT_POSITION_Y = 120.0
BRANCH_POSITION_RADIUS = 510.0
NODE_COLLISION_RADIUS = 260.0


class SupabaseRepository:
    def __init__(self, project_url: str | None, service_key: str | None) -> None:
        self.project_url = project_url.rstrip("/") if project_url else None
        self.service_key = service_key

    @classmethod
    def from_env(cls) -> "SupabaseRepository":
        return cls(
            project_url=os.getenv("SUPABASE_PROJECT_URL"),
            service_key=os.getenv("SUPABASE_SECRET_KEY"),
        )

    def _ensure_config(self) -> tuple[str, str]:
        if not self.project_url or not self.service_key:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Supabase backend env vars are not configured.",
            )
        return self.project_url, self.service_key

    async def _request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, str] | None = None,
        json: Any = None,
        prefer: str | None = None,
        bearer_token: str | None = None,
    ) -> Any:
        project_url, service_key = self._ensure_config()
        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {bearer_token or service_key}",
            "Content-Type": "application/json",
        }
        if prefer:
            headers["Prefer"] = prefer

        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.request(
                method,
                f"{project_url}{path}",
                params=params,
                json=json,
                headers=headers,
            )

        if response.status_code >= 400:
            raise HTTPException(
                status_code=response.status_code,
                detail=_supabase_error(response),
            )

        if response.status_code == status.HTTP_204_NO_CONTENT:
            return None
        if not response.content:
            return None
        return response.json()

    async def get_user(self, access_token: str) -> dict[str, str | None]:
        payload = await self._request(
            "GET",
            "/auth/v1/user",
            bearer_token=access_token,
        )
        user_id = payload.get("id") if isinstance(payload, dict) else None
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Supabase user token.",
            )
        return {
            "id": user_id,
            "email": _normalize_email(payload.get("email")),
        }

    async def get_user_id(self, access_token: str) -> str:
        user = await self.get_user(access_token)
        return str(user["id"])

    async def list_workspaces(self, user_id: str) -> list[WorkspaceOut]:
        owned_rows = await self._request(
            "GET",
            "/rest/v1/workspaces",
            params={
                "select": WORKSPACE_FIELDS,
                "user_id": f"eq.{user_id}",
                "order": "updated_at.desc,created_at.desc",
            },
        )

        member_rows = await self._request(
            "GET",
            "/rest/v1/workspace_members",
            params={
                "select": WORKSPACE_MEMBER_FIELDS,
                "user_id": f"eq.{user_id}",
            },
        )
        member_roles = {
            row["workspace_id"]: row["role"]
            for row in member_rows
            if row.get("workspace_id") and row.get("role")
        }
        shared_rows: list[dict[str, Any]] = []
        if member_roles:
            shared_rows = await self._request(
                "GET",
                "/rest/v1/workspaces",
                params={
                    "select": WORKSPACE_FIELDS,
                    "id": _in_filter(list(member_roles)),
                    "order": "updated_at.desc,created_at.desc",
                },
            )

        workspace_by_id: dict[str, WorkspaceOut] = {}
        for row in owned_rows:
            workspace = WorkspaceOut.model_validate(
                {**row, "access_role": "owner"},
            )
            workspace_by_id[workspace.id] = workspace
        for row in shared_rows:
            if row["id"] in workspace_by_id:
                continue
            workspace = WorkspaceOut.model_validate(
                {**row, "access_role": member_roles[row["id"]]},
            )
            workspace_by_id[workspace.id] = workspace

        workspaces = sorted(
            workspace_by_id.values(),
            key=lambda workspace: (workspace.updated_at, workspace.created_at),
            reverse=True,
        )
        node_counts = await self._node_counts_by_workspace(
            [workspace.id for workspace in workspaces]
        )
        return [
            workspace.model_copy(
                update={"node_count": node_counts.get(workspace.id, 0)}
            )
            for workspace in workspaces
        ]

    async def create_workspace(self, user_id: str, title: str) -> WorkspaceOut:
        rows = await self._request(
            "POST",
            "/rest/v1/workspaces",
            json={"user_id": user_id, "title": title},
            params={"select": WORKSPACE_FIELDS},
            prefer="return=representation",
        )
        workspace = WorkspaceOut.model_validate(
            {**_first(rows), "access_role": "owner"},
        )
        return workspace.model_copy(update={"node_count": 0})

    async def update_workspace(
        self,
        user_id: str,
        workspace_id: str,
        title: str,
    ) -> WorkspaceOut:
        current_workspace = await self._require_workspace_role(
            user_id,
            workspace_id,
            MANAGE_ROLES,
        )
        rows = await self._request(
            "PATCH",
            "/rest/v1/workspaces",
            params={
                "id": f"eq.{workspace_id}",
                "select": WORKSPACE_FIELDS,
            },
            json={"title": title},
            prefer="return=representation",
        )
        workspace = WorkspaceOut.model_validate(
            {**_first(rows), "access_role": current_workspace.access_role},
        )
        node_counts = await self._node_counts_by_workspace([workspace_id])
        return workspace.model_copy(
            update={"node_count": node_counts.get(workspace_id, 0)}
        )

    async def delete_workspace(self, user_id: str, workspace_id: str) -> None:
        await self._require_workspace_role(user_id, workspace_id, {"owner"})
        await self._request(
            "DELETE",
            "/rest/v1/workspaces",
            params={"id": f"eq.{workspace_id}"},
        )

    async def get_workspace_detail(self, user_id: str, workspace_id: str):
        workspace = await self._get_workspace(user_id, workspace_id)
        nodes = await self.list_workspace_nodes(user_id, workspace_id)
        from branchr.models import WorkspaceDetail

        return WorkspaceDetail(
            workspace=workspace.model_copy(update={"node_count": len(nodes)}),
            nodes=nodes,
            members=await self.list_workspace_members(user_id, workspace_id),
            invitations=await self.list_workspace_invitations(user_id, workspace_id),
        )

    async def list_workspace_nodes(
        self,
        user_id: str,
        workspace_id: str,
    ) -> list[ExchangeNodeOut]:
        await self._get_workspace(user_id, workspace_id)
        rows = await self._workspace_node_rows(workspace_id)
        return self._build_nodes(rows)

    async def get_node(self, user_id: str, node_id: str) -> ExchangeNodeOut:
        row = await self._get_accessible_node_row(user_id, node_id)
        return self._build_nodes([row])[0]

    async def get_ancestor_path(
        self,
        user_id: str,
        node_id: str | None,
    ) -> list[ExchangeNodeOut]:
        if not node_id:
            return []

        path: list[ExchangeNodeOut] = []
        current = await self.get_node(user_id, node_id)
        while current:
            path.append(current)
            if not current.parent_node_id:
                break
            current = await self.get_node(user_id, current.parent_node_id)

        return list(reversed(path))

    async def validate_exchange_node_create(
        self,
        user_id: str,
        workspace_id: str,
        parent_node_id: str | None,
    ) -> None:
        await self._require_workspace_role(user_id, workspace_id, WRITE_ROLES)
        if not parent_node_id:
            return
        parent_row = await self._get_accessible_node_row(user_id, parent_node_id)
        if parent_row["workspace_id"] != workspace_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Parent node must belong to the workspace.",
            )

    async def create_exchange_node(
        self,
        user_id: str,
        workspace_id: str,
        payload: ExchangeNodeCreate,
        assistant_response: str,
    ) -> ExchangeNodeOut:
        await self._require_workspace_role(user_id, workspace_id, WRITE_ROLES)

        parent_row: dict[str, Any] | None = None
        if payload.parent_node_id:
            parent_row = await self._get_accessible_node_row(
                user_id,
                payload.parent_node_id,
            )
            if parent_row["workspace_id"] != workspace_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Parent node must belong to the workspace.",
                )

        existing_rows = await self._workspace_node_rows(workspace_id)
        sibling_rows = [
            row
            for row in existing_rows
            if row.get("parent_node_id") == payload.parent_node_id
        ]
        child_count = len(sibling_rows)
        position_x, position_y = _initial_node_position(
            existing_rows=existing_rows,
            parent_row=parent_row,
        )

        rows = await self._request(
            "POST",
            "/rest/v1/exchange_nodes",
            params={"select": EXCHANGE_NODE_FIELDS},
            json={
                "workspace_id": workspace_id,
                "parent_node_id": payload.parent_node_id,
                "user_prompt": payload.user_prompt,
                "assistant_response": assistant_response,
                "model": payload.model,
                "position_x": position_x,
                "position_y": position_y,
                "sort_order": child_count,
            },
            prefer="return=representation",
        )
        await self._touch_workspace(workspace_id)
        return self._build_nodes([_first(rows)])[0]

    async def update_node(
        self,
        user_id: str,
        node_id: str,
        payload: ExchangeNodeUpdate,
    ) -> ExchangeNodeOut:
        current = await self._get_accessible_node_row(user_id, node_id)
        await self._require_workspace_role(
            user_id,
            current["workspace_id"],
            MANAGE_ROLES,
        )
        update_data: dict[str, Any] = {}
        if payload.user_prompt is not None:
            update_data["user_prompt"] = payload.user_prompt
        if payload.assistant_response is not None:
            update_data["assistant_response"] = payload.assistant_response
        if payload.model is not None:
            update_data["model"] = payload.model

        if update_data:
            await self._request(
                "PATCH",
                "/rest/v1/exchange_nodes",
                params={"id": f"eq.{node_id}", "select": EXCHANGE_NODE_FIELDS},
                json=update_data,
                prefer="return=representation",
            )
            await self._touch_workspace(current["workspace_id"])

        return await self.get_node(user_id, node_id)

    async def update_node_position(
        self,
        user_id: str,
        node_id: str,
        payload: ExchangeNodePositionUpdate,
    ) -> ExchangeNodeOut:
        current = await self._get_accessible_node_row(user_id, node_id)
        await self._require_workspace_role(
            user_id,
            current["workspace_id"],
            WRITE_ROLES,
        )
        update_data: dict[str, Any] = {
            "position_x": payload.position_x,
            "position_y": payload.position_y,
        }
        if payload.sort_order is not None:
            update_data["sort_order"] = payload.sort_order

        await self._request(
            "PATCH",
            "/rest/v1/exchange_nodes",
            params={"id": f"eq.{node_id}", "select": EXCHANGE_NODE_FIELDS},
            json=update_data,
            prefer="return=representation",
        )
        await self._touch_workspace(current["workspace_id"])
        return await self.get_node(user_id, node_id)

    async def delete_node(self, user_id: str, node_id: str) -> None:
        current = await self._get_accessible_node_row(user_id, node_id)
        await self._require_workspace_role(
            user_id,
            current["workspace_id"],
            MANAGE_ROLES,
        )
        await self._request(
            "DELETE",
            "/rest/v1/exchange_nodes",
            params={"id": f"eq.{node_id}"},
        )
        await self._touch_workspace(current["workspace_id"])

    async def list_workspace_members(
        self,
        user_id: str,
        workspace_id: str,
    ) -> list[WorkspaceMemberOut]:
        await self._get_workspace(user_id, workspace_id)
        rows = await self._request(
            "GET",
            "/rest/v1/workspace_members",
            params={
                "select": WORKSPACE_MEMBER_FIELDS,
                "workspace_id": f"eq.{workspace_id}",
                "order": "created_at.asc",
            },
        )
        return [WorkspaceMemberOut.model_validate(row) for row in rows]

    async def list_workspace_invitations(
        self,
        user_id: str,
        workspace_id: str,
    ) -> list[WorkspaceInvitationOut]:
        workspace = await self._get_workspace(user_id, workspace_id)
        if workspace.access_role not in MANAGE_ROLES:
            return []
        rows = await self._request(
            "GET",
            "/rest/v1/workspace_invitations",
            params={
                "select": WORKSPACE_INVITATION_FIELDS,
                "workspace_id": f"eq.{workspace_id}",
                "status": "eq.pending",
                "order": "created_at.desc",
            },
        )
        return [
            self._build_invitation(row, workspace_title=workspace.title)
            for row in rows
        ]

    async def create_workspace_invitation(
        self,
        user_id: str,
        user_email: str | None,
        workspace_id: str,
        payload: WorkspaceInviteCreate,
    ) -> WorkspaceInvitationOut:
        workspace = await self._require_workspace_role(
            user_id,
            workspace_id,
            MANAGE_ROLES,
        )
        invitee_email = _normalize_email(payload.email)
        if not invitee_email or "@" not in invitee_email:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invitee email must be valid.",
            )
        if invitee_email == _normalize_email(user_email):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot invite yourself.",
            )

        member_rows = await self._request(
            "GET",
            "/rest/v1/workspace_members",
            params={
                "select": "id",
                "workspace_id": f"eq.{workspace_id}",
                "email": f"eq.{invitee_email}",
                "limit": "1",
            },
        )
        if member_rows:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This person is already a workspace member.",
            )

        email_sent = False
        if os.getenv("ENABLE_INVITATION_EMAILS") == "true":
            email_sent = await self._send_supabase_invitation_email(invitee_email)
        pending_rows = await self._request(
            "GET",
            "/rest/v1/workspace_invitations",
            params={
                "select": WORKSPACE_INVITATION_FIELDS,
                "workspace_id": f"eq.{workspace_id}",
                "invitee_email": f"eq.{invitee_email}",
                "status": "eq.pending",
                "limit": "1",
            },
        )
        if pending_rows:
            rows = await self._request(
                "PATCH",
                "/rest/v1/workspace_invitations",
                params={
                    "id": f"eq.{pending_rows[0]['id']}",
                    "select": WORKSPACE_INVITATION_FIELDS,
                },
                json={"role": payload.role, "email_sent": email_sent},
                prefer="return=representation",
            )
        else:
            rows = await self._request(
                "POST",
                "/rest/v1/workspace_invitations",
                params={"select": WORKSPACE_INVITATION_FIELDS},
                json={
                    "workspace_id": workspace_id,
                    "inviter_user_id": user_id,
                    "invitee_email": invitee_email,
                    "role": payload.role,
                    "email_sent": email_sent,
                },
                prefer="return=representation",
            )
        return self._build_invitation(_first(rows), workspace_title=workspace.title)

    async def list_pending_invitations(
        self,
        user_email: str | None,
    ) -> list[WorkspaceInvitationOut]:
        normalized_email = _normalize_email(user_email)
        if not normalized_email:
            return []
        rows = await self._request(
            "GET",
            "/rest/v1/workspace_invitations",
            params={
                "select": WORKSPACE_INVITATION_FIELDS,
                "invitee_email": f"eq.{normalized_email}",
                "status": "eq.pending",
                "order": "created_at.desc",
            },
        )
        workspace_titles = await self._workspace_titles(
            [row["workspace_id"] for row in rows],
        )
        return [
            self._build_invitation(
                row,
                workspace_title=workspace_titles.get(row["workspace_id"]),
            )
            for row in rows
        ]

    async def accept_invitation(
        self,
        user_id: str,
        user_email: str | None,
        invitation_id: str,
    ) -> WorkspaceOut:
        invitation = await self._get_pending_invitation_for_email(
            invitation_id,
            user_email,
        )
        workspace = await self._get_workspace_for_invitation(invitation["workspace_id"])
        if workspace.user_id != user_id:
            existing_rows = await self._request(
                "GET",
                "/rest/v1/workspace_members",
                params={
                    "select": "id",
                    "workspace_id": f"eq.{invitation['workspace_id']}",
                    "user_id": f"eq.{user_id}",
                    "limit": "1",
                },
            )
            if existing_rows:
                await self._request(
                    "PATCH",
                    "/rest/v1/workspace_members",
                    params={
                        "id": f"eq.{existing_rows[0]['id']}",
                        "select": WORKSPACE_MEMBER_FIELDS,
                    },
                    json={"role": invitation["role"], "email": _normalize_email(user_email)},
                    prefer="return=representation",
                )
            else:
                await self._request(
                    "POST",
                    "/rest/v1/workspace_members",
                    params={"select": WORKSPACE_MEMBER_FIELDS},
                    json={
                        "workspace_id": invitation["workspace_id"],
                        "user_id": user_id,
                        "email": _normalize_email(user_email),
                        "role": invitation["role"],
                    },
                    prefer="return=representation",
                )

        await self._mark_invitation(invitation_id, "accepted")
        return await self._get_workspace(user_id, invitation["workspace_id"])

    async def decline_invitation(
        self,
        user_email: str | None,
        invitation_id: str,
    ) -> None:
        await self._get_pending_invitation_for_email(invitation_id, user_email)
        await self._mark_invitation(invitation_id, "declined")

    async def update_workspace_member(
        self,
        user_id: str,
        workspace_id: str,
        member_id: str,
        payload: WorkspaceMemberUpdate,
    ) -> WorkspaceMemberOut:
        await self._require_workspace_role(user_id, workspace_id, MANAGE_ROLES)
        rows = await self._request(
            "PATCH",
            "/rest/v1/workspace_members",
            params={
                "id": f"eq.{member_id}",
                "workspace_id": f"eq.{workspace_id}",
                "select": WORKSPACE_MEMBER_FIELDS,
            },
            json={"role": payload.role},
            prefer="return=representation",
        )
        if not rows:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Workspace member not found.",
            )
        return WorkspaceMemberOut.model_validate(_first(rows))

    async def remove_workspace_member(
        self,
        user_id: str,
        workspace_id: str,
        member_id: str,
    ) -> None:
        await self._require_workspace_role(user_id, workspace_id, MANAGE_ROLES)
        await self._request(
            "DELETE",
            "/rest/v1/workspace_members",
            params={"id": f"eq.{member_id}", "workspace_id": f"eq.{workspace_id}"},
        )

    async def _workspace_node_rows(self, workspace_id: str) -> list[dict[str, Any]]:
        return await self._request(
            "GET",
            "/rest/v1/exchange_nodes",
            params={
                "select": EXCHANGE_NODE_FIELDS,
                "workspace_id": f"eq.{workspace_id}",
                "order": "sort_order.asc,created_at.asc",
            },
        )

    async def _get_workspace(self, user_id: str, workspace_id: str) -> WorkspaceOut:
        rows = await self._request(
            "GET",
            "/rest/v1/workspaces",
            params={
                "select": WORKSPACE_FIELDS,
                "id": f"eq.{workspace_id}",
                "limit": "1",
            },
        )
        if not rows:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Workspace not found.",
            )
        role = await self._workspace_role(user_id, rows[0])
        if role is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Workspace not found.",
            )
        workspace = WorkspaceOut.model_validate({**rows[0], "access_role": role})
        node_counts = await self._node_counts_by_workspace([workspace_id])
        return workspace.model_copy(
            update={"node_count": node_counts.get(workspace_id, 0)}
        )

    async def _get_accessible_node_row(
        self,
        user_id: str,
        node_id: str,
    ) -> dict[str, Any]:
        rows = await self._request(
            "GET",
            "/rest/v1/exchange_nodes",
            params={
                "select": EXCHANGE_NODE_FIELDS,
                "id": f"eq.{node_id}",
                "limit": "1",
            },
        )
        if not rows:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Node not found.",
        )
        row = rows[0]
        await self._get_workspace(user_id, row["workspace_id"])
        return row

    async def _require_workspace_role(
        self,
        user_id: str,
        workspace_id: str,
        allowed_roles: set[str],
    ) -> WorkspaceOut:
        workspace = await self._get_workspace(user_id, workspace_id)
        if workspace.access_role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission for this workspace action.",
            )
        return workspace

    async def _workspace_role(
        self,
        user_id: str,
        workspace_row: dict[str, Any],
    ) -> str | None:
        if workspace_row["user_id"] == user_id:
            return "owner"
        rows = await self._request(
            "GET",
            "/rest/v1/workspace_members",
            params={
                "select": "role",
                "workspace_id": f"eq.{workspace_row['id']}",
                "user_id": f"eq.{user_id}",
                "limit": "1",
            },
        )
        if not rows:
            return None
        return rows[0]["role"]

    async def _get_workspace_for_invitation(self, workspace_id: str) -> WorkspaceOut:
        rows = await self._request(
            "GET",
            "/rest/v1/workspaces",
            params={
                "select": WORKSPACE_FIELDS,
                "id": f"eq.{workspace_id}",
                "limit": "1",
            },
        )
        if not rows:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Workspace not found.",
            )
        return WorkspaceOut.model_validate({**rows[0], "access_role": "owner"})

    async def _workspace_titles(self, workspace_ids: list[str]) -> dict[str, str]:
        if not workspace_ids:
            return {}
        rows = await self._request(
            "GET",
            "/rest/v1/workspaces",
            params={
                "select": "id,title",
                "id": _in_filter(sorted(set(workspace_ids))),
            },
        )
        return {row["id"]: row["title"] for row in rows}

    async def _get_pending_invitation_for_email(
        self,
        invitation_id: str,
        user_email: str | None,
    ) -> dict[str, Any]:
        normalized_email = _normalize_email(user_email)
        if not normalized_email:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This account has no email address for invitations.",
            )
        rows = await self._request(
            "GET",
            "/rest/v1/workspace_invitations",
            params={
                "select": WORKSPACE_INVITATION_FIELDS,
                "id": f"eq.{invitation_id}",
                "invitee_email": f"eq.{normalized_email}",
                "status": "eq.pending",
                "limit": "1",
            },
        )
        if not rows:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Invitation not found.",
            )
        return rows[0]

    async def _mark_invitation(self, invitation_id: str, status_value: str) -> None:
        await self._request(
            "PATCH",
            "/rest/v1/workspace_invitations",
            params={"id": f"eq.{invitation_id}"},
            json={
                "status": status_value,
                "responded_at": datetime.now(UTC).isoformat(),
            },
        )

    async def _send_supabase_invitation_email(self, email: str) -> bool:
        project_url, service_key = self._ensure_config()
        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
        }
        payload: dict[str, str] = {"email": email}
        redirect_to = os.getenv("INVITATION_REDIRECT_URL")
        if redirect_to:
            payload["redirect_to"] = redirect_to

        try:
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.post(
                    f"{project_url}/auth/v1/invite",
                    json=payload,
                    headers=headers,
                )
        except httpx.HTTPError:
            return False
        return response.status_code < 400

    def _build_invitation(
        self,
        row: dict[str, Any],
        *,
        workspace_title: str | None,
    ) -> WorkspaceInvitationOut:
        return WorkspaceInvitationOut.model_validate(
            {**row, "workspace_title": workspace_title},
        )

    def _build_nodes(self, node_rows: list[dict[str, Any]]) -> list[ExchangeNodeOut]:
        child_counts = Counter(
            row["parent_node_id"] for row in node_rows if row.get("parent_node_id")
        )
        nodes = []
        for row in node_rows:
            data = dict(row)
            data["child_count"] = child_counts.get(row["id"], 0)
            nodes.append(ExchangeNodeOut.model_validate(data))
        return nodes

    async def _child_count(self, parent_node_id: str | None) -> int:
        if not parent_node_id:
            return 0
        rows = await self._request(
            "GET",
            "/rest/v1/exchange_nodes",
            params={
                "select": "id",
                "parent_node_id": f"eq.{parent_node_id}",
            },
        )
        return len(rows)

    async def _root_count(self, workspace_id: str) -> int:
        rows = await self._request(
            "GET",
            "/rest/v1/exchange_nodes",
            params={
                "select": "id",
                "workspace_id": f"eq.{workspace_id}",
                "parent_node_id": "is.null",
            },
        )
        return len(rows)

    async def _node_counts_by_workspace(
        self,
        workspace_ids: list[str],
    ) -> Counter[str]:
        if not workspace_ids:
            return Counter()
        rows = await self._request(
            "GET",
            "/rest/v1/exchange_nodes",
            params={
                "select": "id,workspace_id",
                "workspace_id": _in_filter(workspace_ids),
            },
        )
        return Counter(row["workspace_id"] for row in rows)

    async def _touch_workspace(self, workspace_id: str) -> None:
        await self._request(
            "PATCH",
            "/rest/v1/workspaces",
            params={"id": f"eq.{workspace_id}"},
            json={"updated_at": datetime.now(UTC).isoformat()},
        )


def _first(rows: Any) -> dict[str, Any]:
    if not isinstance(rows, list) or not rows:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Supabase returned no rows.",
        )
    return rows[0]


def _initial_node_position(
    existing_rows: list[dict[str, Any]],
    parent_row: dict[str, Any] | None,
) -> tuple[float, float]:
    if not parent_row:
        return _initial_root_position(existing_rows)

    parent_id = parent_row["id"] if parent_row else None
    anchor_x = float(parent_row["position_x"])
    anchor_y = float(parent_row["position_y"])
    siblings = [
        row for row in existing_rows if row.get("parent_node_id") == parent_id
    ]
    other_rows = [row for row in existing_rows if row.get("id") != parent_id]

    candidates = _branch_position_candidates(anchor_x, anchor_y)
    open_candidates = [
        candidate
        for candidate in candidates
        if _minimum_node_distance(candidate[0], candidate[1], existing_rows)
        >= NODE_COLLISION_RADIUS
    ]

    return max(
        open_candidates or candidates,
        key=lambda candidate: _branch_position_score(
            candidate[0],
            candidate[1],
            siblings=siblings,
            other_rows=other_rows,
        ),
    )


def _initial_root_position(existing_rows: list[dict[str, Any]]) -> tuple[float, float]:
    if not existing_rows:
        return ROOT_POSITION_X, ROOT_POSITION_Y

    anchor_x = ROOT_POSITION_X
    anchor_y = ROOT_POSITION_Y
    candidates = _branch_position_candidates(anchor_x, anchor_y)
    return max(
        candidates,
        key=lambda candidate: _minimum_node_distance(
            candidate[0],
            candidate[1],
            existing_rows,
        ),
    )


def _branch_position_candidates(anchor_x: float, anchor_y: float) -> list[tuple[float, float]]:
    angles = [
        0,
        pi / 2,
        -pi / 2,
        pi,
        pi / 4,
        -pi / 4,
        3 * pi / 4,
        -3 * pi / 4,
    ]
    radii = [BRANCH_POSITION_RADIUS, BRANCH_POSITION_RADIUS * 1.34]
    return [
        (
            round(anchor_x + cos(angle) * radius, 3),
            round(anchor_y + sin(angle) * radius, 3),
        )
        for radius in radii
        for angle in angles
    ]


def _branch_position_score(
    x: float,
    y: float,
    *,
    siblings: list[dict[str, Any]],
    other_rows: list[dict[str, Any]],
) -> float:
    sibling_distance = _minimum_node_distance(x, y, siblings)
    nearby_distance = _minimum_node_distance(x, y, other_rows)
    if sibling_distance == float("inf"):
        sibling_distance = 0
    if nearby_distance == float("inf"):
        nearby_distance = 0
    return sibling_distance * 2 + nearby_distance


def _minimum_node_distance(
    x: float,
    y: float,
    existing_rows: list[dict[str, Any]],
) -> float:
    if not existing_rows:
        return float("inf")
    return min(
        (
            (x - float(row["position_x"])) ** 2
            + (y - float(row["position_y"])) ** 2
        )
        ** 0.5
        for row in existing_rows
    )


def _in_filter(values: Iterable[str]) -> str:
    return "in.(" + ",".join(values) + ")"


def _normalize_email(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    normalized = value.strip().lower()
    return normalized or None


def _supabase_error(response: httpx.Response) -> str:
    try:
        payload = response.json()
    except ValueError:
        return "Supabase request failed."
    if isinstance(payload, dict):
        return str(payload.get("message") or payload.get("error") or payload)
    return "Supabase request failed."
