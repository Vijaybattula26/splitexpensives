import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Workspace } from "@/components/splitsmart/workspace";
import { workspaceQuery, routeHead } from "@/lib/workspace";
export const Route = createFileRoute("/_authenticated/groups/$groupId")({
  loader: ({ context }) => context.queryClient.ensureQueryData(workspaceQuery()),
  head: () => routeHead("Group overview"),
  errorComponent: ({ error }) => (
    <div className="panel empty-large">
      <h2>We couldn’t load this group.</h2>
      <p>{error instanceof Error ? error.message : "Please try again."}</p>
    </div>
  ),
  notFoundComponent: () => <div>Group not found.</div>,
  component: Page,
});
function Page() {
  const { data } = useSuspenseQuery(workspaceQuery());
  const { groupId } = Route.useParams();
  return <Workspace data={data} section="group" groupId={groupId} />;
}
