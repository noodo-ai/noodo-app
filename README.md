# Noodo app

Noodo opens directly in **Agent**, a general-purpose chat with streamed Markdown replies. **Workspace** is a separate empty view. The right panel in Agent shows an empty Resources view.

## Development

```bash
npm ci
npm run dev
```

Open `http://localhost:5173` or `http://127.0.0.1:5173`. Follow the [service setup](../noodo-service/README.md) to configure and run the backend. Vite proxies `/v1` to `http://127.0.0.1:3001`. In production, serve both under the same HTTPS origin and disable buffering for the chat stream.

## Chat and navigation

- New chat opens a separate draft. Each conversation keeps its own messages and unsent input for the life of the page. Switching conversations or navigating to Workspace leaves active replies running.
- Stop keeps any text already received and offers Retry response to send the same prompt again. Send failures appear in the conversation and as a toast. Follow-up requests include up to six completed turns, subject to the context size limit.
- Recent chats, replies, and drafts reset on reload. Panel widths, panel visibility, and theme preferences are saved in the browser.
- Both side panels support resizing on desktop by dragging their edge or using the arrow keys while the handle is focused. On compact screens they appear as overlays. Cmd/Ctrl+K focuses the composer in Agent.

- **Add files and more** opens the context menu. Type `@` at the start of a message or after whitespace, then type to filter options. Arrow keys move the selection, Enter inserts it, and Escape closes the menu.
- Add files reads selected UTF-8 text files into the draft. The text stays in the browser until the message is sent.

## Validation

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
