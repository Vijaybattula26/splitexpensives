import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, ArrowLeft, ShieldCheck, Users, Sparkles, Check, Loader2 } from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/splitsmart/shell";
import { routeHead } from "@/lib/workspace";
export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } =>
    typeof s["redirect"] === "string" && /^\/invite\/[a-f0-9-]+$/i.test(s["redirect"])
      ? { redirect: s["redirect"] }
      : {},
  head: () => routeHead("Welcome"),
  component: Auth,
});
function Auth() {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();
  const search = Route.useSearch();
  function onward() {
    const token = search.redirect?.split("/")[2];
    if (token) navigate({ to: "/invite/$token", params: { token } });
    else navigate({ to: "/dashboard" });
  }
  useEffect(() => {
    setReady(true);
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) onward();
    });
  }, []);
  const mutation = useMutation({
    mutationFn: async () => {
      setError("");
      setMessage("");
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() } },
        });
        if (error) throw new Error(error.message);
        if (!data.session)
          setMessage(
            "Check your email to confirm your account. Once you confirm, come back and sign in.",
          );
        else onward();
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + "/reset-password",
        });
        if (error) throw new Error(error.message);
        setMessage("If an account exists for this email, a password reset link is on its way.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message);
        onward();
      }
    },
    onError: (e) => setError(e.message),
  });
  const social = useMutation({
    mutationFn: async (provider: "google" | "lovable") => {
      setError("");
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) throw result.error;
      if (!result.redirected) onward();
    },
    onError: (e) => setError(e.message),
  });
  return (
    <div className="auth-page">
      <div className="auth-story">
        <Link to="/">
          <Brand />
        </Link>
        <div className="auth-story-content">
          <div className="eyebrow">SHARE THE MOMENTS. NOT THE MATH.</div>
          <h1>
            Good times.
            <br />
            Fair shares.
            <br />
            <span>Nothing between you.</span>
          </h1>
          <p>
            A little clarity goes a long way. Bring your expenses together, find your fair share,
            and get back to the people who matter.
          </p>
          <div className="auth-visual" aria-hidden="true">
            <span className="auth-visual-node">
              <Users size={28} />
            </span>
            <span className="auth-visual-line" />
            <span className="auth-visual-node">
              <Sparkles size={28} />
            </span>
            <span className="auth-visual-line" />
            <span className="auth-visual-node">
              <Check size={30} />
            </span>
          </div>
        </div>
        <div className="auth-story-bottom">
          <ShieldCheck size={14} /> Private by design. Shared only with your people.
        </div>
      </div>
      <div className="auth-form-area">
        <div className="auth-form">
          <h2>
            {mode === "signup"
              ? "Your next chapter starts here."
              : mode === "forgot"
                ? "Let’s get you back in."
                : "Good to have you here."}
          </h2>
          <p>
            {mode === "signup"
              ? "Create your account. Make money together feel simpler."
              : mode === "forgot"
                ? "We’ll send a secure link to reset your password."
                : "Sign in for a clearer picture of everything you share."}
          </p>
          {mode !== "forgot" && (
            <div className="auth-tabs">
              <button
                className={mode === "signin" ? "selected" : ""}
                onClick={() => {
                  setMode("signin");
                  setMessage("");
                  setError("");
                }}
              >
                Sign in
              </button>
              <button
                className={mode === "signup" ? "selected" : ""}
                onClick={() => {
                  setMode("signup");
                  setMessage("");
                  setError("");
                }}
              >
                Create account
              </button>
            </div>
          )}
          {message && (
            <div className="auth-message" role="status">
              {message}
            </div>
          )}
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate();
            }}
          >
            {mode === "signup" && (
              <label className="field">
                Your name
                <input
                  className="field-input"
                  required
                  maxLength={80}
                  autoComplete="name"
                  placeholder="What should we call you?"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            <label className="field">
              Email address
              <input
                type="email"
                className="field-input"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {mode !== "forgot" && (
              <label className="field">
                <span className="flex justify-between">
                  Password
                  {mode === "signin" && (
                    <button
                      type="button"
                      className="text-primary text-[10px]"
                      onClick={() => {
                        setMode("forgot");
                        setError("");
                        setMessage("");
                      }}
                    >
                      Forgot password?
                    </button>
                  )}
                </span>
                <input
                  className="field-input"
                  type="password"
                  required
                  minLength={8}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            )}
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            <Button
              className="auth-submit"
              disabled={!ready || mutation.isPending || social.isPending}
            >
              {mutation.isPending ? <Loader2 className="animate-spin" /> : null}
              {mode === "signup"
                ? "Create your account"
                : mode === "forgot"
                  ? "Send reset link"
                  : "Sign in to SplitSmart"}
              <ArrowRight size={15} />
            </Button>
          </form>
          {mode !== "forgot" ? (
            <>
              <div className="auth-divider">OR CONTINUE WITH</div>
              <div className="provider-buttons">
                <Button
                  variant="outline"
                  disabled={social.isPending}
                  onClick={() => social.mutate("google")}
                >
                  <GoogleMark />
                  Continue with Google
                </Button>
                <Button
                  variant="outline"
                  disabled={social.isPending}
                  onClick={() => social.mutate("lovable")}
                >
                  <LovableMark className="size-[18px]" />
                  Continue with Lovable
                </Button>
              </div>
            </>
          ) : (
            <button
              className="auth-back"
              onClick={() => {
                setMode("signin");
                setMessage("");
                setError("");
              }}
            >
              ← Back to sign in
            </button>
          )}
          <Link className="auth-back" to="/">
            <span className="inline-flex items-center gap-2">
              <ArrowLeft size={12} />
              Back to overview
            </span>
          </Link>
          <p className="muted-note mt-6 text-center">
            Your expenses are private. Only your group members can see what you share.
          </p>
        </div>
      </div>
    </div>
  );
}
function GoogleMark() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}
