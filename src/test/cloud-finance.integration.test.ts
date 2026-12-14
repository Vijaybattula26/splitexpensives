import { beforeAll, describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { allocate } from "@/lib/finance";
const enabled = !!process.env["SPLITSMART_OWNER_SESSION"];
type Session = { access_token: string; user_id: string; email: string };
let owner: Session;
let member: Session;
let groupId = "";
let url = "";
let key = "";
async function request(session: Session, fn: string, data: unknown) {
  const response = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
  return { status: response.status, body: await response.json() };
}
async function action(session: Session, type: string, data: unknown) {
  return request(session, "workspace_action", { p_action: type, p_data: data });
}
describe.skipIf(!enabled)("real Cloud financial rules", () => {
  beforeAll(async () => {
    owner = JSON.parse(readFileSync(process.env["SPLITSMART_OWNER_SESSION"]!, "utf8"));
    member = JSON.parse(readFileSync(process.env["SPLITSMART_MEMBER_SESSION"]!, "utf8"));
    const env = readFileSync(".env", "utf8");
    url = env.match(/VITE_SUPABASE_URL="?([^"\n]+)/)?.[1] ?? "";
    key = env.match(/VITE_SUPABASE_PUBLISHABLE_KEY="?([^"\n]+)/)?.[1] ?? "";
    const group = await action(owner, "create_group", {
      name: "Financial rule integration check",
      kind: "Other",
    });
    expect(group.status).toBe(200);
    groupId = group.body.id;
    const invite = await action(owner, "invite", { group_id: groupId, email: member.email });
    expect(invite.status).toBe(200);
    const accepted = await action(member, "accept_invite", { token: invite.body.token });
    expect(accepted.status).toBe(200);
  });
  for (const method of ["equal", "exact", "percentage", "shares"] as const) {
    it(`allocates ${method} in integer paise and keeps group balances zero-sum`, async () => {
      const amount = 101;
      const splits = [
        {
          user_id: owner.user_id,
          value: method === "exact" ? 25 : method === "percentage" ? 2500 : 1,
        },
        {
          user_id: member.user_id,
          value: method === "exact" ? 76 : method === "percentage" ? 7500 : 3,
        },
      ];
      const id = randomUUID();
      const saved = await action(owner, "save_expense", {
        id,
        group_id: groupId,
        description: `Check ${method}`,
        amount_paise: amount,
        paid_by: owner.user_id,
        split_method: method,
        splits,
      });
      expect(saved.status).toBe(200);
      const response = await fetch(
        `${url}/rest/v1/expense_splits?expense_id=eq.${id}&select=user_id,amount_paise&order=user_id`,
        { headers: { apikey: key, Authorization: `Bearer ${owner.access_token}` } },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(allocate(amount, method, splits));
      const balances = await request(owner, "group_balances", { p_group: groupId });
      expect(balances.status).toBe(200);
      expect(
        balances.body.reduce((s: number, b: { balance_paise: number }) => s + b.balance_paise, 0),
      ).toBe(0);
    });
  }
  it("rejects invalid exact amounts and duplicate participants", async () => {
    for (const splits of [
      [{ user_id: owner.user_id, value: 99 }],
      [
        { user_id: owner.user_id, value: 50 },
        { user_id: owner.user_id, value: 50 },
      ],
    ]) {
      const r = await action(owner, "save_expense", {
        id: randomUUID(),
        group_id: groupId,
        description: "Invalid",
        amount_paise: 100,
        paid_by: owner.user_id,
        split_method: "exact",
        splits,
      });
      expect(r.status).toBeGreaterThanOrEqual(400);
    }
  });
  it("rejects percentages that do not total 100 percent", async () => {
    const r = await action(owner, "save_expense", {
      id: randomUUID(),
      group_id: groupId,
      description: "Invalid percentages",
      amount_paise: 100,
      paid_by: owner.user_id,
      split_method: "percentage",
      splits: [{ user_id: owner.user_id, value: 9900 }],
    });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });
  it("serializes concurrent expense identifiers across unrelated groups", async () => {
    const ownGroup = await action(member, "create_group", {
      name: "Concurrent identifier check",
      kind: "Other",
    });
    expect(ownGroup.status).toBe(200);
    const id = randomUUID();
    const results = await Promise.all([
      action(owner, "save_expense", {
        id,
        group_id: groupId,
        description: "Concurrent owner expense",
        amount_paise: 100,
        paid_by: owner.user_id,
        split_method: "equal",
        splits: [{ user_id: owner.user_id, value: 1 }],
      }),
      action(member, "save_expense", {
        id,
        group_id: ownGroup.body.id,
        description: "Concurrent member expense",
        amount_paise: 200,
        paid_by: member.user_id,
        split_method: "equal",
        splits: [{ user_id: member.user_id, value: 1 }],
      }),
    ]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status >= 400)).toHaveLength(1);
    if (results[0]?.status === 200)
      expect((await action(owner, "delete_expense", { id, group_id: groupId })).status).toBe(200);
  });
  it("prevents members from managing owner-only settings", async () => {
    const r = await action(member, "update_group", {
      group_id: groupId,
      name: "Unauthorized change",
    });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });
  it("rejects settlements exceeding outstanding debt and deduplicates valid payments", async () => {
    const before = await request(member, "group_balances", { p_group: groupId });
    const debt = -before.body.find((b: { user_id: string }) => b.user_id === member.user_id)
      .balance_paise;
    expect(debt).toBeGreaterThan(0);
    const tooMuch = await action(member, "settle", {
      id: randomUUID(),
      group_id: groupId,
      to_user: owner.user_id,
      amount_paise: debt + 1,
    });
    expect(tooMuch.status).toBeGreaterThanOrEqual(400);
    const id = randomUUID();
    const input = { id, group_id: groupId, to_user: owner.user_id, amount_paise: 1 };
    expect((await action(member, "settle", input)).status).toBe(200);
    expect((await action(member, "settle", input)).status).toBe(200);
    const after = await request(member, "group_balances", { p_group: groupId });
    expect(
      after.body.find((b: { user_id: string }) => b.user_id === member.user_id).balance_paise,
    ).toBe(-debt + 1);
    expect(
      after.body.reduce((s: number, b: { balance_paise: number }) => s + b.balance_paise, 0),
    ).toBe(0);
  });
  it("simplifies debts without altering historical expenses", async () => {
    const r = await request(owner, "simplify_debts", { p_group: groupId });
    expect(r.status).toBe(200);
    expect(r.body).toHaveLength(1);
    expect(r.body[0].from_user).toBe(member.user_id);
    expect(r.body[0].to_user).toBe(owner.user_id);
    const response = await fetch(
      `${url}/rest/v1/expenses?group_id=eq.${groupId}&deleted=eq.false&select=id`,
      { headers: { apikey: key, Authorization: `Bearer ${owner.access_token}` } },
    );
    expect((await response.json()).length).toBe(4);
  });
});
