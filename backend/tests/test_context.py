from backend.tests.helpers import node
from branchr.context import ExchangeNodeRecord, build_exchange_context


def test_root_context_includes_only_new_prompt() -> None:
    result = build_exchange_context(
        ancestor_path=[],
        next_user_prompt="Give me an introduction to neuroscience.",
    )

    assert result == [
        {
            "role": "system",
            "content": (
                "You are Branchr, a clean-context AI assistant. Continue only "
                "from the provided ancestor exchange path. Do not infer or use "
                "sibling branch context."
            ),
        },
        {"role": "user", "content": "Give me an introduction to neuroscience."},
    ]


def test_child_context_includes_ancestor_path_in_order() -> None:
    root = node(
        node_id="root",
        parent_node_id=None,
        user_prompt="Explain neuroscience.",
        assistant_response="Neuroscience studies the nervous system.",
    )
    child = node(
        node_id="child",
        parent_node_id="root",
        user_prompt="Focus on neurons.",
        assistant_response="Neurons communicate with electrical and chemical signals.",
    )

    result = build_exchange_context(
        ancestor_path=[
            ExchangeNodeRecord.from_node(root),
            ExchangeNodeRecord.from_node(child),
        ],
        next_user_prompt="Now explain synapses.",
    )

    assert result[1:] == [
        {"role": "user", "content": "Explain neuroscience."},
        {"role": "assistant", "content": "Neuroscience studies the nervous system."},
        {"role": "user", "content": "Focus on neurons."},
        {
            "role": "assistant",
            "content": "Neurons communicate with electrical and chemical signals.",
        },
        {"role": "user", "content": "Now explain synapses."},
    ]


def test_sibling_content_is_excluded_when_not_in_ancestor_path() -> None:
    sibling = node(
        node_id="sibling",
        parent_node_id="root",
        user_prompt="Talk about physical brain structure.",
        assistant_response="Sibling-only context should not appear.",
    )

    result = build_exchange_context(
        ancestor_path=[
            ExchangeNodeRecord.from_node(
                node(
                    node_id="root",
                    parent_node_id=None,
                    user_prompt="Explain neuroscience.",
                    assistant_response="Root answer.",
                )
            )
        ],
        next_user_prompt="Continue from the clean path.",
    )

    rendered = "\n".join(message["content"] for message in result)
    assert sibling.user_prompt not in rendered
    assert sibling.assistant_response not in rendered
