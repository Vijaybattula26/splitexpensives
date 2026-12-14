import { useState, useEffect } from "react";
import { Link, useNavigate, ClientOnly } from "@tanstack/react-router";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowUpLeft,
  ArrowRight,
  ArrowLeftRight,
  Wallet,
  Users,
  Receipt,
  Sparkles,
  ChevronDown,
  CalendarDays,
  Check,
  ShieldCheck,
  Plane,
  House,
  Utensils,
  ShoppingBag,
  Car,
  MoreHorizontal,
  Pencil,
  Trash2,
  Paperclip,
  Settings2,
  Clock3,
  CheckCheck,
  Loader2,
  UserPlus,
  Search,
  Leaf,
  Link2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { money } from "@/lib/finance";
import { workspaceAction, type WorkspaceData, type Row } from "@/lib/workspace";
import { WorkspaceDialog, type Modal } from "./dialogs";
import { toast } from "sonner";
export type Section =
  "overview" | "groups" | "expenses" | "balances" | "analytics" | "activity" | "settings" | "group";
export type Filters = { q?: string; group?: string; period?: string };
const titles: Record<Section, string> = {
  overview: "Your money, in good company.",
  groups: "Good company starts here.",
  expenses: "Every little thing, accounted for.",
  balances: "Clear the air. Settle the balance.",
  analytics: "The bigger picture.",
  activity: "A little life in your ledger.",
  settings: "Make yourself at home.",
  group: "Your group",
};
const subtitles: Record<Section, string> = {
  overview: "A clear view of what’s shared, what’s owed, and what’s next.",
  groups: "A home for every trip, every flat, and every shared moment.",
  expenses: "All your shared expenses. No lost receipts, no mental math.",
  balances: "Fewer transfers. Clearer balances. More peace of mind.",
  analytics: "Understand where your shared spending goes.",
  activity: "The latest updates from the people you share with.",
  settings: "Your profile, preferences, and personal details.",
  group: "Shared moments. Shared expenses. All in one place.",
};
export function Workspace({
  data = null,
  section = "overview",
  groupId,
  filters = {},
  onFilters,
}: {
  data?: WorkspaceData | null;
  section?: Section;
  groupId?: string;
  filters?: Filters;
  onFilters?: (f: Filters) => void;
}) {
  const navigate = useNavigate();
  const query = useQueryClient();
  const [modal, setModal] = useState<Modal>(null);
  const [pendingDelete, setPendingDelete] = useState<Row<"expenses"> | null>(null);
  const groups = data?.groups ?? [];
  const expenses = data?.expenses ?? [];
  const profiles = data?.profiles ?? [];
  const members = data?.members ?? [];
  const uid = data?.user.id ?? "";
  const group = groups.find((g) => g.id === groupId);
  const profile = profiles.find((p) => p.id === uid);
  const name = (id: string) =>
    id === uid ? "You" : (profiles.find((p) => p.id === id)?.display_name ?? "Member");
  const groupName = (id: string) => groups.find((g) => g.id === id)?.name ?? "Group";
  const scopedExpenses = expenses.filter(
    (e) =>
      (!groupId || e.group_id === groupId) &&
      (!filters.group || e.group_id === filters.group) &&
      (!filters.q || e.description.toLowerCase().includes(filters.q.toLowerCase())),
  );
  const mine =
    data?.balances.filter((b) => b.user_id === uid && (!groupId || b.group_id === groupId)) ?? [];
  const owed = mine.reduce((s, b) => s + Math.max(0, b.balance_paise), 0);
  const owe = mine.reduce((s, b) => s + Math.max(0, -b.balance_paise), 0);
  const transfers = (data?.transfers ?? []).filter((t) => !groupId || t.group_id === groupId);
  const mySpend = (data?.splits ?? [])
    .filter((s) => s.user_id === uid && scopedExpenses.some((e) => e.id === s.expense_id))
    .reduce((s, p) => s + p.amount_paise, 0);
  const visibleGroups = groups.filter((g) => !g.archived);
  const action = (m: Modal) => {
    if (!data) {
      navigate({ to: "/auth" });
      return;
    }
    setModal(m);
  };
  const deleteMutation = useMutation({
    mutationFn: () =>
      workspaceAction("delete_expense", {
        id: pendingDelete?.id ?? "",
        group_id: pendingDelete?.group_id ?? "",
      }),
    onSuccess: () => {
      query.invalidateQueries({ queryKey: ["workspace"] });
      setPendingDelete(null);
      toast.success("Expense deleted. Balances updated.");
    },
    onError: (e) => toast.error(e.message),
  });
  useEffect(() => {
    if (!data || data.profiles.find((p) => p.id === data.user.id)?.notifications_enabled === false)
      return;
    const channels = data.groups.map((g) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const channel = supabase
        .channel(`activity-${g.id}-${crypto.randomUUID()}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "activity", filter: `group_id=eq.${g.id}` },
          () => {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => query.invalidateQueries({ queryKey: ["workspace"] }), 200);
          },
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") query.invalidateQueries({ queryKey: ["workspace"] });
        });
      return {
        channel,
        clear: () => {
          if (timer) clearTimeout(timer);
        },
      };
    });
    return () => {
      channels.forEach((c) => {
        c.clear();
        supabase.removeChannel(c.channel);
      });
    };
  }, [
    data?.groups.map((g) => g.id).join(","),
    data?.profiles.find((p) => p.id === data.user.id)?.notifications_enabled,
    query,
  ]);
  async function receipt(path: string) {
    const { data: signed, error } = await supabase.storage
      .from("receipts")
      .createSignedUrl(path, 60);
    if (error) toast.error(error.message);
    else if (signed) window.open(signed.signedUrl, "_blank", "noopener,noreferrer");
  }
  function ExpenseTable({
    items,
    compact = false,
  }: {
    items: Row<"expenses">[];
    compact?: boolean;
  }) {
    return (
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>{compact ? "Recent expenses" : "Expense ledger"}</h2>
            {!compact && (
              <p>
                {items.length} expenses · {money(items.reduce((s, e) => s + e.amount_paise, 0))}{" "}
                shared
              </p>
            )}
          </div>
          {compact ? (
            <Link to={data ? "/expenses" : "/auth"}>
              View all expenses <ArrowRight size={12} />
            </Link>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => action({ type: "expense", ...(groupId ? { groupId } : {}) })}
            >
              <Plus />
              Add expense
            </Button>
          )}
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>EXPENSE</th>
                <th>GROUP</th>
                <th>DATE</th>
                <th>AMOUNT</th>
                <th>YOUR SHARE</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <tr key={e.id}>
                  <td>
                    <div className="expense-description">
                      <span className="expense-icon">
                        {e.category === "Food & drinks" ? (
                          <Utensils size={16} />
                        ) : e.category === "Travel" ? (
                          <Car size={16} />
                        ) : e.category === "Shopping" ? (
                          <ShoppingBag size={16} />
                        ) : (
                          <Receipt size={16} />
                        )}
                      </span>
                      <div>
                        <strong>{e.description}</strong>
                        <small>
                          {name(e.paid_by)} paid · {e.split_method}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="rounded bg-muted px-2 py-1 text-[10px]">
                      {groupName(e.group_id)}
                    </span>
                  </td>
                  <td className="text-muted-foreground">
                    {new Date(e.expense_date + "T12:00:00").toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                    })}
                  </td>
                  <td className="font-semibold">{money(e.amount_paise)}</td>
                  <td>
                    {money(
                      data?.splits.find((s) => s.expense_id === e.id && s.user_id === uid)
                        ?.amount_paise ?? 0,
                    )}
                  </td>
                  <td>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Actions for ${e.description}`}
                        >
                          <MoreHorizontal size={16} />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {e.receipt_path && (
                          <DropdownMenuItem onClick={() => receipt(e.receipt_path!)}>
                            <Paperclip />
                            View receipt
                          </DropdownMenuItem>
                        )}
                        {e.created_by === uid ? (
                          <>
                            <DropdownMenuItem
                              onClick={() => action({ type: "expense", expense: e })}
                            >
                              <Pencil />
                              Edit expense
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => setPendingDelete(e)}
                            >
                              <Trash2 />
                              Delete expense
                            </DropdownMenuItem>
                          </>
                        ) : (
                          <DropdownMenuItem disabled>Only the author can edit</DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!items.length && (
          <div className="table-empty">
            <div className="empty-icon">
              <Receipt size={20} />
            </div>
            <strong>
              {filters.q ? "No expenses match your search" : "Your first shared expense goes here."}
            </strong>
            <p>
              {filters.q
                ? "Try another description or clear your filters."
                : "Dinner with friends? A weekend away? Add it here and leave the math to us."}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => action({ type: "expense", ...(groupId ? { groupId } : {}) })}
            >
              <Plus />
              Add your first expense
            </Button>
          </div>
        )}
        <div className="table-footer">
          <span>
            {items.length
              ? `Showing ${items.length} expense${items.length === 1 ? "" : "s"}`
              : "A fresh start. No expenses yet."}
          </span>
          <span className="flex items-center gap-1">
            <ShieldCheck size={11} />
            Only shared with your group
          </span>
        </div>
      </div>
    );
  }
  function GroupCards({ all = false }: { all?: boolean }) {
    const list = all ? groups : visibleGroups.slice(0, 3);
    return (
      <div className="group-grid">
        {list.map((g) => {
          const balance =
            data?.balances.find((b) => b.group_id === g.id && b.user_id === uid)?.balance_paise ??
            0;
          const memberCount = members.filter((m) => m.group_id === g.id).length;
          return (
            <Link
              className="group-tile"
              key={g.id}
              to="/groups/$groupId"
              params={{ groupId: g.id }}
            >
              <div className="flex items-center justify-between">
                <span className="group-icon">
                  {g.kind === "Trip" ? (
                    <Plane size={20} />
                  ) : g.kind === "Home" ? (
                    <House size={20} />
                  ) : (
                    <Users size={20} />
                  )}
                </span>
                <ArrowUpRight size={15} className="text-muted-foreground" />
              </div>
              <h3>
                {g.name}
                {g.archived ? " · Archived" : ""}
              </h3>
              <p>
                {memberCount} {memberCount === 1 ? "member" : "members"} · {g.kind}
              </p>
              <div className="group-bottom">
                <span className="text-muted-foreground">Your balance</span>
                <strong className={balance < 0 ? "warning" : balance > 0 ? "positive" : ""}>
                  {money(balance)}
                </strong>
              </div>
            </Link>
          );
        })}
        {!list.length && (
          <div className="group-empty-main">
            <div className="group-empty-art">
              <Users size={30} strokeWidth={1.4} />
            </div>
            <div>
              <h3>Everything’s better together.</h3>
              <p>
                Create a group for your flatmates, travel buddies, or your favorite dinner crew.
              </p>
              <button className="text-link" onClick={() => action({ type: "group" })}>
                Let’s create your first group <ArrowRight size={12} />
              </button>
            </div>
          </div>
        )}
        {(all || list.length < 3) && (
          <button className="new-group-tile" onClick={() => action({ type: "group" })}>
            <span className="plus-circle">
              <Plus size={16} />
            </span>
            <strong>Create a new group</strong>
            <p>One place for all the expenses you share.</p>
          </button>
        )}
      </div>
    );
  }
  function SpendingChart() {
    const today = new Date();
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth() - 5 + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      return {
        month: d.toLocaleDateString("en-IN", { month: "short" }),
        amount:
          (data?.splits ?? [])
            .filter(
              (s) =>
                s.user_id === uid &&
                scopedExpenses.some((e) => e.id === s.expense_id && e.expense_date.startsWith(key)),
            )
            .reduce((a, s) => a + s.amount_paise, 0) / 100,
      };
    });
    return (
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Your spending, at a glance</h2>
            <p>A little perspective on your shared expenses</p>
          </div>
          <select
            aria-label="Spending period"
            className="period-select"
            value={filters.period ?? "6"}
            onChange={(e) => onFilters?.({ ...filters, period: e.target.value })}
          >
            <option value="6">Last 6 months</option>
            <option value="3">Last 3 months</option>
          </select>
        </div>
        <div className="chart-summary">
          <div className="chart-total">
            {money(
              months.slice(filters.period === "3" ? 3 : 0).reduce((s, m) => s + m.amount * 100, 0),
            )}
            <small>Your share of expenses</small>
          </div>
          <span className="chart-legend">
            <span className="legend-dot" />
            Your spending
          </span>
        </div>
        <div className="chart-area">
          <ClientOnly fallback={<div className="h-full" />}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={months.slice(filters.period === "3" ? 3 : 0)}
                margin={{ top: 10, right: 18, left: -20, bottom: 0 }}
              >
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 9, fill: "var(--muted-foreground)" }}
                  dy={7}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 9, fill: "var(--muted-foreground)" }}
                  domain={[0, "auto"]}
                  tickFormatter={(n) => `₹${n}`}
                />
                <Tooltip
                  formatter={(value: number) => [money(value * 100), "Your share"]}
                  contentStyle={{ fontSize: 11, borderRadius: 7, borderColor: "var(--border)" }}
                />
                <Area
                  type="monotone"
                  dataKey="amount"
                  stroke="var(--primary)"
                  strokeWidth={2}
                  fill="var(--accent)"
                  fillOpacity={0.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ClientOnly>
          {!mySpend && <div className="chart-empty">Your story starts with the first expense.</div>}
        </div>
      </div>
    );
  }
  function SmartCard() {
    return (
      <div className="smart-panel">
        <div className="smart-heading">
          <div className="smart-symbol">
            <Sparkles size={20} />
          </div>
          <span className="smart-tag">THE SMART PART</span>
        </div>
        <h2>
          Less back-and-forth.
          <br />
          More settled up.
        </h2>
        <p>
          Our smart debt engine finds a simpler way to settle. Fewer payments, same fair shares.
        </p>
        <div className="debt-illustration" aria-hidden="true">
          <span className="debt-node">
            <Users size={17} />
          </span>
          <span className="debt-line" />
          <span className="debt-node">
            <Sparkles size={18} />
          </span>
          <span className="debt-line" />
          <span className="debt-node">
            <Check size={18} />
          </span>
        </div>
        <Button
          className="smart-button"
          onClick={() => navigate({ to: data ? "/balances" : "/auth" })}
        >
          Simplify my balances <ArrowRight size={14} />
        </Button>
        <p className="smart-foot">
          <ShieldCheck size={11} />
          No payments made. Just a smarter plan.
        </p>
      </div>
    );
  }
  function StatCards() {
    return (
      <div className="stat-grid">
        <div className="stat-card featured">
          <div className="stat-label">
            <span>Total balance</span>
            <Wallet size={16} />
          </div>
          <h2>{money(owed - owe)}</h2>
          <div className="stat-foot">
            <span className="flex items-center gap-1">
              <CheckCheck size={12} />
              {owed === 0 && owe === 0
                ? "A clean slate. A good feeling."
                : "Across all your shared groups"}
            </span>
          </div>
          <span className="stat-orbit" />
        </div>
        <div className="stat-card">
          <div className="stat-label">
            <span>You are owed</span>
            <span className="positive">
              <ArrowDownLeft size={17} />
            </span>
          </div>
          <h2 className="positive">{money(owed)}</h2>
          <div className="stat-foot">
            <span className="positive">●</span>
            {owed ? "Money coming your way" : "Nothing waiting to come back"}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">
            <span>You owe</span>
            <span className="warning">
              <ArrowUpRight size={17} />
            </span>
          </div>
          <h2>{money(owe)}</h2>
          <div className="stat-foot">
            <span className="warning">●</span>
            {owe ? "A little settling up to do" : "You’re all square for now"}
          </div>
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            {section === "overview"
              ? profile
                ? `YOUR PERSONAL OVERVIEW · ${profile.display_name.toUpperCase()}`
                : "A FRESH START, TOGETHER"
              : section === "group"
                ? "MY GROUPS / GROUP OVERVIEW"
                : `YOUR WORKSPACE / ${section.toUpperCase()}`}
          </div>
          <h1>{section === "group" ? (group?.name ?? "Group not found") : titles[section]}</h1>
          <p>{section === "group" ? group?.description || subtitles.group : subtitles[section]}</p>
        </div>
        <div className="heading-actions">
          {section === "overview" ? (
            <>
              <Button
                variant="outline"
                onClick={() => navigate({ to: data ? "/balances" : "/auth" })}
              >
                <ArrowLeftRight size={14} />
                Settle up
              </Button>
              <Button onClick={() => action({ type: "expense" })}>
                <Plus size={14} />
                Add expense
              </Button>
            </>
          ) : section === "groups" ? (
            <Button onClick={() => action({ type: "group" })}>
              <Plus />
              Create group
            </Button>
          ) : section === "group" && group ? (
            <>
              <Button
                variant="outline"
                onClick={() => action({ type: "invite", groupId: group.id })}
                disabled={group.owner_id !== uid}
              >
                <UserPlus />
                Invite a friend
              </Button>
              <Button
                disabled={group.archived}
                onClick={() => action({ type: "expense", groupId: group.id })}
              >
                <Plus />
                Add expense
              </Button>
            </>
          ) : section === "expenses" ? (
            <Button onClick={() => action({ type: "expense" })}>
              <Plus />
              Add expense
            </Button>
          ) : section === "balances" ? (
            <Button
              variant="outline"
              onClick={() => {
                query.invalidateQueries({ queryKey: ["workspace"] });
                toast.info(
                  "Suggestions are recalculated from your current expenses and recorded settlements.",
                );
              }}
            >
              <Sparkles />
              Recalculate balances
            </Button>
          ) : null}
        </div>
      </div>
      {section === "overview" && (
        <>
          <div className="welcome-banner">
            <div className="welcome-content">
              <span className="welcome-icon">
                <Leaf size={20} />
              </span>
              <div>
                <strong>
                  {data
                    ? groups.length
                      ? "Everything you share, beautifully in balance."
                      : "Welcome to a simpler way to share."
                    : "Welcome to SplitSmart. Make room for the good stuff."}
                </strong>
                <p>
                  {data
                    ? "Real expenses. Fair shares. One less thing to think about."
                    : "Create your account to bring your groups, expenses and balances together."}
                </p>
              </div>
            </div>
            <Link to={data ? "/groups" : "/auth"}>
              {data ? "Create a group" : "Let’s get started"}
              <ArrowRight size={13} />
            </Link>
          </div>
          <StatCards />
          <div className="overview-grid">
            <SpendingChart />
            <SmartCard />
          </div>
          <div className="section-heading">
            <h2>
              Your groups <span className="count-pill">{visibleGroups.length}</span>
            </h2>
            <Link className="text-link" to={data ? "/groups" : "/auth"}>
              View all groups <ArrowRight size={12} />
            </Link>
          </div>
          <GroupCards />
          <ExpenseTable items={scopedExpenses.slice(0, 5)} compact />
        </>
      )}
      {section === "groups" && (
        <>
          <div className="welcome-banner">
            <div className="welcome-content">
              <span className="welcome-icon">
                <Users size={20} />
              </span>
              <div>
                <strong>Different people. One clear picture.</strong>
                <p>
                  {groups.length} groups · {members.filter((m) => m.user_id !== uid).length} shared
                  connections · all in INR
                </p>
              </div>
            </div>
            <ShieldCheck size={18} className="text-primary" />
          </div>
          <GroupCards all />
        </>
      )}
      {section === "expenses" && (
        <>
          <div className="filters">
            <input
              aria-label="Filter expenses"
              className="field-input filter-input"
              placeholder="Search expenses by description..."
              value={filters.q ?? ""}
              onChange={(e) => onFilters?.({ ...filters, q: e.target.value })}
            />
            <select
              aria-label="Filter by group"
              className="field-input filter-select"
              value={filters.group ?? ""}
              onChange={(e) => onFilters?.({ ...filters, group: e.target.value })}
            >
              <option value="">All groups</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <Button variant="outline" onClick={() => onFilters?.({})}>
              Clear filters
            </Button>
          </div>
          <ExpenseTable items={scopedExpenses} />
        </>
      )}
      {(section === "balances" || section === "group") && (
        <>
          <StatCards />
          {section === "group" && !group ? (
            <div className="panel empty-large">
              <h2>This group isn’t available.</h2>
              <p>You may not be a member of this group.</p>
              <Button asChild>
                <Link to="/groups">Back to groups</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="overview-grid">
                <div className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Smart settlement plan</h2>
                      <p>Calculated from actual expenses and recorded payments</p>
                    </div>
                    <span className="smart-tag">{transfers.length} TRANSFERS</span>
                  </div>
                  {transfers.length ? (
                    transfers.map((t, i) => (
                      <div className="balance-row" key={`${t.group_id}-${i}`}>
                        <div>
                          <div className="transfer-members">
                            <span className="avatar">{name(t.from_user).slice(0, 1)}</span>
                            <strong>{name(t.from_user)}</strong>
                            <ArrowRight size={13} />
                            <strong>{name(t.to_user)}</strong>
                          </div>
                          <p>{groupName(t.group_id)} · suggested payment, not yet recorded</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <strong className="positive">{money(t.amount_paise)}</strong>
                          {t.from_user === uid ? (
                            <Button
                              size="sm"
                              onClick={() => action({ type: "settle", transfer: t })}
                            >
                              Record payment
                            </Button>
                          ) : (
                            <small className="text-[9px] text-muted-foreground">
                              Payer records payment
                            </small>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="empty-large">
                      <div className="empty-icon">
                        <CheckCheck size={23} />
                      </div>
                      <h2>All square. All good.</h2>
                      <p>
                        No outstanding transfers right now.
                        <br />
                        Add a shared expense to see your settlement plan.
                      </p>
                    </div>
                  )}
                  <div className="table-footer">
                    <span>Historical expenses stay untouched.</span>
                    <span>Balances always sum to zero.</span>
                  </div>
                </div>
                {section === "group" && group ? (
                  <div className="panel">
                    <div className="panel-header">
                      <div>
                        <h2>Your people</h2>
                        <p>{members.filter((m) => m.group_id === group.id).length} group members</p>
                      </div>
                      {group.owner_id === uid && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Manage group"
                          onClick={() => action({ type: "manage", groupId: group.id })}
                        >
                          <Settings2 size={17} />
                        </Button>
                      )}
                    </div>
                    <div className="member-list">
                      {members
                        .filter((m) => m.group_id === group.id)
                        .map((m) => (
                          <div className="member-row" key={m.user_id}>
                            <div className="avatar">
                              {profiles.find((p) => p.id === m.user_id)?.avatar_url ? (
                                <img
                                  src={profiles.find((p) => p.id === m.user_id)!.avatar_url!}
                                  alt=""
                                  width="33"
                                  height="33"
                                  className="rounded-full object-cover"
                                />
                              ) : (
                                name(m.user_id).slice(0, 1)
                              )}
                            </div>
                            <span>{name(m.user_id)}</span>
                            <small>{m.user_id === group.owner_id ? "Owner" : "Member"}</small>
                          </div>
                        ))}
                    </div>
                    {group.owner_id === uid && (
                      <div className="p-5 pt-0">
                        <Button
                          variant="outline"
                          className="w-full"
                          onClick={() => action({ type: "invite", groupId: group.id })}
                        >
                          <UserPlus />
                          Invite a friend
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <SmartCard />
                )}
              </div>
              {section === "group" && <ExpenseTable items={scopedExpenses} />}
              <div className="panel mt-6">
                <div className="panel-header">
                  <div>
                    <h2>Settlement history</h2>
                    <p>Real payments recorded by the person who paid</p>
                  </div>
                </div>
                {(data?.settlements ?? [])
                  .filter((s) => !groupId || s.group_id === groupId)
                  .map((s) => (
                    <div className="balance-row" key={s.id}>
                      <div>
                        <strong>
                          {name(s.from_user)} paid {name(s.to_user)}
                        </strong>
                        <p>
                          {groupName(s.group_id)} · {s.note || "Payment recorded"} ·{" "}
                          {new Date(s.created_at).toLocaleDateString("en-IN")}
                        </p>
                      </div>
                      <strong className="positive">{money(s.amount_paise)}</strong>
                    </div>
                  ))}
                {!(data?.settlements ?? []).some((s) => !groupId || s.group_id === groupId) && (
                  <div className="table-empty">
                    <strong>A fresh page in your payment history.</strong>
                    <p>Your recorded settlements will appear here.</p>
                  </div>
                )}
              </div>
              {section === "group" && group?.owner_id === uid && (
                <Invitations data={data!} groupId={group.id} />
              )}
            </>
          )}
        </>
      )}
      {section === "analytics" && (
        <>
          <div className="stat-grid">
            <div className="stat-card featured">
              <div className="stat-label">
                Your share of spending
                <Wallet size={16} />
              </div>
              <h2>{money(mySpend)}</h2>
              <div className="stat-foot">Across all recorded expenses</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">
                Total shared spending
                <Receipt size={16} />
              </div>
              <h2>{money(expenses.reduce((s, e) => s + e.amount_paise, 0))}</h2>
              <div className="stat-foot">{expenses.length} shared expenses</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">
                Average expense
                <ChartIcon />
              </div>
              <h2>
                {money(
                  expenses.length
                    ? Math.round(expenses.reduce((s, e) => s + e.amount_paise, 0) / expenses.length)
                    : 0,
                )}
              </h2>
              <div className="stat-foot">A little perspective</div>
            </div>
          </div>
          <div className="overview-grid">
            <SpendingChart />
            <CategoryPanel data={data} />
          </div>
          <div className="panel">
            <div className="panel-header">
              <h2>Spending by group</h2>
            </div>
            {groups.map((g) => (
              <div className="balance-row" key={g.id}>
                <div>
                  <strong>{g.name}</strong>
                  <p>{expenses.filter((e) => e.group_id === g.id).length} expenses</p>
                </div>
                <strong>
                  {money(
                    expenses
                      .filter((e) => e.group_id === g.id)
                      .reduce((s, e) => s + e.amount_paise, 0),
                  )}
                </strong>
              </div>
            ))}
            {!groups.length && (
              <div className="table-empty">
                <strong>The numbers will tell your story.</strong>
                <p>Create a group and add an expense to begin.</p>
              </div>
            )}
          </div>
        </>
      )}
      {section === "activity" && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2>Group activity</h2>
              <p>Live updates from the groups you belong to</p>
            </div>
            <span className="chart-legend">
              <span className="legend-dot" />
              Live
            </span>
          </div>
          {(data?.activity ?? []).map((a) => (
            <div className="activity-row" key={a.id}>
              <div className="avatar">{name(a.actor_id).slice(0, 1)}</div>
              <div>
                <strong>
                  {name(a.actor_id)} {a.description}
                </strong>
                <p>{groupName(a.group_id)}</p>
              </div>
              <small>
                {new Date(a.created_at).toLocaleString("en-IN", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </small>
            </div>
          ))}
          {!data?.activity.length && (
            <div className="empty-large">
              <div className="empty-icon">
                <Clock3 size={22} />
              </div>
              <h2>A little quiet, for now.</h2>
              <p>
                Create a group or add an expense.
                <br />
                Your shared story will appear right here.
              </p>
              <Button onClick={() => action({ type: "group" })}>
                <Plus />
                Create a group
              </Button>
            </div>
          )}
        </div>
      )}
      {section === "settings" && data && <ProfileSettings data={data} />}
      {data && <WorkspaceDialog modal={modal} data={data} onClose={() => setModal(null)} />}
      {pendingDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
          <div
            className="panel w-full max-w-md p-6"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-title"
          >
            <h2 id="delete-title" className="text-lg font-semibold">
              Delete “{pendingDelete.description}”?
            </h2>
            <p className="muted-note mt-3">
              This removes the expense from balances and spending reports. The deletion stays in
              group activity.
            </p>
            <div className="form-actions mt-6">
              <Button variant="outline" onClick={() => setPendingDelete(null)}>
                Keep expense
              </Button>
              <Button
                variant="destructive"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
              >
                Delete expense
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
function ChartIcon() {
  return <ArrowUpRight size={16} />;
}
function CategoryPanel({ data }: { data: WorkspaceData | null }) {
  const rows = Object.entries(
    (data?.expenses ?? []).reduce<Record<string, number>>(
      (a, e) => ({ ...a, [e.category]: (a[e.category] ?? 0) + e.amount_paise }),
      {},
    ),
  ).sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((s, r) => s + r[1], 0);
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2>Spending by category</h2>
          <p>All shared expenses, in perspective</p>
        </div>
      </div>
      {rows.map(([category, amount]) => (
        <div key={category}>
          <div className="category-row">
            <span>{category}</span>
            <strong className="text-xs">{money(amount)}</strong>
            <small className="text-[9px] text-muted-foreground">
              {Math.round((amount / total) * 100)}%
            </small>
          </div>
          <div className="category-bar">
            <div style={{ width: `${(amount / total) * 100}%` }} />
          </div>
        </div>
      ))}
      {!rows.length && (
        <div className="empty-large">
          <div className="empty-icon">
            <ShoppingBag size={22} />
          </div>
          <h2>Every category has a story.</h2>
          <p>
            As you add expenses, see where
            <br />
            your shared spending goes.
          </p>
        </div>
      )}
    </div>
  );
}
function Invitations({ data, groupId }: { data: WorkspaceData; groupId: string }) {
  const query = useQueryClient();
  const mutation = useMutation({
    mutationFn: (id: string) => workspaceAction("revoke_invite", { id, group_id: groupId }),
    onSuccess: () => {
      query.invalidateQueries({ queryKey: ["workspace"] });
      toast.success("Invitation revoked.");
    },
    onError: (e) => toast.error(e.message),
  });
  const invitations = data.invitations.filter((i) => i.group_id === groupId);
  return (
    <div className="panel mt-6">
      <div className="panel-header">
        <h2>Invitation history</h2>
      </div>
      {invitations.length ? (
        invitations.map((i) => (
          <div className="balance-row" key={i.id}>
            <div>
              <strong>{i.email}</strong>
              <p>
                {i.accepted_by
                  ? "Accepted"
                  : i.revoked
                    ? "Revoked"
                    : new Date(i.expires_at) < new Date()
                      ? "Expired"
                      : "Pending · expires " + new Date(i.expires_at).toLocaleDateString("en-IN")}
              </p>
            </div>
            {!i.revoked && !i.accepted_by && (
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        `${window.location.origin}/invite/${i.token}`,
                      );
                      toast.success("Private invitation link copied.");
                    } catch {
                      toast.error("Could not copy the link.");
                    }
                  }}
                >
                  <Link2 />
                  Copy link
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate(i.id)}
                >
                  Revoke
                </Button>
              </div>
            )}
          </div>
        ))
      ) : (
        <div className="table-empty">
          <strong>Bring your people along.</strong>
          <p>Invitation links you create will appear here.</p>
        </div>
      )}
    </div>
  );
}
function ProfileSettings({ data }: { data: WorkspaceData }) {
  const profile = data.profiles.find((p) => p.id === data.user.id);
  const [name, setName] = useState(profile?.display_name ?? "");
  const [avatar, setAvatar] = useState(profile?.avatar_url ?? "");
  const [notifications, setNotifications] = useState(profile?.notifications_enabled ?? true);
  const [password, setPassword] = useState("");
  const [current, setCurrent] = useState("");
  const query = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error("Enter your display name.");
      if (avatar && !avatar.startsWith("https://"))
        throw new Error("Avatar must be a secure image URL.");
      const { error } = await supabase
        .from("profiles")
        .update({
          display_name: name.trim(),
          avatar_url: avatar || null,
          notifications_enabled: notifications,
        })
        .eq("id", data.user.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      query.invalidateQueries({ queryKey: ["workspace"] });
      toast.success("Profile saved.");
    },
    onError: (e) => toast.error(e.message),
  });
  const passwordMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.updateUser({ password, current_password: current });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setPassword("");
      setCurrent("");
      toast.success("Password updated.");
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className="form-stack">
      <div className="panel settings-panel">
        <h2 className="mb-6 text-lg font-semibold">Your profile</h2>
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <label className="field">
            Display name
            <input
              className="field-input"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            Email
            <input className="field-input" readOnly value={data.user.email ?? ""} />
            <span className="muted-note">
              Your sign-in email is private and not included in group profiles.
            </span>
          </label>
          <label className="field">
            Avatar image URL (optional)
            <input
              type="url"
              className="field-input"
              value={avatar}
              onChange={(e) => setAvatar(e.target.value)}
              placeholder="https://..."
            />
            <span className="muted-note">
              Use a link you have permission to share with your group members.
            </span>
          </label>
          <label className="field">
            Currency
            <input className="field-input" readOnly value="Indian rupee · INR (₹)" />
            <span className="muted-note">
              All expenses are recorded in INR so balances stay consistent.
            </span>
          </label>
          <label className="split-row">
            <input
              type="checkbox"
              checked={notifications}
              onChange={(e) => setNotifications(e.target.checked)}
            />
            <span>Automatically refresh my workspace when group activity changes</span>
          </label>
          <Button className="justify-self-end" disabled={mutation.isPending}>
            Save profile
          </Button>
        </form>
      </div>
      <div className="panel settings-panel">
        <h2 className="mb-6 text-lg font-semibold">Change your password</h2>
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            passwordMutation.mutate();
          }}
        >
          <label className="field">
            Current password
            <input
              className="field-input"
              type="password"
              autoComplete="current-password"
              required
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </label>
          <label className="field">
            New password
            <input
              className="field-input"
              type="password"
              minLength={8}
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <Button className="justify-self-end" disabled={passwordMutation.isPending}>
            Update password
          </Button>
        </form>
      </div>
    </div>
  );
}
