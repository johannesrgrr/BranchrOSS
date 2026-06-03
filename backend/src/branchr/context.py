from dataclasses import dataclass
from typing import Literal, Protocol, TypedDict


class ExchangeNodeLike(Protocol):
    id: str
    workspace_id: str
    parent_node_id: str | None
    user_prompt: str
    assistant_response: str
    model: str
    position_x: float
    position_y: float
    sort_order: int
    created_at: object


class ModelMessage(TypedDict):
    role: Literal["system", "user", "assistant"]
    content: str


@dataclass(frozen=True)
class ExchangeNodeRecord:
    id: str
    workspace_id: str
    parent_node_id: str | None
    user_prompt: str
    assistant_response: str
    model: str
    position_x: float
    position_y: float
    sort_order: int
    created_at: object

    @classmethod
    def from_node(cls, node: ExchangeNodeLike) -> "ExchangeNodeRecord":
        return cls(
            id=node.id,
            workspace_id=node.workspace_id,
            parent_node_id=node.parent_node_id,
            user_prompt=node.user_prompt,
            assistant_response=node.assistant_response,
            model=node.model,
            position_x=node.position_x,
            position_y=node.position_y,
            sort_order=node.sort_order,
            created_at=node.created_at,
        )


def build_exchange_context(
    ancestor_path: list[ExchangeNodeRecord],
    next_user_prompt: str,
) -> list[ModelMessage]:
    messages: list[ModelMessage] = [
        {
            "role": "system",
            "content": (
                "You are Branchr, a clean-context AI assistant. Continue only "
                "from the provided ancestor exchange path. Do not infer or use "
                "sibling branch context."
            ),
        }
    ]

    for node in ancestor_path:
        messages.append({"role": "user", "content": node.user_prompt})
        messages.append({"role": "assistant", "content": node.assistant_response})

    messages.append({"role": "user", "content": next_user_prompt})
    return messages
