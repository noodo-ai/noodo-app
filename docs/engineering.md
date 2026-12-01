# Engineering conventions

This document is the source of truth for repository engineering rules. [AGENTS.md](../AGENTS.md) routes agents here. The optional `noodo-review` skill supplies the review workflow and `noodo-ui-standards` supplies visual and interaction guidance. [README.md](../README.md) describes current behavior and setup.

## Responsibility boundaries

- `src/app/` owns page composition and top-level coordination.
- `src/features/<feature>/` owns components, hooks, types, and pure behavior. Extract modules around a clear responsibility.
- `src/shared/` contains established cross-feature reuse. Use explicit public types, canonical feature types, and minimal source state.
- Keep requests, cleanup, and interaction logic in focused hooks. Preserve stylesheet import order and compose motion with the shared 200ms theme transition. Respect reduced motion.

## Workspace layout

Use a shared header with a brand action for New chat and left and right panel toggles. Beneath the header, use separate rounded navigation, content, and right-panel surfaces with a 6px gap. The always-visible 52px rail contains Agent and Workspace. Agent's resizable sidebar column contains New chat and recent conversations. Keep the sidebar width and visibility preferences when switching views.

New desktop sessions expand the content column. At widths up to 900px it overlays the content area and closes when an item is selected. Collapse hides only the content column. Retain content during the close animation and apply `aria-hidden` and `inert` immediately. Keep fixed content widths during reveals and preserve the 300ms layout transition. Update live drag width on animation frames and commit preferences on gesture completion. Anchor the resize handle to the moving grid boundary. Support keyboard resizing and double-click to reopen at minimum width. Avoid horizontal overflow. Agent shows the right-panel toggle and keeps its desktop panel preference when switching to Workspace. On compact screens, opening one overlay closes the other. Closed panels are inert.

## Chat and interaction

Conversation selection and execution have separate lifecycles. Keep drafts, turns, and execution state scoped to their conversation. New chat is a separate page-lifetime draft until sent. Selection and navigation never submit or cancel a request. Abort streams on explicit cancellation or app unmount.

Decode POST SSE across split UTF-8 and event boundaries. Require an explicit terminal completion event before treating streamed text as complete. Preserve partial output on failure or cancellation. Allow retry of the last manually stopped turn without clearing the next draft. Show send failures in the conversation and as a toast. Bound follow-up context at complete turn boundaries. For contract changes inspect the [service API documentation](../../noodo-service/README.md), producer, and tests.

Keep loading, empty, error, disabled, and in-progress states explicit and accessible. Use native controls, meaningful labels, keyboard access, and focus handling. Use English interface copy by default. Keep secrets out of public `VITE_*` configuration.

## Data resources

- `src/features/resources` owns CSV parsing, calculation, operation application, previews, and saved snapshots. Chat owns drafts, explicit references, turns, and a board per conversation. Conversation navigation and resource previews do not trigger a request.
- Resource IDs are stable within a board and across saved copies. A saved snapshot contains the root and its complete upstream dependency chain. Work on an immutable copy when bringing a saved resource into a new conversation.
- Opt in to the service’s versioned resource context. Supply IDs and bounded schema, statistics, and samples. The resource event is advisory until terminal stream completion. Apply a batch atomically only against the board version used to build the request. Verify affected dependencies before updating the board or issuing a result card.
- Retain raw imported values. Reuse the deterministic evaluator for cards, previews, export, edits, and replay. Execute only the named operations in the [service contract](../../noodo-service/README.md). Stage bulk overwrites and removed columns for explicit approval.

## Validation

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` for source changes. For layout and interaction changes, verify desktop, tablet, and mobile widths, including overflow and focus behavior. For documentation-only changes, check links and consistency.
