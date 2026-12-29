import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, CircleDollarSign, Pencil, PiggyBank, Plus, Target, Trash2, X } from "lucide-react";

type BudgetTransaction = {
  id: string;
  category: string;
  date: string;
  amount: number;
  currency: string;
  type: "income" | "expense" | "transfer";
};
type BudgetRecord = {
  id: string;
  category: string;
  monthly_limit: number;
  currency: string;
  month_start: string;
};
type BudgetForm = { category: string; monthly_limit: string; currency: string };

const localMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};
const monthStart = (month: string) => `${month}-01`;
const monthTitle = (month: string) => {
  const [year, value] = month.split("-").map(Number);
  return new Date(year, value - 1, 1).toLocaleDateString("en-KE", { month: "long", year: "numeric" });
};
const shiftMonth = (month: string, amount: number) => {
  const [year, value] = month.split("-").map(Number);
  const next = new Date(year, value - 1 + amount, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
};
const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-KE", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);

export const BudgetsWorkspace = ({ transactions }: { transactions: BudgetTransaction[] }) => {
  const [month, setMonth] = useState(localMonth);
  const [budgets, setBudgets] = useState<BudgetRecord[]>([]);
  const [currency, setCurrency] = useState("KES");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BudgetForm>({ category: "", monthly_limit: "", currency: "KES" });

  const loadBudgets = async () => {
    if (!supabase) { setError("Database connection is not configured."); setLoading(false); return; }
    setLoading(true);
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) { setError(userError?.message || "Please sign in again to load your budgets."); setLoading(false); return; }
    const { data, error: queryError } = await supabase.from("budgets")
      .select("id, category, monthly_limit, currency, month_start")
      .eq("user_id", user.id)
      .eq("month_start", monthStart(month))
      .order("category", { ascending: true });
    if (queryError) setError(queryError.message);
    else {
      setBudgets((data || []).map((item: any) => ({ ...item, monthly_limit: Number(item.monthly_limit) } as BudgetRecord)));
      setError("");
    }
    setLoading(false);
  };

  useEffect(() => { void loadBudgets(); }, [month]);

  const expenseTransactions = useMemo(() => transactions.filter((item) =>
    item.type === "expense" && item.date >= monthStart(month) && item.date < shiftMonth(month, 1) + "-01"
  ), [transactions, month]);

  const currencies = useMemo(() => Array.from(new Set([
    "KES",
    ...budgets.map((item) => item.currency),
    ...expenseTransactions.map((item) => item.currency || "KES"),
  ])).sort(), [budgets, expenseTransactions]);

  useEffect(() => {
    if (!currencies.includes(currency)) setCurrency(currencies[0] || "KES");
  }, [currencies, currency]);

  const visibleBudgets = budgets.filter((item) => item.currency === currency);
  const spendFor = (category: string) => expenseTransactions
    .filter((item) => (item.category || "Other") === category && (item.currency || "KES") === currency)
    .reduce((sum, item) => sum + item.amount, 0);
  const totals = visibleBudgets.reduce((result, item) => {
    result.limit += item.monthly_limit;
    result.spent += spendFor(item.category);
    return result;
  }, { limit: 0, spent: 0 });
  const remaining = totals.limit - totals.spent;
  const overCount = visibleBudgets.filter((item) => spendFor(item.category) >= item.monthly_limit).length;
  const categories = Array.from(new Set(expenseTransactions.map((item) => item.category || "Other"))).sort();

  const openCreate = () => {
    setEditingId(null);
    setForm({ category: "", monthly_limit: "", currency });
    setError("");
    setSuccess("");
    setShowForm(true);
  };
  const openEdit = (budget: BudgetRecord) => {
    setEditingId(budget.id);
    setForm({ category: budget.category, monthly_limit: String(budget.monthly_limit), currency: budget.currency });
    setError("");
    setSuccess("");
    setShowForm(true);
  };
  const saveBudget = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    const category = form.category.trim();
    const limit = Number(form.monthly_limit);
    if (!category || !Number.isFinite(limit) || limit <= 0) { setError("Enter a category and a monthly limit greater than zero."); return; }
    setSaving(true); setError(""); setSuccess("");
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) { setError(userError?.message || "Your session could not be verified."); setSaving(false); return; }
    const payload = { user_id: user.id, category, monthly_limit: limit, currency: form.currency, month_start: monthStart(month) };
    const result = editingId
      ? await supabase.from("budgets").update({ category, monthly_limit: limit, currency: form.currency, month_start: monthStart(month), updated_at: new Date().toISOString() }).eq("id", editingId).eq("user_id", user.id)
      : await supabase.from("budgets").insert(payload);
    if (result.error) {
      setError(result.error.code === "23505" ? "A budget for this category and currency already exists for this month." : result.error.message);
      setSaving(false); return;
    }
    setShowForm(false); setSuccess(editingId ? "Budget updated successfully." : "Budget saved successfully.");
    setSaving(false); await loadBudgets();
  };
  const deleteBudget = async (budget: BudgetRecord) => {
    if (!supabase || !window.confirm(`Delete the ${budget.category} budget for ${monthTitle(month)}? Transactions will not be affected.`)) return;
    setError(""); setSuccess("");
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) { setError(userError?.message || "Your session could not be verified."); return; }
    const { error: deleteError } = await supabase.from("budgets").delete().eq("id", budget.id).eq("user_id", user.id);
    if (deleteError) setError(deleteError.message);
    else { setSuccess("Budget deleted. Your transactions remain untouched."); await loadBudgets(); }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Spending control</div>
          <h2 className="text-2xl font-semibold mt-2">Monthly budgets</h2>
          <p className="text-sm text-slate-500 mt-2">Set limits by expense category and track them against your saved transactions.</p>
        </div>
        <button onClick={openCreate} className="bg-amber-400 text-[#17130b] rounded-xl px-4 py-3 text-xs font-bold flex items-center justify-center gap-2"><Plus size={15} /> Create budget</button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#0d1523] p-3">
        <div className="flex items-center gap-2">
          <button onClick={() => setMonth((value) => shiftMonth(value, -1))} aria-label="Previous month" className="w-10 h-10 rounded-xl border border-white/[0.08] flex items-center justify-center text-slate-300"><ArrowLeft size={16} /></button>
          <div className="min-w-[155px] text-center"><div className="text-sm font-semibold">{monthTitle(month)}</div><div className="text-[10px] text-slate-500 mt-0.5">Budget period</div></div>
          <button onClick={() => setMonth((value) => shiftMonth(value, 1))} disabled={month >= localMonth()} aria-label="Next month" className="w-10 h-10 rounded-xl border border-white/[0.08] flex items-center justify-center text-slate-300 disabled:opacity-30"><ArrowRight size={16} /></button>
          {month !== localMonth() && <button onClick={() => setMonth(localMonth())} className="text-[11px] text-amber-300 px-2">This month</button>}
        </div>
        <select value={currency} onChange={(event) => setCurrency(event.target.value)} className="rounded-xl border border-white/[0.1] bg-[#080d16] px-3 py-3 text-xs text-slate-200">{currencies.map((item) => <option key={item} value={item}>{item}</option>)}</select>
      </div>

      {error && <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-xs text-rose-200">{error}</div>}
      {success && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-xs text-emerald-200">{success}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="flex items-center justify-between text-xs text-slate-400">Total budget <Target size={16} className="text-amber-300" /></div><div className="text-xl font-semibold mt-3 tabular-nums">{money(totals.limit, currency)}</div><div className="text-[10px] text-slate-500 mt-1">{visibleBudgets.length} categories · {currency}</div></div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="flex items-center justify-between text-xs text-slate-400">Spent so far <CircleDollarSign size={16} className="text-rose-300" /></div><div className="text-xl font-semibold text-rose-300 mt-3 tabular-nums">{money(totals.spent, currency)}</div><div className="text-[10px] text-slate-500 mt-1">Actual expense transactions this month</div></div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="flex items-center justify-between text-xs text-slate-400">Budget remaining <PiggyBank size={16} className="text-emerald-300" /></div><div className={`text-xl font-semibold mt-3 tabular-nums ${remaining >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{money(remaining, currency)}</div><div className="text-[10px] text-slate-500 mt-1">{overCount} {overCount === 1 ? "category" : "categories"} at or over limit</div></div>
      </div>

      {loading ? <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] py-14 text-center text-xs text-slate-500">Loading your budgets…</div> : visibleBudgets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/[0.12] bg-[#0d1523] px-6 py-14 text-center"><div className="w-12 h-12 rounded-2xl bg-amber-400/10 text-amber-300 flex items-center justify-center mx-auto"><PiggyBank size={22} /></div><h3 className="text-sm font-semibold mt-4">No {currency} budgets for this month</h3><p className="text-xs text-slate-500 mt-2 max-w-sm mx-auto">Create a limit for categories like food, transport or trading. Spending will be calculated from your recorded expenses.</p><button onClick={openCreate} className="mt-5 rounded-xl bg-amber-400 px-4 py-3 text-xs font-bold text-[#17130b]">Create your first budget</button></div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {visibleBudgets.map((budget) => {
            const spent = spendFor(budget.category);
            const percent = (spent / budget.monthly_limit) * 100;
            const exceeded = percent >= 100;
            const warning = percent >= 80 && !exceeded;
            const progress = Math.min(100, Math.max(0, percent));
            return <article key={budget.id} className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="text-sm font-semibold truncate">{budget.category}</div><div className="text-[10px] text-slate-500 mt-1">Monthly limit · {budget.currency}</div></div><div className="flex items-center gap-1"><button onClick={() => openEdit(budget)} aria-label={`Edit ${budget.category} budget`} className="w-8 h-8 rounded-lg border border-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white"><Pencil size={14} /></button><button onClick={() => void deleteBudget(budget)} aria-label={`Delete ${budget.category} budget`} className="w-8 h-8 rounded-lg border border-white/[0.08] flex items-center justify-center text-slate-400 hover:text-rose-300"><Trash2 size={14} /></button></div></div>
              <div className="flex items-end justify-between gap-3 mt-5"><div><div className="text-xl font-semibold tabular-nums">{money(spent, budget.currency)}</div><div className="text-[10px] text-slate-500 mt-1">spent of {money(budget.monthly_limit, budget.currency)}</div></div><div className={`text-right ${exceeded ? "text-rose-300" : warning ? "text-amber-300" : "text-emerald-300"}`}><div className="text-sm font-semibold tabular-nums">{Math.round(percent)}%</div><div className="text-[10px] mt-1">{exceeded ? "Over budget" : warning ? "Approaching limit" : "On track"}</div></div></div>
              <div className="h-2.5 rounded-full bg-white/[0.06] overflow-hidden mt-4"><div className={`h-full rounded-full transition-all ${exceeded ? "bg-rose-400" : warning ? "bg-amber-400" : "bg-emerald-400"}`} style={{ width: `${progress}%` }} /></div>
              <div className="flex items-center justify-between gap-2 mt-3 text-[10px]"><span className="text-slate-500">{exceeded ? `Exceeded by ${money(spent - budget.monthly_limit, budget.currency)}` : `${money(budget.monthly_limit - spent, budget.currency)} remaining`}</span><span className="text-slate-500">{spent === 0 ? "No spending yet" : exceeded ? <AlertTriangle size={13} className="inline" /> : warning ? <AlertTriangle size={13} className="inline" /> : <CheckCircle2 size={13} className="inline" />}</span></div>
            </article>;
          })}
        </div>
      )}

      <p className="text-[10px] leading-5 text-slate-500">Budgets use saved expense transactions for the selected calendar month. Income and transfers are excluded. Spending is matched by category and currency; currencies are never converted. Unbudgeted categories are not included in the budget totals.</p>

      {showForm && <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setShowForm(false); }}>
        <form onSubmit={saveBudget} className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#101a2a] shadow-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between"><div><h3 className="font-semibold text-lg">{editingId ? "Edit budget" : "Create monthly budget"}</h3><p className="text-xs text-slate-500 mt-1">{monthTitle(month)} · saved to your private account</p></div><button type="button" onClick={() => setShowForm(false)} className="w-8 h-8 rounded-lg bg-white/[0.05] flex items-center justify-center text-slate-400"><X size={17} /></button></div>
          <label className="block text-xs text-slate-400 mt-5">Expense category<input required list="budget-category-options" maxLength={60} value={form.category} onChange={(event) => setForm((value) => ({ ...value, category: event.target.value }))} placeholder="e.g. Food, Transport, Trading" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100" /><datalist id="budget-category-options">{categories.map((item) => <option key={item} value={item} />)}</datalist><span className="block text-[10px] text-slate-500 mt-1">Choose an existing expense category or type a new one.</span></label>
          <label className="block text-xs text-slate-400 mt-4">Monthly spending limit<input required min="0.01" step="0.01" type="number" value={form.monthly_limit} onChange={(event) => setForm((value) => ({ ...value, monthly_limit: event.target.value }))} placeholder="0.00" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100" /></label>
          <label className="block text-xs text-slate-400 mt-4">Currency<select value={form.currency} onChange={(event) => setForm((value) => ({ ...value, currency: event.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100"><option value="KES">KES · Kenyan shilling</option><option value="USD">USD · US dollar</option><option value="EUR">EUR · Euro</option><option value="GBP">GBP · British pound</option></select></label>
          {error && <p className="text-xs text-rose-300 mt-3">{error}</p>}
          <div className="flex gap-3 mt-6"><button type="button" disabled={saving} onClick={() => setShowForm(false)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs text-slate-300">Cancel</button><button type="submit" disabled={saving} className="flex-1 rounded-xl bg-amber-400 disabled:opacity-60 py-3 text-xs font-bold text-[#17130b]">{saving ? "Saving…" : editingId ? "Save changes" : "Save budget"}</button></div>
        </form>
      </div>}
    </section>
  );
};
