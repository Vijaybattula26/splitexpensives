<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## SplitSmart architecture

- Keep protected workspace pages under the client-only `_authenticated` layout; public onboarding and recovery remain at top level so SSR never requires a browser session.
- Financial writes go through `workspace_action` RPC; group-row and identifier locks, membership checks and integer-paise validation enforce consistency independently of the UI.
- Read balances and simplified transfers from database functions, not browser-supplied totals; suggestions remain distinct from recorded settlements.
- Use the generated Cloud client and RLS for all ordinary reads and private receipt uploads; never use a privileged client to bypass membership checks.
- Keep financial parsing and preview helpers in `src/lib/finance.ts` with focused tests; database allocation is authoritative.
- Workspace data uses one shared query invalidated by successful mutations and scoped group activity events so screens remain consistent.

- Page through Cloud row reads in bounded batches and fail explicitly at report limits so truncated datasets never produce misleading financial totals.
- Keep balance RPCs security-invoker; only membership lookup and transactional writes require security-definer, with caller validation.
