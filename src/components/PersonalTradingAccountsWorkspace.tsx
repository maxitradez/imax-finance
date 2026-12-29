import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Plus, TrendingDown, TrendingUp, Wallet, Archive, RotateCcw } from "lucide-react";

type TradingAccount = { id: string; name: string; institution: string | null; currency: string; opening_balance: number; is_active: boolean; };
type CashAccount = { id: string; name: string; currency: string; is_active: boolean; account_type: string; };
type Movement = { id: string; account_id: string; related_account_id: string | null; transaction_type: string; amount: number; currency: string; related_amount: number | null; related_currency: string | null; exchange_rate: number | null; transaction_date: string; description: string; };
type Adjustment = { id: string; account_id: string; adjustment_type: "profit" | "loss"; amount: number; adjustment_date: string; description: string; };
type Kind = "deposit" | "withdrawal" | "profit" | "loss";
const fmt = (amount: number, currency: string) => new Intl.NumberFormat("en-KE", { style: "currency", currency: currency.trim(), maximumFractionDigits: 2 }).format(amount);
const today = new Date().toISOString().slice(0, 10);

export function PersonalTradingAccountsWorkspace() {
  const [accounts, setAccounts] = useState<TradingAccount[]>([]);
  const [cashAccounts, setCashAccounts] = useState<CashAccount[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [showMovementForm, setShowMovementForm] = useState(false);
  const [accountForm, setAccountForm] = useState({ name: "", institution: "", currency: "KES" });
  const [form, setForm] = useState({ kind: "deposit" as Kind, accountId: "", cashAccountId: "", amount: "", destinationAmount: "", date: today, description: "" });

  const load = useCallback(async () => {
    if (!supabase) { setError("Database connection is not configured."); setLoading(false); return; }
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) { setError(authError?.message || "Please sign in again."); setLoading(false); return; }
    const [a, c, t, p] = await Promise.all([
      supabase.from("accounts").select("id,name,institution,currency,opening_balance,is_active").eq("user_id", user.id).eq("account_type", "trading").order("created_at", { ascending: true }),
      supabase.from("accounts").select("id,name,currency,is_active,account_type").eq("user_id", user.id).eq("is_active", true).neq("account_type", "trading").order("name"),
      supabase.from("transactions").select("id,account_id,related_account_id,transaction_type,amount,currency,related_amount,related_currency,exchange_rate,transaction_date,description").eq("user_id", user.id).eq("transaction_type", "transfer").order("transaction_date", { ascending: false }),
      supabase.from("trading_adjustments").select("id,account_id,adjustment_type,amount,adjustment_date,description").eq("user_id", user.id).order("adjustment_date", { ascending: false })
    ]);
    const issue = a.error || c.error || t.error || p.error;
    if (issue) { setError(issue.message); setLoading(false); return; }
    setAccounts((a.data || []).map((x: any) => ({ ...x, opening_balance: Number(x.opening_balance) })));
    setCashAccounts((c.data || []) as CashAccount[]);
    setMovements((t.data || []).map((x: any) => ({ ...x, amount: Number(x.amount) })));
    setAdjustments((p.data || []).map((x: any) => ({ ...x, amount: Number(x.amount) })));
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const balance = (account: TradingAccount) => account.opening_balance
    + movements.reduce((sum, m) => sum + (m.account_id === account.id ? -m.amount : m.related_account_id === account.id ? Number(m.related_amount ?? m.amount) : 0), 0)
    + adjustments.filter(x => x.account_id === account.id).reduce((sum, x) => sum + (x.adjustment_type === "profit" ? x.amount : -x.amount), 0);
  const activeAccounts = accounts.filter(a => a.is_active);
  const visibleAccounts = accounts.filter(a => showArchived ? !a.is_active : a.is_active);
  const totals = useMemo(() => activeAccounts.reduce((acc, a) => { acc[a.currency] = (acc[a.currency] || 0) + balance(a); return acc; }, {} as Record<string, number>), [accounts, movements, adjustments, showArchived]);

  const createAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !accountForm.name.trim() || !accountForm.institution.trim()) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      if (accounts.some(a => a.is_active && a.name.toLowerCase() === accountForm.name.trim().toLowerCase())) throw new Error("A trading account with this name already exists.");
      const { error: insertError } = await supabase.from("accounts").insert({ user_id: user.id, name: accountForm.name.trim(), account_type: "trading", institution: accountForm.institution.trim(), currency: accountForm.currency, opening_balance: 0 });
      if (insertError) throw insertError;
      setSuccess("Trading account created. Fund it with a deposit to record its opening capital.");
      setShowAccountForm(false); setAccountForm({ name: "", institution: "", currency: "KES" }); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create the trading account."); }
    finally { setSaving(false); }
  };

  const saveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount);
    const account = accounts.find(a => a.id === form.accountId && a.is_active);
    const cash = cashAccounts.find(a => a.id === form.cashAccountId && a.is_active);
    const isTransfer = form.kind === "deposit" || form.kind === "withdrawal";
    const sourceCurrency = isTransfer ? (form.kind === "deposit" ? cash?.currency.trim() : account?.currency.trim()) : undefined;
    const destinationCurrency = isTransfer ? (form.kind === "deposit" ? account?.currency.trim() : cash?.currency.trim()) : undefined;
    const destinationAmount = !isTransfer || sourceCurrency === destinationCurrency ? amount : Number(form.destinationAmount);
    if (!supabase || !account || !Number.isFinite(amount) || amount <= 0 || !form.description.trim()) return;
    if (isTransfer && (!cash || !sourceCurrency || !destinationCurrency || !Number.isFinite(destinationAmount) || destinationAmount <= 0)) { setError("Choose a valid cash account and enter the amount received in the destination currency."); return; }
    setSaving(true); setError(""); setSuccess("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      if (form.kind === "deposit" || form.kind === "withdrawal") {
        const source = form.kind === "deposit" ? cash! : account;
        const destination = form.kind === "deposit" ? account : cash!;
        const { error: insertError } = await supabase.from("transactions").insert({
          user_id: user.id, account_id: source.id, related_account_id: destination.id,
          transfer_group_id: crypto.randomUUID(), category_id: null, transaction_type: "transfer",
          amount, currency: sourceCurrency!, related_amount: destinationAmount, related_currency: destinationCurrency!,
          exchange_rate: destinationAmount / amount, transaction_date: form.date,
          description: form.description.trim()
        });
        if (insertError) throw insertError;
      } else {
        const { error: insertError } = await supabase.from("trading_adjustments").insert({
          user_id: user.id, account_id: account.id, adjustment_type: form.kind,
          amount, adjustment_date: form.date, description: form.description.trim()
        });
        if (insertError) throw insertError;
      }
      setSuccess("Movement saved successfully. The trading balance has been updated.");
      setShowMovementForm(false);
      setForm({ kind: "deposit", accountId: account.id, cashAccountId: "", amount: "", destinationAmount: "", date: today, description: "" });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save this movement."); }
    finally { setSaving(false); }
  };

  const toggleArchive = async (account: TradingAccount) => {
    if (!supabase || saving) return;
    setSaving(true); setError(""); setSuccess("");
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) { setError(authError?.message || "Please sign in again."); setSaving(false); return; }
    const { error: updateError } = await supabase.from("accounts").update({ is_active: !account.is_active }).eq("user_id", user.id).eq("id", account.id);
    if (updateError) setError(updateError.message);
    else { setSuccess(account.is_active ? "Trading account archived. History and balance are preserved." : "Trading account reactivated."); await load(); }
    setSaving(false);
  };

  const history = [
    ...movements.filter(m => accounts.some(a => a.id === m.account_id || a.id === m.related_account_id)).map(m => {
      const from = accounts.find(a => a.id === m.account_id), to = accounts.find(a => a.id === m.related_account_id);
      const deposit = !!to && to.id !== from?.id;
      return { id: m.id, date: m.transaction_date, label: m.description, detail: deposit ? "Deposit" : "Withdrawal", amount: deposit ? Number(m.related_amount ?? m.amount) : m.amount, currency: deposit ? (m.related_currency || to?.currency || m.currency) : m.currency, kind: deposit ? "deposit" as Kind : "withdrawal" as Kind };
    }),
    ...adjustments.map(a => ({ id: a.id, date: a.adjustment_date, label: a.description, detail: a.adjustment_type === "profit" ? "Trading profit" : "Trading loss", amount: a.amount, currency: accounts.find(x => x.id === a.account_id)?.currency || "KES", kind: a.adjustment_type }))
  ].sort((a, b) => b.date.localeCompare(a.date));

  if (loading) return <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-8 text-sm text-slate-400">Loading personal trading accounts…</div>;

  return <section className="space-y-5">
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3"><div><div className="text-[11px] uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Broker capital</div><h2 className="text-2xl font-semibold mt-2">Personal trading accounts</h2><p className="text-sm text-slate-500 mt-2">Track deposits, withdrawals and trading profit or loss. Individual trades stay in PIPBOOK.</p></div><div className="flex gap-2"><button onClick={() => setShowArchived(v => !v)} className="rounded-xl border border-white/[0.1] px-4 py-2.5 text-xs font-semibold text-slate-300">{showArchived ? "Active accounts" : "Archived accounts"}</button><button onClick={() => setShowAccountForm(true)} className="bg-amber-400 text-[#17130b] rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2"><Plus size={15}/> Add broker</button></div></div>
    {error && <div className="rounded-xl border border-rose-400/20 bg-rose-400/5 px-4 py-3 text-xs text-rose-300">{error}</div>}{success && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-xs text-emerald-300">{success}</div>}
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Active brokers</div><div className="text-2xl font-semibold mt-2">{activeAccounts.length}</div></div>{Object.entries(totals).slice(0,2).map(([currency, amount]) => <div key={currency} className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Trading balance · {currency}</div><div className="text-xl font-semibold mt-2 tabular-nums">{fmt(amount, currency)}</div></div>)}</div>
    {visibleAccounts.length === 0 ? <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-10 text-center"><Wallet size={24} className="mx-auto text-slate-500"/><p className="text-sm text-slate-300 mt-3">{showArchived ? "No archived trading accounts" : "No personal trading accounts yet"}</p><p className="text-xs text-slate-500 mt-1">Add a broker account to start tracking your capital.</p></div> : <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{visibleAccounts.map(a => <article key={a.id} className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="flex items-start justify-between gap-3"><div><div className="text-sm font-semibold">{a.name}</div><div className="text-[10px] text-slate-500 mt-1">{a.institution || "Broker"} · {a.currency}</div></div><span className={`rounded-full px-2.5 py-1 text-[9px] ${a.is_active ? "bg-emerald-400/10 text-emerald-300" : "bg-slate-500/15 text-slate-400"}`}>{a.is_active ? "Active" : "Archived"}</span></div><div className="text-2xl font-semibold tabular-nums mt-6">{fmt(balance(a), a.currency)}</div><div className="text-[10px] text-slate-500 mt-1">Current broker balance</div><div className="flex flex-wrap gap-2 mt-5"><button disabled={!a.is_active} onClick={() => { setForm(f => ({ ...f, accountId: a.id, kind: "deposit", cashAccountId: "" })); setShowMovementForm(true); }} className="rounded-lg bg-emerald-400/10 text-emerald-300 px-3 py-2 text-[11px] font-semibold disabled:opacity-40">Deposit / Withdraw</button><button disabled={!a.is_active} onClick={() => { setForm(f => ({ ...f, accountId: a.id, kind: "profit" })); setShowMovementForm(true); }} className="rounded-lg bg-white/[0.05] text-slate-300 px-3 py-2 text-[11px] font-semibold disabled:opacity-40">Record P/L</button><button disabled={saving} onClick={() => void toggleArchive(a)} className="ml-auto rounded-lg border border-white/[0.1] px-3 py-2 text-[11px] text-slate-400">{a.is_active ? <><Archive size={12} className="inline mr-1"/>Archive</> : <><RotateCcw size={12} className="inline mr-1"/>Reactivate</>}</button></div></article>)}</div>}
    <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6"><h3 className="font-semibold text-sm">Trading capital history</h3><p className="text-xs text-slate-500 mt-1">Deposits and withdrawals are transfers. Profit and loss adjust broker equity without entering personal income or expense reports.</p>{history.length ? <div className="mt-4 divide-y divide-white/[0.05]">{history.map(h => <div key={h.id} className="flex items-center gap-3 py-3"><div className={`w-9 h-9 rounded-xl flex items-center justify-center ${h.kind === "deposit" || h.kind === "profit" ? "bg-emerald-400/10 text-emerald-300" : "bg-rose-400/10 text-rose-300"}`}>{h.kind === "deposit" ? <ArrowDownLeft size={16}/> : h.kind === "withdrawal" ? <ArrowUpRight size={16}/> : h.kind === "profit" ? <TrendingUp size={16}/> : <TrendingDown size={16}/>}</div><div className="min-w-0 flex-1"><div className="text-xs font-medium truncate">{h.label}</div><div className="text-[10px] text-slate-500 mt-1">{h.detail} · {h.date}</div></div><div className={`text-xs font-semibold tabular-nums ${h.kind === "deposit" || h.kind === "profit" ? "text-emerald-300" : "text-rose-300"}`}>{h.kind === "deposit" || h.kind === "profit" ? "+" : "−"}{fmt(h.amount, h.currency)}</div></div>)}</div> : <div className="py-8 text-center text-xs text-slate-500">No trading capital movements recorded yet.</div>}</div>
    {showAccountForm && <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"><form onSubmit={createAccount} className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#101a2a] p-5"><h3 className="font-semibold text-lg">Add broker account</h3><label className="block text-xs text-slate-400 mt-4">Account name<input required value={accountForm.name} onChange={e => setAccountForm(f => ({...f,name:e.target.value}))} placeholder="e.g. Exness Personal" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label><label className="block text-xs text-slate-400 mt-4">Broker / institution<input required value={accountForm.institution} onChange={e => setAccountForm(f => ({...f,institution:e.target.value}))} placeholder="e.g. Exness" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label><label className="block text-xs text-slate-400 mt-4">Currency<select value={accountForm.currency} onChange={e => setAccountForm(f => ({...f,currency:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"><option>KES</option><option>USD</option><option>EUR</option><option>GBP</option></select></label><p className="text-[10px] text-slate-500 mt-3">New broker accounts start at zero. Record a deposit to introduce capital and preserve its source history.</p><div className="flex gap-3 mt-5"><button type="button" onClick={() => setShowAccountForm(false)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs">Cancel</button><button disabled={saving} className="flex-1 rounded-xl bg-amber-400 text-[#17130b] py-3 text-xs font-bold">{saving ? "Saving…" : "Create broker"}</button></div></form></div>}
    {showMovementForm && <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto"><form onSubmit={saveMovement} className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#101a2a] p-5"><h3 className="font-semibold text-lg">Record trading movement</h3><label className="block text-xs text-slate-400 mt-4">Movement type<select value={form.kind} onChange={e => setForm(f => ({...f,kind:e.target.value as Kind,cashAccountId:""}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"><option value="deposit">Deposit</option><option value="withdrawal">Withdrawal</option><option value="profit">Trading profit</option><option value="loss">Trading loss</option></select></label><label className="block text-xs text-slate-400 mt-4">Trading account<select required value={form.accountId} onChange={e => setForm(f => ({...f,accountId:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm">{activeAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>{(form.kind === "deposit" || form.kind === "withdrawal") && <label className="block text-xs text-slate-400 mt-4">{form.kind === "deposit" ? "From account" : "To account"}<select required value={form.cashAccountId} onChange={e => setForm(f => ({...f,cashAccountId:e.target.value,destinationAmount:""}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"><option value="">Choose account</option>{cashAccounts.map(a => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select></label>}<label className="block text-xs text-slate-400 mt-4">Amount sent ({(form.kind === "deposit" ? cashAccounts.find(a => a.id === form.cashAccountId)?.currency : accounts.find(a => a.id === form.accountId)?.currency) || "—"})<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e => setForm(f => ({...f,amount:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" placeholder="0.00"/></label>{(form.kind === "deposit" || form.kind === "withdrawal") && (form.kind === "deposit" ? cashAccounts.find(a => a.id === form.cashAccountId)?.currency : accounts.find(a => a.id === form.accountId)?.currency) !== (form.kind === "deposit" ? accounts.find(a => a.id === form.accountId)?.currency : cashAccounts.find(a => a.id === form.cashAccountId)?.currency) && <label className="block text-xs text-slate-400 mt-4">Amount received ({(form.kind === "deposit" ? accounts.find(a => a.id === form.accountId)?.currency : cashAccounts.find(a => a.id === form.cashAccountId)?.currency) || "—"})<input required type="number" min="0.01" step="0.01" value={form.destinationAmount} onChange={e => setForm(f => ({...f,destinationAmount:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" placeholder="0.00"/></label>}{(form.kind === "deposit" || form.kind === "withdrawal") && <p className="text-[10px] text-slate-500 mt-2">The transfer records both sides in their original currencies. Exchange rate is calculated from the sent and received amounts.</p>}<label className="block text-xs text-slate-400 mt-4">Description<input required value={form.description} onChange={e => setForm(f => ({...f,description:e.target.value}))} placeholder="e.g. Broker funding / weekly trading result" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label><label className="block text-xs text-slate-400 mt-4">Date<input required type="date" value={form.date} onChange={e => setForm(f => ({...f,date:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label><div className="flex gap-3 mt-5"><button type="button" onClick={() => setShowMovementForm(false)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs">Cancel</button><button disabled={saving} className="flex-1 rounded-xl bg-amber-400 text-[#17130b] py-3 text-xs font-bold">{saving ? "Saving…" : "Save movement"}</button></div></form></div>}
  </section>;
}
