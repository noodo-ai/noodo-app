# Noodo app

Noodo opens in **Agent**, where you can chat, attach CSV query results, and work with tables and charts. The **Resources** destination and the right panel in **New chat** show resources saved to your account. In an existing chat, the right panel shows that conversation’s **Inputs** and **Outputs**. Selecting **Resources** expands the right surface across the workspace. Returning to **Agent** restores the chat layout.

## Development

```bash
npm ci
npm run dev
```

Open `http://localhost:5173` or `http://127.0.0.1:5173`. Follow the [service setup](../noodo-service/README.md) to configure and run the backend. Vite proxies `/v1` to `http://127.0.0.1:3001`. In production, serve both under the same HTTPS origin and disable buffering for the chat stream.

## Accounts

Register with a username and password or sign in to an existing account from **User**. Sending a message while signed out opens the same dialog and keeps the draft available. After signing in, submit the draft when ready. If a session expires while sending, sign in again and choose **Retry response**.

Saving a resource to **Resources** while signed out opens sign-in and keeps the requested snapshot in the current tab. It is added to the account after sign-in.

When signed in, **User** displays your username and a **Sign out** action. Signing out saves pending changes before clearing the current account from the page. If saving fails, you can retry or choose **Sign out without saving**. Sign in again to restore your data on this browser or another device.

## Chat and navigation

- New chat and each conversation keep a separate draft in the current browser, including unsent attachments. Sent messages, sent attachments, and conversation resources are saved to your account. Switching conversations or navigating to Resources leaves active replies running.
- Stop keeps any text already received and offers Retry response to send the same prompt again. Send failures appear in the conversation and as a toast. Follow-up requests include up to six completed turns, subject to the context size limit.
- You can draft a follow-up during an active reply and send it once the reply ends or you stop it. In Agent, typing with no control focused or with focus on the message area moves focus and input to the composer.
- Chats and Resources changes save automatically while signed in. A reply interrupted by a reload keeps the last saved text and can be retried. If another tab or device saves account changes first, the app reports a conflict and keeps the unsaved account changes in the current tab until you discard them or close the tab. Panel widths, panel visibility, and theme preferences are saved in the browser.
- Both side panels support resizing on desktop by dragging their edge or using the arrow keys while the handle is focused. On compact screens they appear as overlays. Cmd/Ctrl+K focuses the composer in Agent.

- Select **+** and type in the composer to filter options. **Add** contains the file picker and resources in the current chat. **Quick start** contains prompts you can insert into your draft. Select **+** again or press Escape to return to your draft. You can also type `@` at the start of a message or after whitespace to filter options in place. Use the arrow keys to move through results and Enter to select one.
- Add files from the composer menu or drop them anywhere in the Agent chat area. Ordinary UTF-8 text goes into the draft as before. CSVs appear as removable references. Open a reference to inspect the CSV and correct inferred column types before sending.
- Ask the Agent to create a typed empty table or derive a table from a CSV. Specify the grouping and whether counts use rows or distinct values when that matters. Use an output card to preview, reference, or save a result. Type `@` to search resources in the current chat.
- Open a resource in the right panel to see its source and calculation rules. Expand a table to page through its rows, export CSV, and edit or add rows to a manual table. Use Undo in a resource preview to restore the last local version. Review and approve destructive Agent operations in the chat.
- Scroll inside a bar or line chart preview when the plot extends beyond the available width or height.
- A saved chart includes its source data and calculation chain. In Resources, **Open** inspects the saved snapshot and **Use in Agent** attaches it to the New chat draft while preserving existing text and attachments. **Delete** removes the saved snapshot from Resources after confirmation. To recover from the account storage limit, remove unneeded saved snapshots or chats, then choose **Retry saving**. Save an updated result again to replace its saved snapshot.
- In Resources, use the left sidebar to select multiple types and source chats. Matches must satisfy each active filter group and the name search. Remove a chip to undo that selection or choose **Clear filters** to reset the filters and keep the search. Select **Filters** to open the sidebar when it is collapsed. Resources saved before source tracking can be found under **Unknown source**.

## Data and calculation limits

- Noodo reads UTF-8 CSVs up to 5 MB, 100,000 rows, 100 columns, and 500,000 cells. Headers must be non-empty and unique. Date inference recognizes ISO dates and timestamps, including SQL-style timestamps with a space separator. Dates are grouped in UTC and weeks start on Monday. Identifier fields and values with leading zeroes are inferred as text.
- Tables support column selection, filters combined with AND, sorting, basic arithmetic, grouping, and common aggregations. Count rows includes every matching row. Count and count distinct ignore empty values. Arithmetic propagates empty values and division by zero gives an empty value. Bar and line charts support up to 500 points. Metric cards show a single total.
- CSVs and calculations are evaluated in the browser. The model receives the task, conversation context, and a bounded catalog of resource names, schemas, statistics, and sample values. A request can explicitly reference up to 12 resources. Each account can store up to 32 MB of serialized chats and resources.

## Validation

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
