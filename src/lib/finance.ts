export type SplitMethod = "equal" | "exact" | "percentage" | "shares";
export type Transfer = { from_user: string; to_user: string; amount_paise: number };
export function toPaise(value: string): number {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim()))
    throw new Error("Enter an amount with up to two decimal places.");
  const [whole = "0", fraction = ""] = value.trim().split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount) || amount > 1_000_000_000_000)
    throw new Error("Amount is too large.");
  return amount;
}
export function allocate(
  amount: number,
  method: SplitMethod,
  participants: { user_id: string; value: number }[],
) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || !participants.length)
    throw new Error("Enter an amount and select participants.");
  if (new Set(participants.map((p) => p.user_id)).size !== participants.length)
    throw new Error("Duplicate participants.");
  if (participants.some((p) => !Number.isSafeInteger(p.value) || p.value < 0))
    throw new Error("Invalid split values.");
  const sorted = [...participants].sort((a, b) => a.user_id.localeCompare(b.user_id));
  const total = sorted.reduce((s, p) => s + (method === "equal" ? 1 : p.value), 0);
  if (
    !total ||
    (method === "exact" && total !== amount) ||
    (method === "percentage" && total !== 10000)
  )
    throw new Error("Exact amounts must match the total; percentages must add up to 100%.");
  let cumulative = 0n;
  return sorted.map((p) => {
    const weight = BigInt(method === "equal" ? 1 : p.value);
    const before = cumulative;
    cumulative += weight;
    return {
      user_id: p.user_id,
      amount_paise:
        method === "exact"
          ? p.value
          : Number(
              (BigInt(amount) * cumulative) / BigInt(total) -
                (BigInt(amount) * before) / BigInt(total),
            ),
    };
  });
}
export function simplify(balances: { user_id: string; balance_paise: number }[]): Transfer[] {
  if (balances.reduce((s, b) => s + b.balance_paise, 0) !== 0)
    throw new Error("Balances must sum to zero.");
  if (balances.some((b) => !Number.isSafeInteger(b.balance_paise)))
    throw new Error("Balances must use integer paise.");
  const working = balances.map((b) => ({ ...b }));
  const result: Transfer[] = [];
  for (;;) {
    const debtors = working
      .filter((b) => b.balance_paise < 0)
      .sort((a, b) => a.balance_paise - b.balance_paise || a.user_id.localeCompare(b.user_id));
    const creditors = working
      .filter((b) => b.balance_paise > 0)
      .sort((a, b) => b.balance_paise - a.balance_paise || a.user_id.localeCompare(b.user_id));
    const debtor = debtors[0];
    const creditor = creditors[0];
    if (!debtor || !creditor) break;
    const amount = Math.min(-debtor.balance_paise, creditor.balance_paise);
    result.push({ from_user: debtor.user_id, to_user: creditor.user_id, amount_paise: amount });
    debtor.balance_paise += amount;
    creditor.balance_paise -= amount;
  }
  return result;
}
export const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(paise / 100);
