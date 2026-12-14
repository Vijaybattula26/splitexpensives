import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/splitsmart/shell";
import { routeHead } from "@/lib/workspace";
export const Route = createFileRoute("/reset-password")({
  head: () => routeHead("Reset your password"),
  component: Reset,
});
function Reset() {
  const [valid, setValid] = useState(false);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    const recovery = new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setValid(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (recovery && data.session) setValid(true);
      setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  const mutation = useMutation({
    mutationFn: async () => {
      if (password !== confirm) throw new Error("Passwords must match.");
      if (!valid) throw new Error("Open a fresh recovery link from your email.");
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => navigate({ to: "/dashboard" }),
    onError: (e) => setError(e.message),
  });
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="panel w-full max-w-md p-8">
        <Link to="/">
          <Brand />
        </Link>
        <h1 className="text-2xl font-semibold mt-8 mb-3">A fresh password. A fresh start.</h1>
        {!ready ? (
          <p>Checking your recovery link…</p>
        ) : !valid ? (
          <>
            <p className="muted-note">
              This page needs a valid password recovery link. Request a new link from the sign-in
              page.
            </p>
            <Button asChild className="mt-6">
              <Link to="/auth">Back to sign in</Link>
            </Button>
          </>
        ) : (
          <form
            className="form-stack mt-6"
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate();
            }}
          >
            <label className="field">
              New password
              <input
                className="field-input"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label className="field">
              Confirm new password
              <input
                className="field-input"
                type="password"
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            <Button disabled={mutation.isPending}>Save new password</Button>
          </form>
        )}
      </div>
    </div>
  );
}
