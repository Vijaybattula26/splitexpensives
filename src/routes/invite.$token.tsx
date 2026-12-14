import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/splitsmart/shell";
import { workspaceAction, routeHead } from "@/lib/workspace";
export const Route = createFileRoute("/invite/$token")({
  head: () => routeHead("Join your people"),
  component: Invite,
});
function Invite() {
  const { token } = Route.useParams();
  const [signedIn, setSignedIn] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const query = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSignedIn(!!data.session);
      setReady(true);
    });
  }, []);
  const mutation = useMutation({
    mutationFn: () => workspaceAction("accept_invite", { token }),
    onSuccess: (r) => {
      query.invalidateQueries({ queryKey: ["workspace"] });
      if (r.id) navigate({ to: "/groups/$groupId", params: { groupId: r.id } });
    },
    onError: (e) => setError(e.message),
  });
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="panel p-8 w-full max-w-md">
        <Link to="/">
          <Brand />
        </Link>
        <h1 className="text-2xl font-semibold mt-8 mb-4">You’re invited to share.</h1>
        <p className="muted-note">
          Join a group and keep the good times in balance. Sign in with the email address your
          friend invited. Invitation details remain private until you accept.
        </p>
        {error && (
          <p className="error-text mt-5" role="alert">
            {error}
          </p>
        )}
        {!ready ? (
          <p className="mt-6">Checking your account…</p>
        ) : signedIn ? (
          <Button
            className="mt-6 w-full"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            Accept invitation
          </Button>
        ) : (
          <Button asChild className="mt-6 w-full">
            <Link to="/auth" search={{ redirect: `/invite/${token}` }}>
              Sign in to join your group
            </Link>
          </Button>
        )}
        <Link className="auth-back" to="/">
          Back to overview
        </Link>
      </div>
    </div>
  );
}
