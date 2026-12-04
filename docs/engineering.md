# Engineering conventions

This document is the source of truth for repository engineering rules. [AGENTS.md](../AGENTS.md) routes agents here. The optional `noodo-review` skill supplies the review workflow and `noodo-ui-standards` supplies visual and interaction guidance. [README.md](../README.md) describes current behavior and setup.

## Responsibility boundaries

- `src/app/` owns page composition and top-level coordination.
- `src/features/<feature>/` owns components, hooks, types, and pure behavior. Extract modules around a clear responsibility.
- `src/shared/` contains established cross-feature reuse. Use explicit public types, canonical feature types, and minimal source state.
- Keep requests, cleanup, and interaction logic in focused hooks. Preserve stylesheet import order and compose motion with the shared 200ms theme transition. Respect reduced motion.

## Workspace layout

Use a shared header with a brand action for New chat and left and right panel toggles. Beneath the header, use separate rounded navigation, content, and right-panel surfaces with a 6px gap. The always-visible 52px rail contains Agent and Resources. Agent's resizable sidebar column contains New chat and recent conversations. Clicking the Agent rail button while Agent is active toggles that column. Keep the sidebar width and visibility preferences when switching views.

New desktop sessions expand the content column. At widths up to 900px it overlays the content area and closes when an item is selected. Collapse hides only the content column. Retain content during the close animation and apply `aria-hidden` and `inert` immediately. Keep fixed content widths during reveals and preserve the 300ms layout transition. Update live drag width on animation frames and commit preferences on gesture completion. Anchor the resize handle to the moving grid boundary. Support keyboard resizing and double-click to reopen at minimum width. Avoid horizontal overflow. Agent shows the right-panel toggle. When the right panel is open, switching to Resources expands the right surface to the full workspace width and shrinks the chat track to zero. Returning to Agent reverses that transition and restores the right panel. With the right panel closed, switch directly between pages. On compact screens, opening one overlay closes the other. Closed panels are inert.

## Accounts

The account feature owns session requests and dialogs. The app gates chat submission and retry on the current account. Keep drafts intact when opening sign-in, and keep authentication separate from submission. The service verifies the same-origin session cookie before accepting a chat. Recover from a rejected session by offering sign-in and an explicit retry.

The account data hook owns loading and autosaving sent chat state and the saved resource library. Use the account data API with a session-bound owner and revision. Replay an unconfirmed write before submitting newer edits so a lost response can be recovered against the original revision. Keep version conflicts explicit and preserve the current tab’s unsaved account changes until the user chooses to discard them. Keep unsent text, references, and pending attachments in browser storage, scoped to the account and to New chat or the conversation. Read drafts from older account snapshots as a fallback. Omit draft fields from account writes. Persist sent attachments and board versions with their conversation so saved messages and resource proposals can be reopened. Carry explicitly requested guest snapshots into the account on sign-in. Keep device preferences in browser storage.

## Chat and interaction

Conversation selection and execution have separate lifecycles. Keep drafts, turns, and execution state scoped to their conversation. New chat is a separate draft until sent. Selection and navigation never submit or cancel a request. Abort streams on explicit cancellation or app unmount.

Decode POST SSE across split UTF-8 and event boundaries. Require an explicit terminal completion event before treating streamed text as complete. Preserve partial output on failure or cancellation. Allow retry of the last manually stopped turn without clearing the next draft. Show send failures in the conversation and as a toast. Bound follow-up context at complete turn boundaries. For contract changes inspect the [service API documentation](../../noodo-service/README.md), producer, and tests.

Keep loading, empty, error, disabled, and in-progress states explicit and accessible. Use native controls, meaningful labels, keyboard access, and focus handling. Use English interface copy by default. Keep secrets out of public `VITE_*` configuration.

## Data resources

- `src/features/resources` owns CSV parsing, calculation, operation application, previews, and saved snapshots. Chat owns drafts, explicit references, turns, and a board per conversation. The Resources destination and the New chat right panel share the account’s saved resource library. An existing conversation’s right panel lists its own inputs and outputs. Draft attachment previews can open from the composer. Conversation navigation and resource previews do not trigger a request.
- Resource IDs are stable within a board and across saved copies. A saved snapshot contains the root and its complete upstream dependency chain. Work on an immutable copy when bringing a saved resource into a new conversation.
- Store the ID and title of the chat where the resource was saved. A `null` source represents New chat and an absent source represents a legacy snapshot. Keep one Resources-page filter selection shared by the left sidebar and removable chips. Match any selected value within a filter group and combine active groups with name search. Scope selections to the account data session.
- Opt in to the service’s versioned resource context. Supply IDs and bounded schema, statistics, and samples. The resource event is advisory until terminal stream completion. Apply a batch atomically only against the board version used to build the request. Verify affected dependencies before updating the board or issuing a result card.
- Retain raw imported values. Reuse the deterministic evaluator for cards, previews, export, edits, and replay. Execute only the named operations in the [service contract](../../noodo-service/README.md). Stage bulk overwrites and removed columns for explicit approval.

## Validation

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` for source changes. For layout and interaction changes, verify desktop, tablet, and mobile widths, including overflow and focus behavior. For documentation-only changes, check links and consistency.
