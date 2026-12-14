import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import type { Transfer } from "./finance";
export type Row<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type WorkspaceData = {
  user: { id: string; email?: string };
  profiles: Row<"profiles">[];
  groups: Row<"groups">[];
  members: Row<"group_members">[];
  expenses: Row<"expenses">[];
  splits: Row<"expense_splits">[];
  settlements: Row<"settlements">[];
  activity: Row<"activity">[];
  invitations: Row<"invitations">[];
  balances: { group_id: string; user_id: string; balance_paise: number }[];
  transfers: (Transfer & { group_id: string })[];
};
async function allRows<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; offset < 20000; offset += 500) {
    const result = await page(offset, offset + 499);
    if (result.error) throw new Error(result.error.message);
    const batch = result.data ?? [];
    rows.push(...batch);
    if (batch.length < 500) return rows;
  }
  throw new Error(
    "This workspace exceeds the current report limit. No incomplete financial totals are shown.",
  );
}
export const workspaceQuery = () =>
  queryOptions({
    queryKey: ["workspace"],
    staleTime: 10_000,
    queryFn: async (): Promise<WorkspaceData> => {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user) throw new Error("Please sign in again.");
      const [profiles, groups, members, expenses, splits, settlements, activity, invitations] =
        await Promise.all([
          allRows((from, to) => supabase.from("profiles").select("*").order("id").range(from, to)),
          allRows((from, to) =>
            supabase
              .from("groups")
              .select("*")
              .order("created_at", { ascending: false })
              .order("id")
              .range(from, to),
          ),
          allRows((from, to) =>
            supabase
              .from("group_members")
              .select("*")
              .order("group_id")
              .order("user_id")
              .range(from, to),
          ),
          allRows((from, to) =>
            supabase
              .from("expenses")
              .select("*")
              .eq("deleted", false)
              .order("created_at", { ascending: false })
              .order("id")
              .range(from, to),
          ),
          allRows((from, to) =>
            supabase
              .from("expense_splits")
              .select("*")
              .order("expense_id")
              .order("user_id")
              .range(from, to),
          ),
          allRows((from, to) =>
            supabase
              .from("settlements")
              .select("*")
              .order("created_at", { ascending: false })
              .order("id")
              .range(from, to),
          ),
          supabase
            .from("activity")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(100)
            .then((r) => {
              if (r.error) throw new Error(r.error.message);
              return r.data ?? [];
            }),
          allRows((from, to) =>
            supabase
              .from("invitations")
              .select("*")
              .order("created_at", { ascending: false })
              .order("id")
              .range(from, to),
          ),
        ]);
      const computed = await Promise.all(
        groups.map(async (group) => {
          const [b, t] = await Promise.all([
            supabase.rpc("group_balances", { p_group: group.id }),
            supabase.rpc("simplify_debts", { p_group: group.id }),
          ]);
          if (b.error || t.error) throw new Error(b.error?.message ?? t.error?.message);
          return {
            balances: (b.data ?? []).map((row) => ({ ...row, group_id: group.id })),
            transfers: ((t.data as Transfer[]) ?? []).map((row) => ({
              ...row,
              group_id: group.id,
            })),
          };
        }),
      );
      return {
        user: { id: user.id, ...(user.email ? { email: user.email } : {}) },
        profiles,
        groups,
        members,
        expenses,
        splits,
        settlements,
        activity,
        invitations,
        balances: computed.flatMap((c) => c.balances),
        transfers: computed.flatMap((c) => c.transfers),
      };
    },
  });
export async function workspaceAction(action: string, data: Json) {
  const result = await supabase.rpc("workspace_action", { p_action: action, p_data: data });
  if (result.error) throw new Error(result.error.message);
  return result.data as { id?: string; token?: string };
}
export function routeHead(title: string) {
  const description =
    "Shared expenses. Clear balances. Less awkwardness. SplitSmart makes managing money together feel effortless.";
  return {
    meta: [
      { title: `${title} · SplitSmart` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} · SplitSmart` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}
