import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Workspace } from "@/components/splitsmart/workspace";
import { workspaceQuery, routeHead } from "@/lib/workspace";
export const Route = createFileRoute("/_authenticated/analytics")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { q?: string; group?: string; period?: string } => ({
    ...(typeof s["q"] === "string" ? { q: s["q"] } : {}),
    ...(typeof s["group"] === "string" ? { group: s["group"] } : {}),
    ...(typeof s["period"] === "string" ? { period: s["period"] } : {}),
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(workspaceQuery()),
  head: () => routeHead("Analytics"),
  errorComponent: ({ error }) => (
    <div className="panel empty-large">
      <h2>Your workspace couldn’t load.</h2>
      <p>{error instanceof Error ? error.message : "Please refresh and try again."}</p>
      <button onClick={() => window.location.reload()}>Try again</button>
    </div>
  ),
  notFoundComponent: () => <div className="empty-large">Page not found.</div>,
  pendingComponent: () => <div className="empty-large">Bringing your workspace together…</div>,
  component: Page,
});
function Page() {
  const { data } = useSuspenseQuery(workspaceQuery());
  const filters = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <Workspace
      data={data}
      section="analytics"
      filters={filters}
      onFilters={(f) => navigate({ to: ".", search: f, replace: true })}
    />
  );
}
