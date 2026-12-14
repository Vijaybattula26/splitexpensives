import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Users,
  Receipt,
  ArrowLeftRight,
  ChartNoAxesCombined,
  Clock3,
  Settings2,
  Plus,
  ChevronDown,
  Search,
  Bell,
  ArrowUpRight,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  LifeBuoy,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { workspaceQuery } from "@/lib/workspace";
export function Brand() {
  return (
    <span className="brand">
      <img src="/favicon.svg" alt="" width="34" height="34" />
      <span>
        split<span className="brand-light">smart</span>
        <span className="brand-dot">.</span>
      </span>
    </span>
  );
}
const navigation = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/groups", label: "My groups", icon: Users },
  { to: "/expenses", label: "Expenses", icon: Receipt },
  { to: "/balances", label: "Balances", icon: ArrowLeftRight },
  { to: "/analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { to: "/activity", label: "Activity", icon: Clock3 },
] as const;
export function Shell({
  children,
  user,
  path,
}: {
  children: ReactNode;
  user: User | null;
  path: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const navigate = useNavigate();
  const query = useQueryClient();
  const cached = useQuery({ ...workspaceQuery(), enabled: false });
  const profile = cached.data?.profiles.find((p) => p.id === user?.id);
  const label =
    navigation.find((n) => path.startsWith(n.to))?.label ??
    (path === "/settings" ? "Settings" : "Overview");
  async function signOut() {
    await query.cancelQueries();
    query.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }
  return (
    <div className="app-shell">
      {open && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={`sidebar ${open ? "is-open" : ""}`}>
        <Link to="/" className="brand-link" onClick={() => setOpen(false)}>
          <Brand />
        </Link>
        <button
          className="mobile-close icon-btn"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        >
          <X size={20} />
        </button>
        <div className="workspace-switch">
          <span className="workspace-letter">S</span>
          <div>
            <strong>Personal workspace</strong>
            <span>Everything, in one place</span>
          </div>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          {navigation.map(({ to, label: navLabel, icon: Icon }) => (
            <Link
              key={to}
              to={user ? to : "/auth"}
              className={`nav-item ${label === navLabel ? "active" : ""}`}
              onClick={() => setOpen(false)}
            >
              <Icon size={18} />
              <span>{navLabel}</span>
              {navLabel === "Activity" && <span className="nav-live" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-divider" />
        <div className="sidebar-section-header">
          <span className="nav-label">MADE FOR SHARING</span>
          <Link to={user ? "/groups" : "/auth"} aria-label="Create a group">
            <Plus size={16} />
          </Link>
        </div>
        <p className="sidebar-caption">
          Trips, flatmates, Friday dinners.
          <br />
          Good times start with a group.
        </p>
        <Link to={user ? "/groups" : "/auth"} className="sidebar-create">
          <Plus size={15} /> Create your first group
        </Link>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <span className="tip-spark">✳</span>
            <strong>Less math. More memories.</strong>
            <p>
              Keep the shared moments.
              <br />
              We’ll keep the numbers straight.
            </p>
            <Link to={user ? "/balances" : "/auth"}>
              Meet smart settlements <ArrowUpRight size={14} />
            </Link>
          </div>
          <Link to={user ? "/settings" : "/auth"} className="nav-item">
            <Settings2 size={18} />
            Settings
          </Link>
          <button
            className="nav-item"
            onClick={() =>
              toast.info(
                "Create a group, invite friends with a private link, then add an expense. Your balances update automatically.",
              )
            }
          >
            <LifeBuoy size={18} />
            Help & getting started
          </button>
          <div className="account">
            <div className="avatar">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt=""
                  width="33"
                  height="33"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                (profile?.display_name.slice(0, 1) ??
                user?.user_metadata?.["display_name"]?.slice(0, 1) ??
                user?.email?.slice(0, 1).toUpperCase() ??
                "S")
              )}
            </div>
            <div>
              <strong>
                {profile?.display_name ??
                  user?.user_metadata?.["display_name"] ??
                  (user ? "Your workspace" : "Your next chapter")}
              </strong>
              <span>{user ? "Personal account" : "Let’s make money simpler"}</span>
            </div>
            {user ? (
              <button className="icon-btn" aria-label="Sign out" onClick={signOut}>
                <LogOut size={17} />
              </button>
            ) : (
              <Link to="/auth" aria-label="Sign in">
                <ArrowUpRight size={18} />
              </Link>
            )}
          </div>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-menu icon-btn"
              aria-label="Open menu"
              onClick={() => setOpen(true)}
            >
              <Menu size={20} />
            </button>
            <span>Workspace</span>
            <span className="breadcrumb-slash">/</span>
            <strong>{label}</strong>
          </div>
          <div className="topbar-actions">
            <form
              className="global-search"
              onSubmit={(e) => {
                e.preventDefault();
                navigate({ to: user ? "/expenses" : "/auth", search: user ? { q: search } : {} });
              }}
            >
              <Search size={16} />
              <input
                aria-label="Search expenses"
                placeholder="Search anything..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <kbd>↵</kbd>
            </form>
            <Link
              to={user ? "/activity" : "/auth"}
              className="notification-btn"
              aria-label="View notifications"
            >
              <Bell size={19} />
              <span />
            </Link>
            <div className="topbar-divider" />
            {user ? (
              <span className="account-dot">
                <ShieldCheck size={15} /> Private workspace
              </span>
            ) : (
              <Button asChild variant="outline" size="sm">
                <Link to="/auth">
                  Sign in <ArrowUpRight size={14} />
                </Link>
              </Button>
            )}
          </div>
        </header>
        <main className="page-content">{children}</main>
        <footer className="app-footer">
          <span>
            <ShieldCheck size={13} /> Your money matters. Your privacy does too.
          </span>
          <span>Thoughtfully split. Simply settled.</span>
        </footer>
      </div>
    </div>
  );
}
