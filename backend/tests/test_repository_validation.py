import pytest
from fastapi import HTTPException

from branchr.data import SupabaseRepository, _initial_node_position
from branchr.models import DEFAULT_MODEL_ID


@pytest.mark.asyncio
async def test_get_node_verifies_workspace_ownership(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    repo = SupabaseRepository(project_url=None, service_key=None)
    calls: list[tuple[str, str]] = []

    async def fake_request(*args, **kwargs):
        return [
            {
                "id": "node-1",
                "workspace_id": "workspace-1",
                "parent_node_id": None,
                "user_prompt": "Prompt",
                "assistant_response": "Answer",
                "model": DEFAULT_MODEL_ID,
                "position_x": 0,
                "position_y": 0,
                "sort_order": 0,
                "created_at": "2026-05-15T00:00:00Z",
            }
        ]

    async def fake_get_workspace(user_id: str, workspace_id: str):
        calls.append((user_id, workspace_id))
        raise HTTPException(status_code=404, detail="Workspace not found.")

    monkeypatch.setattr(repo, "_request", fake_request)
    monkeypatch.setattr(repo, "_get_workspace", fake_get_workspace)

    with pytest.raises(HTTPException) as exc_info:
        await repo.get_node("user-1", "node-1")

    assert exc_info.value.status_code == 404
    assert calls == [("user-1", "workspace-1")]


@pytest.mark.asyncio
async def test_node_position_update_preserves_content(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    repo = SupabaseRepository(project_url=None, service_key=None)
    patches: list[dict] = []

    async def fake_get_accessible_node_row(user_id: str, node_id: str):
        return {
            "id": node_id,
            "workspace_id": "workspace-1",
            "parent_node_id": None,
            "user_prompt": "Original prompt",
            "assistant_response": "Original answer",
            "model": DEFAULT_MODEL_ID,
            "position_x": 0,
            "position_y": 0,
            "sort_order": 0,
            "created_at": "2026-05-15T00:00:00Z",
        }

    async def fake_request(method, path, *, json=None, **kwargs):
        if method == "PATCH" and path == "/rest/v1/exchange_nodes":
            patches.append(json)
        return []

    async def fake_get_node(user_id: str, node_id: str):
        from backend.tests.helpers import node

        return node(
            node_id=node_id,
            parent_node_id=None,
            user_prompt="Original prompt",
            assistant_response="Original answer",
            position_x=120,
            position_y=240,
        )

    async def fake_touch_workspace(workspace_id: str) -> None:
        return None

    async def fake_require_workspace_role(user_id, workspace_id, allowed_roles):
        return None

    monkeypatch.setattr(repo, "_get_accessible_node_row", fake_get_accessible_node_row)
    monkeypatch.setattr(repo, "_require_workspace_role", fake_require_workspace_role)
    monkeypatch.setattr(repo, "_request", fake_request)
    monkeypatch.setattr(repo, "get_node", fake_get_node)
    monkeypatch.setattr(repo, "_touch_workspace", fake_touch_workspace)

    from branchr.models import ExchangeNodePositionUpdate

    await repo.update_node_position(
        "user-1",
        "node-1",
        ExchangeNodePositionUpdate(position_x=120, position_y=240),
    )

    assert patches == [{"position_x": 120.0, "position_y": 240.0}]


def test_initial_node_position_uses_open_space_around_parent() -> None:
    parent = node_row(
        node_id="parent",
        parent_node_id=None,
        position_x=100,
        position_y=500,
    )
    right_child = node_row(
        node_id="child-1",
        parent_node_id="parent",
        position_x=610,
        position_y=500,
    )
    left_child = node_row(
        node_id="child-2",
        parent_node_id="parent",
        position_x=-583.4,
        position_y=500,
    )

    assert _initial_node_position([parent], parent) == (610.0, 500.0)
    assert _initial_node_position([parent, right_child], parent) == (-583.4, 500.0)
    assert _initial_node_position(
        [parent, right_child, left_child],
        parent,
    ) == (100.0, 1183.4)


def node_row(
    *,
    node_id: str,
    parent_node_id: str | None,
    position_x: float,
    position_y: float,
) -> dict:
    return {
        "id": node_id,
        "workspace_id": "workspace-1",
        "parent_node_id": parent_node_id,
        "user_prompt": "Prompt",
        "assistant_response": "Answer",
        "model": DEFAULT_MODEL_ID,
        "position_x": position_x,
        "position_y": position_y,
        "sort_order": 0,
        "created_at": "2026-05-15T00:00:00Z",
    }
