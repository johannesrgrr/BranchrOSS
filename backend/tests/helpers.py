from branchr.models import DEFAULT_MODEL_ID, ExchangeNodeOut


def node(
    *,
    node_id: str,
    parent_node_id: str | None,
    user_prompt: str,
    assistant_response: str,
    workspace_id: str = "workspace-1",
    model: str = DEFAULT_MODEL_ID,
    position_x: float = 0,
    position_y: float = 0,
    sort_order: int = 0,
) -> ExchangeNodeOut:
    return ExchangeNodeOut(
        id=node_id,
        workspace_id=workspace_id,
        parent_node_id=parent_node_id,
        user_prompt=user_prompt,
        assistant_response=assistant_response,
        model=model,
        position_x=position_x,
        position_y=position_y,
        sort_order=sort_order,
        created_at="2026-05-15T00:00:00Z",
        child_count=0,
    )
