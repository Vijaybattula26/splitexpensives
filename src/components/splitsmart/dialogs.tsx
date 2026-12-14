import { useState, useRef, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Copy, Paperclip, Check, Loader2, ArrowRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { workspaceAction, type WorkspaceData, type Row } from "@/lib/workspace";
import { allocate, toPaise, money, type SplitMethod, type Transfer } from "@/lib/finance";
export type Modal =
  | { type: "group" }
  | { type: "expense"; groupId?: string; expense?: Row<"expenses"> }
  | { type: "invite"; groupId: string }
  | { type: "settle"; transfer: Transfer & { group_id: string } }
  | { type: "manage"; groupId: string }
  | null;
export const categories = [
  "Food & drinks",
  "Groceries",
  "Travel",
  "Home",
  "Entertainment",
  "Shopping",
  "Utilities",
  "Other",
];
export function WorkspaceDialog({
  modal,
  data,
  onClose,
}: {
  modal: Modal;
  data: WorkspaceData;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={!!modal}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="modal-body">
        {modal?.type === "group" ? (
          <GroupForm close={onClose} />
        ) : modal?.type === "expense" ? (
          <ExpenseForm data={data} modal={modal} close={onClose} />
        ) : modal?.type === "invite" ? (
          <InviteForm groupId={modal.groupId} close={onClose} />
        ) : modal?.type === "settle" ? (
          <SettleForm data={data} transfer={modal.transfer} close={onClose} />
        ) : modal?.type === "manage" ? (
          <ManageForm data={data} groupId={modal.groupId} close={onClose} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
function useAction(close: () => void) {
  const query = useQueryClient();
  return useMutation({
    mutationFn: ({
      action,
      data,
    }: {
      action: string;
      data: Parameters<typeof workspaceAction>[1];
    }) => workspaceAction(action, data),
    onSuccess: () => {
      query.invalidateQueries({ queryKey: ["workspace"] });
      close();
    },
    onError: (e) => toast.error(e.message),
  });
}
function GroupForm({ close }: { close: () => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState("Trip");
  const navigate = useNavigate();
  const query = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => workspaceAction("create_group", { name, description, kind }),
    onSuccess: (r) => {
      query.invalidateQueries({ queryKey: ["workspace"] });
      close();
      toast.success("Your group is ready. Invite the people sharing it.");
      if (r.id) navigate({ to: "/groups/$groupId", params: { groupId: r.id } });
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <DialogHeader>
        <DialogTitle>A new group, a fresh start.</DialogTitle>
        <DialogDescription>
          Bring your shared expenses together. Every group uses Indian rupees (₹).
        </DialogDescription>
      </DialogHeader>
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <label className="field">
          Group name
          <input
            className="field-input"
            required
            maxLength={80}
            placeholder="e.g. A weekend away"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="field">
          Group type
          <select className="field-input" value={kind} onChange={(e) => setKind(e.target.value)}>
            {["Trip", "Home", "Couple", "Friends", "Other"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label className="field">
          A little context (optional)
          <textarea
            className="field-input"
            maxLength={500}
            rows={3}
            placeholder="What are you sharing?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <div className="form-actions">
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <Check />} Create group
          </Button>
        </div>
      </form>
    </>
  );
}
function ExpenseForm({
  data,
  modal,
  close,
}: {
  data: WorkspaceData;
  modal: NonNullable<Extract<Modal, { type: "expense" }>>;
  close: () => void;
}) {
  const expense = modal.expense;
  const [groupId, setGroupId] = useState(
    expense?.group_id ?? modal.groupId ?? data.groups.find((g) => !g.archived)?.id ?? "",
  );
  const [description, setDescription] = useState(expense?.description ?? "");
  const [amount, setAmount] = useState(expense ? (expense.amount_paise / 100).toFixed(2) : "");
  const [payer, setPayer] = useState(expense?.paid_by ?? data.user.id);
  const [category, setCategory] = useState(expense?.category ?? "Food & drinks");
  const [method, setMethod] = useState<SplitMethod>(expense ? "exact" : "equal");
  const [date, setDate] = useState(expense?.expense_date ?? new Date().toISOString().slice(0, 10));
  const existing = data.splits.filter((s) => s.expense_id === expense?.id);
  const [selected, setSelected] = useState<string[]>(
    expense
      ? existing.map((s) => s.user_id)
      : data.members.filter((m) => m.group_id === groupId).map((m) => m.user_id),
  );
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(existing.map((s) => [s.user_id, (s.amount_paise / 100).toFixed(2)])),
  );
  const [receipt, setReceipt] = useState<File | null>(null);
  const [error, setError] = useState("");
  const id = useRef(expense?.id ?? "");
  const receiptPath = useRef(expense?.receipt_path ?? null);
  const query = useQueryClient();
  const members = data.members.filter((m) => m.group_id === groupId);
  const name = (id: string) => data.profiles.find((p) => p.id === id)?.display_name ?? "Member";
  function participants() {
    return selected.map((user_id) => ({
      user_id,
      value:
        method === "equal"
          ? 1
          : method === "shares"
            ? Number(values[user_id] ?? "1")
            : toPaise(values[user_id] ?? "0"),
    }));
  }
  let preview: { user_id: string; amount_paise: number }[] = [];
  let previewError = "";
  try {
    if (amount) preview = allocate(toPaise(amount), method, participants());
  } catch (e) {
    previewError = e instanceof Error ? e.message : "Check the split.";
  }
  const mutation = useMutation({
    mutationFn: async () => {
      const amount_paise = toPaise(amount);
      const splits = participants();
      allocate(amount_paise, method, splits);
      if (!id.current) id.current = crypto.randomUUID();
      if (receipt) {
        if (receipt.size > 10 * 1024 * 1024) throw new Error("Receipts must be under 10 MB.");
        const path = `${groupId}/${data.user.id}/${id.current}-${crypto.randomUUID()}.${receipt.name.split(".").pop() ?? "jpg"}`;
        const { error: uploadError } = await supabase.storage
          .from("receipts")
          .upload(path, receipt);
        if (uploadError) throw new Error(uploadError.message);
        receiptPath.current = path;
      }
      return workspaceAction("save_expense", {
        id: id.current,
        group_id: groupId,
        description,
        amount_paise,
        paid_by: payer,
        category,
        split_method: method,
        expense_date: date,
        receipt_path: receiptPath.current,
        splits,
      });
    },
    onSuccess: () => {
      query.invalidateQueries({ queryKey: ["workspace"] });
      toast.success(
        expense
          ? "Expense updated. Balances recalculated."
          : "Expense added. Everyone’s share is accounted for.",
      );
      close();
    },
    onError: (e) => setError(e.message),
  });
  function changeGroup(gid: string) {
    setGroupId(gid);
    setSelected(data.members.filter((m) => m.group_id === gid).map((m) => m.user_id));
    setPayer(data.user.id);
    setValues({});
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{expense ? "Edit expense" : "The good times, accounted for."}</DialogTitle>
        <DialogDescription>
          {expense
            ? "Existing shares start in exact mode, so nothing changes until you edit them."
            : "Add an expense. We’ll take care of the split."}
        </DialogDescription>
      </DialogHeader>
      {!data.groups.some((g) => !g.archived) ? (
        <div className="empty-large">
          <p>Create a group before adding your first expense.</p>
          <Button onClick={close}>Got it</Button>
        </div>
      ) : (
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            mutation.mutate();
          }}
        >
          <label className="field">
            Description
            <input
              className="field-input"
              required
              maxLength={200}
              placeholder="What was it for?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="form-grid">
            <label className="field">
              Amount (₹)
              <input
                className="field-input"
                inputMode="decimal"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <label className="field">
              Group
              <select
                className="field-input"
                disabled={!!expense}
                value={groupId}
                onChange={(e) => changeGroup(e.target.value)}
              >
                {data.groups
                  .filter((g) => !g.archived || g.id === groupId)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              Paid by
              <select
                className="field-input"
                value={payer}
                onChange={(e) => setPayer(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {name(m.user_id)}
                    {m.user_id === data.user.id ? " (you)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Category
              <select
                className="field-input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Date
              <input
                type="date"
                className="field-input"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label className="field">
              Split method
              <select
                className="field-input"
                value={method}
                onChange={(e) => {
                  setMethod(e.target.value as SplitMethod);
                  setValues({});
                }}
              >
                <option value="equal">Equally</option>
                <option value="exact">Exact amounts</option>
                <option value="percentage">Percentages</option>
                <option value="shares">Shares</option>
              </select>
            </label>
          </div>
          <div className="field">
            Split between
            {members.map((m) => (
              <label className="split-row" key={m.user_id}>
                <input
                  type="checkbox"
                  checked={selected.includes(m.user_id)}
                  onChange={(e) =>
                    setSelected((s) =>
                      e.target.checked ? [...s, m.user_id] : s.filter((id) => id !== m.user_id),
                    )
                  }
                />
                <span>
                  {name(m.user_id)}
                  {m.user_id === data.user.id ? " (you)" : ""}
                </span>
                {method !== "equal" ? (
                  <input
                    aria-label={`Split for ${name(m.user_id)}`}
                    className="field-input"
                    inputMode="decimal"
                    placeholder={
                      method === "shares" ? "1" : method === "percentage" ? "0 %" : "₹ 0.00"
                    }
                    value={values[m.user_id] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [m.user_id]: e.target.value }))}
                    disabled={!selected.includes(m.user_id)}
                  />
                ) : (
                  <small>
                    {money(preview.find((p) => p.user_id === m.user_id)?.amount_paise ?? 0)}
                  </small>
                )}
              </label>
            ))}
            <p className="split-total">
              {previewError ||
                `${selected.length} people · ${money(preview.reduce((s, p) => s + p.amount_paise, 0))} allocated · rounding handled in paise`}
            </p>
          </div>
          <label className="field">
            <span className="flex items-center gap-2">
              <Paperclip size={13} /> Receipt (optional, private to this group)
            </span>
            <input
              aria-label="Upload receipt"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="field-input"
              onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
            />
            <span className="muted-note">
              JPG, PNG, WebP or PDF · up to 10 MB
              {expense?.receipt_path ? " · Existing receipt is retained unless replaced." : ""}
            </span>
          </label>
          {error && (
            <p role="alert" className="error-text">
              {error}
            </p>
          )}
          <div className="form-actions">
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button disabled={mutation.isPending || !!previewError || !selected.length}>
              {mutation.isPending ? <Loader2 className="animate-spin" /> : <Check />}
              {expense ? "Save changes" : "Add expense"}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
function InviteForm({ groupId, close }: { groupId: string; close: () => void }) {
  const [email, setEmail] = useState("");
  const [link, setLink] = useState("");
  const query = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => workspaceAction("invite", { group_id: groupId, email }),
    onSuccess: (r) => {
      if (r.token) setLink(`${window.location.origin}/invite/${r.token}`);
      query.invalidateQueries({ queryKey: ["workspace"] });
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <DialogHeader>
        <DialogTitle>Good company. Clear expenses.</DialogTitle>
        <DialogDescription>
          Create a private invitation for a friend. Only someone signed in with their email can
          accept it.
        </DialogDescription>
      </DialogHeader>
      {link ? (
        <div className="form-stack">
          <div className="auth-message">
            Invitation ready for {email}. Send them this link yourself; no email has been sent. It
            expires in 7 days.
          </div>
          <label className="field">
            Private invitation link
            <input className="field-input" readOnly value={link} />
          </label>
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                toast.success("Invitation link copied.");
              } catch {
                toast.error("Select and copy the invitation link.");
              }
            }}
          >
            <Copy />
            Copy invitation link
          </Button>
          <Button variant="outline" onClick={close}>
            Done
          </Button>
        </div>
      ) : (
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <label className="field">
            Friend’s email
            <input
              className="field-input"
              type="email"
              required
              placeholder="friend@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <div className="form-actions">
            <Button variant="outline" type="button" onClick={close}>
              Cancel
            </Button>
            <Button disabled={mutation.isPending}>
              Create invitation <ArrowRight />
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
function SettleForm({
  data,
  transfer,
  close,
}: {
  data: WorkspaceData;
  transfer: Transfer & { group_id: string };
  close: () => void;
}) {
  const [amount, setAmount] = useState((transfer.amount_paise / 100).toFixed(2));
  const [note, setNote] = useState("");
  const id = useRef("");
  const mutation = useAction(() => {
    toast.success("Settlement recorded. Your balances are up to date.");
    close();
  });
  const name = data.profiles.find((p) => p.id === transfer.to_user)?.display_name ?? "Member";
  return (
    <>
      <DialogHeader>
        <DialogTitle>One less thing between you.</DialogTitle>
        <DialogDescription>
          Record money you’ve already paid to {name}. This does not send or charge money.
        </DialogDescription>
      </DialogHeader>
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          try {
            const amount_paise = toPaise(amount);
            if (!id.current) id.current = crypto.randomUUID();
            mutation.mutate({
              action: "settle",
              data: {
                id: id.current,
                group_id: transfer.group_id,
                to_user: transfer.to_user,
                amount_paise,
                note,
              },
            });
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Check the amount.");
          }
        }}
      >
        <div className="auth-message">
          Outstanding: {money(transfer.amount_paise)}. You can record a partial payment.
        </div>
        <label className="field">
          Amount paid (₹)
          <input
            className="field-input"
            required
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label className="field">
          Payment note (optional)
          <input
            className="field-input"
            maxLength={200}
            placeholder="e.g. Bank transfer"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <div className="form-actions">
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button disabled={mutation.isPending}>Confirm payment recorded</Button>
        </div>
      </form>
    </>
  );
}
function ManageForm({
  data,
  groupId,
  close,
}: {
  data: WorkspaceData;
  groupId: string;
  close: () => void;
}) {
  const group = data.groups.find((g) => g.id === groupId);
  const [name, setName] = useState(group?.name ?? "");
  const [description, setDescription] = useState(group?.description ?? "");
  const [archived, setArchived] = useState(group?.archived ?? false);
  const mutation = useAction(() => {
    toast.success("Group updated.");
    close();
  });
  return (
    <>
      <DialogHeader>
        <DialogTitle>Group settings</DialogTitle>
        <DialogDescription>
          Only the group owner can change these settings. Archiving keeps the history but prevents
          new financial changes.
        </DialogDescription>
      </DialogHeader>
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate({
            action: "update_group",
            data: { group_id: groupId, name, description, archived },
          });
        }}
      >
        <label className="field">
          Group name
          <input
            className="field-input"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="field">
          Description
          <textarea
            className="field-input"
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label className="split-row">
          <input
            type="checkbox"
            checked={archived}
            onChange={(e) => setArchived(e.target.checked)}
          />
          <span>Archive group (preserve history)</span>
        </label>
        <Button disabled={mutation.isPending}>Save group settings</Button>
      </form>
    </>
  );
}
