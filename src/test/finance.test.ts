import { describe, it, expect } from "vitest";
import { allocate, toPaise, simplify } from "@/lib/finance";
describe("integer paise and split rules", () => {
  it("parses decimal amounts without floating point drift", () => {
    expect(toPaise("0.29")).toBe(29);
    expect(toPaise("123.4")).toBe(12340);
    expect(() => toPaise("1.001")).toThrow();
  });
  it("allocates rounding remainders and preserves the total", () => {
    const r = allocate(100, "equal", [
      { user_id: "a", value: 1 },
      { user_id: "b", value: 1 },
      { user_id: "c", value: 1 },
    ]);
    expect(r.map((x) => x.amount_paise)).toEqual([33, 33, 34]);
  });
  it("requires exact amounts to equal the expense", () => {
    expect(() => allocate(100, "exact", [{ user_id: "a", value: 99 }])).toThrow();
    expect(
      allocate(100, "exact", [
        { user_id: "a", value: 25 },
        { user_id: "b", value: 75 },
      ]).map((p) => p.amount_paise),
    ).toEqual([25, 75]);
  });
  it("requires 100 percent and handles fractional percentages", () => {
    expect(
      allocate(101, "percentage", [
        { user_id: "a", value: 2500 },
        { user_id: "b", value: 7500 },
      ]).map((p) => p.amount_paise),
    ).toEqual([25, 76]);
    expect(() => allocate(100, "percentage", [{ user_id: "a", value: 9900 }])).toThrow();
  });
  it("supports weighted shares", () => {
    expect(
      allocate(100, "shares", [
        { user_id: "a", value: 1 },
        { user_id: "b", value: 3 },
      ]).map((p) => p.amount_paise),
    ).toEqual([25, 75]);
  });
  it("rejects duplicate participants and invalid weights", () => {
    expect(() =>
      allocate(100, "equal", [
        { user_id: "a", value: 1 },
        { user_id: "a", value: 1 },
      ]),
    ).toThrow();
    expect(() => allocate(100, "shares", [{ user_id: "a", value: -1 }])).toThrow();
  });
});
describe("greedy debt simplification", () => {
  it("keeps historical balances unchanged and produces minimum greedy transfers", () => {
    const b = [
      { user_id: "a", balance_paise: -500 },
      { user_id: "b", balance_paise: -200 },
      { user_id: "c", balance_paise: 700 },
    ];
    expect(simplify(b)).toEqual([
      { from_user: "a", to_user: "c", amount_paise: 500 },
      { from_user: "b", to_user: "c", amount_paise: 200 },
    ]);
    expect(b[0]?.balance_paise).toBe(-500);
  });
  it("handles partial settlements", () => {
    expect(
      simplify([
        { user_id: "a", balance_paise: -250 },
        { user_id: "b", balance_paise: 250 },
      ]),
    ).toEqual([{ from_user: "a", to_user: "b", amount_paise: 250 }]);
  });
  it("ignores zero balances", () => {
    expect(simplify([{ user_id: "a", balance_paise: 0 }])).toEqual([]);
  });
  it("rejects non-zero-sum balances", () => {
    expect(() => simplify([{ user_id: "a", balance_paise: 100 }])).toThrow();
  });
});
