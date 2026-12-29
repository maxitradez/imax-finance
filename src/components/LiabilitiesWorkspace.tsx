import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { ArrowDownLeft, ArrowUpRight, CreditCard, History, Plus, X } from "lucide-react";

type Liability = {
  id: string; name: string; creditor: string | null; liability_type: string;
  original_amount: number; outstanding_amount: number; currency: string;
  due_date: string | null; notes: string | null; is_active: boolean;
};
type Payment = { id: string; liability_id: string; amount: number; payment_date: string; note: string | null; };
const fmt = (amount: number, currency: string) => new Intl.NumberFormat("en-KE", {
  style: "currency", currency: currency.trim(), maximumFractionDigits: 2
}).format(amount);
const blankForm = { name: "", creditor: "", liability_type: "personal_loan", original_amount: "", outstanding_amount: "", currency: "KES", due_date: "", notes: "" };

export function LiabilitiesWorkspace() {
  const [items, setItems] = useState<Liability[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Liability | null>(null);
  const [form, setForm] = useState(blankForm);
  const [paymentFor, setPaymentFor] = useState<Liability | null>(null);
  const [paymentForm, setPaymentForm] = useState({ amount: "", payment_date: new Date().toISOString().slice(0,10), note: "" });
  const [historyFor, setHistoryFor] = useState<string | null>(null);

  async function loadData() {
    if (!supabase) { setError("Database connection is not configured."); setLoading(false); return; }
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) { setError(authError?.message || "Please sign in again."); setLoading(false); return; }
    const [liabilityResult, paymentResult] = await Promise.all([
      supabase.from("liabilities").select("id,name,creditor,liability_type,original_amount,outstanding_amount,currency,due_date,notes,is_active").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("liability_payments").select("id,liability_id,amount,payment_date,note").eq("user_id", user.id).order("payment_date", { ascending: false }).order("created_at", { ascending: false })
    ]);
    if (liabilityResult.error || paymentResult.error) {
      setError((liabilityResult.error || paymentResult.error)!.message);
      setLoading(false);
      return;
    }
    setItems((liabilityResult.data || []).map((x: any) => ({ ...x, original_amount: Number(x.original_amount), outstanding_amount: Number(x.outstanding_amount), currency: x.currency.trim() })));
    setPayments((paymentResult.data || []).map((x: any) => ({ ...x, amount: Number(x.amount) })));
    setLoading(false);
  }

  useEffect(() => { void loadData(); }, []);

  const visible = items.filter(x => showArchived ? !x.is_active : x.is_active);
  const activeItems = items.filter(x => x.is_active);
  const activeDebtKES = activeItems.filter(x => x.currency === "KES").reduce((s,x) => s + x.outstanding_amount, 0);
  const paidThisMonthKES = useMemo(() => {
    const ym = new Date().toISOString().slice(0,7);
    const kesLiabilityIds = new Set(items.filter(x => x.currency === "KES").map(x => x.id));
    return payments.filter(p => kesLiabilityIds.has(p.liability_id) && p.payment_date.slice(0,7) === ym).reduce((s,p) => s + p.amount, 0);
  }, [payments, items]);

  function openNew() {
    setEditing(null); setForm(blankForm); setError(""); setMessage(""); setShowForm(true);
  }
  function openEdit(item: Liability) {
    setEditing(item);
    setForm({ name: item.name, creditor: item.creditor || "", liability_type: item.liability_type, original_amount: String(item.original_amount), outstanding_amount: String(item.outstanding_amount), currency: item.currency, due_date: item.due_date || "", notes: item.notes || "" });
    setError(""); setMessage(""); setShowForm(true);
  }

  async function saveLiability(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    const original = Number(form.original_amount);
    const outstanding = Number(form.outstanding_amount);
    if (!form.name.trim() || !Number.isFinite(original) || original <= 0 || (!editing && (!Number.isFinite(outstanding) || outstanding < 0 || outstanding > original))) {
      setError("Enter a valid name and amounts. Outstanding balance must be between zero and the original amount."); return;
    }
    setSaving(true); setError(""); setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const values = { name: form.name.trim(), creditor: form.creditor.trim() || null, liability_type: form.liability_type, original_amount: original, currency: form.currency, due_date: form.due_date || null, notes: form.notes.trim() || null };
      if (editing) {
        const result = await supabase.from("liabilities").update(values).eq("id", editing.id).eq("user_id", user.id).select("id").single();
        if (result.error) throw result.error;
        setMessage("Liability details updated. Outstanding balance and repayment history are unchanged.");
      } else {
        const result = await supabase.from("liabilities").insert({ user_id: user.id, ...values, outstanding_amount: outstanding }).select("id").single();
        if (result.error) throw result.error;
        setMessage("Liability saved successfully.");
      }
      await loadData(); setShowForm(false); setEditing(null);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save this liability."); }
    finally { setSaving(false); }
  }

  async function recordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !paymentFor) return;
    const amount = Number(paymentForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) { setError("Enter a payment greater than zero."); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const result = await supabase.from("liability_payments").insert({
        liability_id: paymentFor.id, user_id: user.id, amount,
        payment_date: paymentForm.payment_date, note: paymentForm.note.trim() || null
      });
      if (result.error) throw result.error;
      await loadData();
      setPaymentFor(null); setPaymentForm({ amount: "", payment_date: new Date().toISOString().slice(0,10), note: "" });
      setMessage("Repayment recorded. Outstanding balance updated and payment added to history.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not record this repayment."); }
    finally { setSaving(false); }
  }

  async function toggleArchive(item: Liability) {
    if (!supabase || saving) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const result = await supabase.from("liabilities").update({ is_active: !item.is_active }).eq("id", item.id).eq("user_id", user.id).select("id,is_active").single();
      if (result.error) throw result.error;
      await loadData();
      setMessage(item.is_active ? "Liability archived. Its balance and repayment history are preserved." : "Liability reactivated.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update this liability."); }
    finally { setSaving(false); }
  }

  return <section className="space-y-5">
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div><div className="text-[11px] uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Debt management</div><h2 className="text-2xl font-semibold mt-2">Your liabilities</h2><p className="text-sm text-slate-500 mt-2">Track what you owe, who you owe it to, due dates and every repayment.</p></div>
      <div className="flex gap-2"><button type="button" onClick={() => setShowArchived(v => !v)} className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${showArchived ? "border-amber-400/40 bg-amber-400/10 text-amber-300" : "border-white/[0.1] text-slate-300"}`}>{showArchived ? "← Active liabilities" : `Archived (${items.filter(x => !x.is_active).length})`}</button>{!showArchived && <button onClick={openNew} className="bg-amber-400 text-[#17130b] rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2"><Plus size={15}/> Add liability</button>}</div>
    </div>
    {error && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-3 text-xs text-rose-200">{error}</div>}
    {message && <div role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3 text-xs text-emerald-200">{message}</div>}
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Active liabilities</div><div className="text-2xl font-semibold mt-2">{activeItems.length}</div></div>
      <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Outstanding · KES</div><div className="text-2xl font-semibold mt-2 tabular-nums">{fmt(activeDebtKES,"KES")}</div></div>
      <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Repayments this month · KES</div><div className="text-2xl font-semibold mt-2 tabular-nums">{fmt(paidThisMonthKES,"KES")}</div><div className="text-[10px] text-slate-600 mt-1">Other currencies shown on their own records</div></div>
    </div>
    {loading ? <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-10 text-center text-xs text-slate-500">Loading liabilities…</div> : visible.length === 0 ? <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-10 text-center"><CreditCard size={26} className="mx-auto text-slate-500"/><p className="text-sm text-slate-300 mt-3">{showArchived ? "No archived liabilities" : "No liabilities recorded"}</p><p className="text-xs text-slate-500 mt-1">{showArchived ? "Archived debts will appear here." : "Add a loan, credit balance or other amount you owe to start tracking it."}</p>{!showArchived && <button onClick={openNew} className="mt-4 text-xs font-semibold text-amber-300">Add your first liability →</button>}</div> : <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {visible.map(item => { const paid = Math.max(0,item.original_amount-item.outstanding_amount); const pct = item.original_amount > 0 ? Math.min(100,Math.round(paid/item.original_amount*100)) : 0; const history = payments.filter(p => p.liability_id === item.id); return <article key={item.id} className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5">
        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="text-sm font-semibold truncate">{item.name}</div><div className="text-[10px] text-slate-500 mt-1">{item.creditor || item.liability_type.replace(/_/g," ")}{item.due_date ? ` · Due ${item.due_date}` : ""}</div></div><span className={`rounded-full px-2.5 py-1 text-[9px] ${item.outstanding_amount === 0 ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"}`}>{item.outstanding_amount === 0 ? "Paid off" : "Outstanding"}</span></div>
        <div className="mt-5"><div className="flex justify-between text-xs"><span className="text-slate-500">Remaining balance</span><span className="font-semibold">{fmt(item.outstanding_amount,item.currency)}</span></div><div className="h-2 rounded-full bg-white/[0.07] mt-2 overflow-hidden"><div className="h-full rounded-full bg-emerald-400" style={{width:pct+"%"}}/></div><div className="flex justify-between text-[10px] text-slate-500 mt-2"><span>{pct}% repaid</span><span>Original {fmt(item.original_amount,item.currency)}</span></div></div>
        {item.notes && <p className="text-[11px] text-slate-500 mt-3">{item.notes}</p>}
        <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-white/[0.06]"><button disabled={item.outstanding_amount <= 0 || saving} onClick={() => {setPaymentFor(item);setPaymentForm({amount:"",payment_date:new Date().toISOString().slice(0,10),note:""});setError("");}} className="flex-1 rounded-lg bg-amber-400 px-3 py-2.5 text-[11px] font-bold text-[#17130b] disabled:opacity-40">Record repayment</button><button onClick={() => setHistoryFor(historyFor === item.id ? null : item.id)} className="flex-1 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] text-slate-300"><History size={13} className="inline mr-1"/>History ({history.length})</button><button onClick={() => openEdit(item)} className="rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] text-slate-300">Edit</button></div>
        {historyFor === item.id && <div className="mt-4 border-t border-white/[0.06] pt-3 space-y-2"><div className="text-[10px] uppercase tracking-wider text-slate-500">Repayment history</div>{history.length === 0 ? <p className="text-xs text-slate-500">No repayments recorded.</p> : history.map(p => <div key={p.id} className="flex items-start justify-between gap-3 rounded-lg bg-white/[0.03] p-3"><div className="flex gap-2 min-w-0"><ArrowDownLeft size={14} className="text-emerald-300 mt-0.5"/><div><div className="text-xs text-slate-200">Repayment</div><div className="text-[10px] text-slate-500">{p.payment_date}{p.note ? " · "+p.note : ""}</div></div></div><span className="text-xs font-semibold text-emerald-300 whitespace-nowrap">−{fmt(p.amount,item.currency)}</span></div>)}</div>}
        <button disabled={saving} onClick={() => toggleArchive(item)} className="w-full mt-3 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] text-slate-400 disabled:opacity-50">{item.is_active ? "Archive liability" : "Reactivate liability"}</button>
      </article>; })}
    </div>}
    <div className="rounded-xl border border-sky-400/15 bg-sky-400/[0.04] px-4 py-3 text-[11px] leading-5 text-slate-400"><span className="text-sky-200 font-semibold">Accounting rule · </span>Repayments reduce the liability balance and stay in their own history. They are not automatically added as expenses, so the same cash movement is not double-counted. Record the actual cash outflow separately in Transactions if you want account balances and cash flow updated.</div>
    {showForm && <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"><form onSubmit={saveLiability} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#101a2a] p-5"><div className="flex justify-between items-center"><div><h3 className="font-semibold text-lg">{editing ? "Edit liability details" : "Add a liability"}</h3><p className="text-xs text-slate-500 mt-1">{editing ? "Repayment history and current balance remain unchanged." : "Enter the original amount and the balance you currently owe."}</p></div><button type="button" onClick={() => setShowForm(false)} className="text-slate-400"><X size={18}/></button></div>
      <label className="block text-xs text-slate-400 mt-5">Liability name<input required maxLength={120} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="e.g. Personal loan" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Creditor / lender<input value={form.creditor} onChange={e=>setForm(f=>({...f,creditor:e.target.value}))} placeholder="e.g. Bank or person" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label><label className="text-xs text-slate-400">Type<select value={form.liability_type} onChange={e=>setForm(f=>({...f,liability_type:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"><option value="personal_loan">Personal loan</option><option value="bank_loan">Bank loan</option><option value="credit_card">Credit card</option><option value="mortgage">Mortgage</option><option value="buy_now_pay_later">Buy now, pay later</option><option value="informal_debt">Informal debt</option><option value="other">Other</option></select></label></div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Original amount<input required type="number" min="0.01" step="0.01" value={form.original_amount} onChange={e=>setForm(f=>({...f,original_amount:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label>{!editing && <label className="text-xs text-slate-400">Current outstanding<input required type="number" min="0" step="0.01" value={form.outstanding_amount} onChange={e=>setForm(f=>({...f,outstanding_amount:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label>}</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Currency<select value={form.currency} onChange={e=>setForm(f=>({...f,currency:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"><option>KES</option><option>USD</option><option>EUR</option><option>GBP</option></select></label><label className="text-xs text-slate-400">Next due date<input type="date" value={form.due_date} onChange={e=>setForm(f=>({...f,due_date:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label></div>
      <label className="block text-xs text-slate-400 mt-4">Notes (optional)<textarea rows={2} maxLength={1000} value={form.notes} onChange={e=>setForm(f=>({...f,notes:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label>
      <div className="flex gap-3 mt-6"><button type="button" onClick={()=>setShowForm(false)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs">Cancel</button><button type="submit" disabled={saving} className="flex-1 rounded-xl bg-amber-400 py-3 text-xs font-bold text-[#17130b] disabled:opacity-60">{saving ? "Saving…" : editing ? "Save details" : "Save liability"}</button></div>
    </form></div>}
    {paymentFor && <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"><form onSubmit={recordPayment} className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#101a2a] p-5"><div className="flex justify-between items-center"><div><h3 className="font-semibold text-lg">Record repayment</h3><p className="text-xs text-slate-500 mt-1">{paymentFor.name} · Remaining {fmt(paymentFor.outstanding_amount,paymentFor.currency)}</p></div><button type="button" onClick={()=>setPaymentFor(null)} className="text-slate-400"><X size={18}/></button></div><label className="block text-xs text-slate-400 mt-5">Payment amount<input required type="number" min="0.01" max={paymentFor.outstanding_amount} step="0.01" value={paymentForm.amount} onChange={e=>setPaymentForm(f=>({...f,amount:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label><label className="block text-xs text-slate-400 mt-4">Payment date<input required type="date" value={paymentForm.payment_date} onChange={e=>setPaymentForm(f=>({...f,payment_date:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label><label className="block text-xs text-slate-400 mt-4">Note (optional)<input maxLength={500} value={paymentForm.note} onChange={e=>setPaymentForm(f=>({...f,note:e.target.value}))} placeholder="e.g. Monthly instalment" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"/></label><div className="flex gap-3 mt-6"><button type="button" onClick={()=>setPaymentFor(null)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs">Cancel</button><button type="submit" disabled={saving} className="flex-1 rounded-xl bg-amber-400 py-3 text-xs font-bold text-[#17130b] disabled:opacity-60">{saving ? "Saving…" : "Save repayment"}</button></div></form></div>}
  </section>;
}
