# Noodo app

Noodo opens in **Agent**, where you can chat, attach CSV query results, and work with tables and charts. **Resources** shows the current chat’s inputs and outputs. **Workspace** is a library of resources you save in this browser.

## Development

```bash
npm ci
npm run dev
```

Open `http://localhost:5173` or `http://127.0.0.1:5173`. Follow the [service setup](../noodo-service/README.md) to configure and run the backend. Vite proxies `/v1` to `http://127.0.0.1:3001`. In production, serve both under the same HTTPS origin and disable buffering for the chat stream.

## Chat and navigation

- New chat opens a separate draft. Each conversation keeps its own messages and unsent input for the life of the page. Switching conversations or navigating to Workspace leaves active replies running.
- Stop keeps any text already received and offers Retry response to send the same prompt again. Send failures appear in the conversation and as a toast. Follow-up requests include up to six completed turns, subject to the context size limit.
- You can draft a follow-up during an active reply and send it once the reply ends or you stop it. In Agent, typing with no control focused or with focus on the message area moves focus and input to the composer.
- Recent chats, replies, and drafts reset on reload. Panel widths, panel visibility, and theme preferences are saved in the browser.
- Both side panels support resizing on desktop by dragging their edge or using the arrow keys while the handle is focused. On compact screens they appear as overlays. Cmd/Ctrl+K focuses the composer in Agent.

- **Add files and more** opens the context menu. Type `@` at the start of a message or after whitespace, then type to filter options. Arrow keys move the selection, Enter inserts it, and Escape closes the menu.
- Add files from the composer menu or drop them anywhere in the Agent chat area. Ordinary UTF-8 text goes into the draft as before. CSVs appear as removable references. Open a reference to inspect the CSV and correct inferred column types before sending.
- Ask the Agent to create a typed empty table or derive a table from a CSV. Specify the grouping and whether counts use rows or distinct values when that matters. Use an output card to preview, reference, or save a result. Type `@` to search resources in the current chat.
- Open a resource in the right panel to see its source and calculation rules. Expand a table to page through its rows, export CSV, and edit or add rows to a manual table. Use Undo in a resource preview to restore the last local version. Review and approve destructive Agent operations in the chat.
- A saved chart includes its source data and calculation chain. In Workspace, **Open** inspects the saved snapshot and **Use in Agent** attaches it to the New chat draft while preserving existing text and attachments. To reuse the calculation, attach a replacement CSV and ask the Agent to rerun it, or choose **Run with CSV** in the result preview. Map renamed fields there and correct incompatible types in the CSV preview. Save the result again to replace the saved snapshot.

## Data and calculation limits

- Noodo reads UTF-8 CSVs up to 5 MB, 100,000 rows, 100 columns, and 500,000 cells. Headers must be non-empty and unique. Date inference recognizes ISO dates and timestamps, including SQL-style timestamps with a space separator. Dates are grouped in UTC and weeks start on Monday. Identifier fields and values with leading zeroes are inferred as text.
- Tables support column selection, filters combined with AND, sorting, basic arithmetic, grouping, and common aggregations. Count rows includes every matching row. Count and count distinct ignore empty values. Arithmetic propagates empty values and division by zero gives an empty value. Bar and line charts support up to 500 points. Metric cards show a single total.
- CSVs and calculations are evaluated in the browser. The model receives the task, conversation context, and a bounded catalog of resource names, schemas, statistics, and sample values. A request can explicitly reference up to 12 resources. Workspace saves are limited by browser storage quota.

## Validation

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
