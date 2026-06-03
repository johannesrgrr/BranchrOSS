# Branchr Product Feature Ideas

This note captures product positioning and feature ideas for Branchr. It is not an implementation plan.

## Core Positioning

Branchr's strongest argument is not simply "mindmap instead of chat." The stronger product promise is:

> Branchr gives users control over AI context.

The mindmap canvas, left-side tree, and collaboration features are the visible interface. The underlying value is that users can branch from the same starting idea, pursue different directions, and keep each path's AI context clean.

Suggested positioning:

> Branchr is an AI workspace for branching thought: explore multiple directions from one idea while keeping every path's context clean.

German version:

> Branchr ist ein KI-Workspace fuer verzweigtes Denken: Du verfolgst mehrere Ideen aus derselben Basis, ohne deinen Kontext zu vermischen.

## Current USP Candidates

- Overview through a mindmap-style canvas and hierarchical left tree.
- Non-linear AI thinking: users can explore multiple ideas from the same base prompt without repeatedly restating the topic.
- Clean context paths: sibling branches do not contaminate each other's AI context.
- Collaboration around structured thought paths instead of one shared linear chat.

## Product Judgment

These USPs are strong enough for an MVP if the product makes the context-control promise visible and trustworthy.

The main risk is positioning Branchr as "AI chat with a mindmap UI." That sounds like a UI variation. The better positioning is "AI context control for branching work." That sounds like a workflow advantage.

Collaboration is valuable, but it is strongest as a multiplier of the context model, not as the first standalone selling point. Many tools already have collaboration. Fewer tools let teams work on different AI context paths without mixing them accidentally.

## Feature Ideas

### Context Preview / Context Inspector

Before generation, show exactly which nodes will be sent to the model. This makes the no-sibling-contamination promise visible.

MVP shape:

- Show the active ancestor path from root to selected parent.
- Mark excluded sibling nodes explicitly.
- Use this as a trust-building panel, not a complex debugger.

### Branch Compare

Let users compare two paths side by side.

Useful questions it answers:

- How did the answer change between these two directions?
- Which path is more useful?
- What assumptions did each branch introduce?

### Branch Summary

Create a concise summary of one selected path.

Important constraint:

- The summary should use only that path's nodes, not siblings.

### Merge Into New Branch

Allow users to intentionally combine insights from two or more selected paths into a new branch.

This should be explicit because merging breaks the clean-path isolation by design. The product should make that user choice obvious.

### Comments And Annotations

For collaboration, comments may be more useful than immediate live multiplayer.

Potential MVP shape:

- Comment on a node.
- Resolve comments.
- Mention collaborators later if notification infrastructure exists.

### Node Provenance

Show the exact path behind an answer, for example:

Root -> Market research -> Pricing angle -> Enterprise objection handling

This improves trust and makes context behavior understandable.

### Node Marking / Highlights

Allow users to manually mark important nodes.

This helps users keep orientation in larger maps and preserve judgment about which ideas, answers, or decisions matter most.

Possible shapes:

- Star or pin important nodes.
- Add simple color labels such as important, decision, risk, question, or follow-up.
- Show marked nodes in the left tree with a clear visual indicator.
- Filter or focus the canvas to marked nodes later.

### Focus Mode

Dim unrelated branches and emphasize the active path.

This helps larger maps stay readable without removing structure.

### Prompt Fork Templates

Quick branch actions that create a child prompt from the active node.

Examples:

- Explore counterargument
- Make practical plan
- Deepen this idea
- Find risks
- Turn into user story
- Generate next experiments

### Bring Your Own Key

Allow users to connect their own model provider API key.

This can become a strong trust and cost-control feature for advanced users, especially if Branchr is positioned as a serious workspace rather than a disposable chat UI.

Important constraints:

- Keep the MVP default simple with one hosted model path.
- Treat user-provided keys as sensitive secrets and never expose them back to the frontend after storage.
- Make provider support explicit instead of pretending every model/provider behaves the same.
- Keep context isolation rules identical regardless of whether the generation uses Branchr's default provider or a user-owned key.

## MVP Priority Recommendation

The MVP should prove one central loop:

1. A user creates a root idea.
2. The user branches into at least two sibling directions.
3. The UI clearly shows the active context path.
4. The user can verify that sibling content is not included.
5. The user can continue from any node without losing orientation.

Recommended near-term priority:

1. Context Preview / Context Inspector
2. Node Provenance
3. Node Marking / Highlights
4. Focus Mode
5. Branch Compare
6. Comments / Annotations
7. Branch Summary
8. Merge Into New Branch
9. Prompt Fork Templates
10. Bring Your Own Key

## Strategic Question

The next product direction depends on the primary initial audience:

- Solo power users: prioritize Context Inspector, Branch Compare, Branch Summary, and Focus Mode.
- Teams: prioritize Comments, permissions, presence, node ownership, and review workflows.

For the first MVP, solo power users are likely the faster path to proving the core context-control value. Collaboration can then amplify a workflow that already works.
