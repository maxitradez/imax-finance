import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { Plus, Target, X, History, ArrowDownLeft, ArrowUpRight } from "lucide-react";

type GoalRecord = { id: string; name: string; target_amount: number; current_amount: number; currency: string; target_date: string | null; status: string; notes: string | null; };
type Contribution = { id: string; goal_id: string; entry_type: "contribution" | "withdrawal"; amount: number; occurred_on: string; note: string | null; created_at: string; };
const money = (value: number, currency: string) => new Intl.NumberFormat("en-KE", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);

export function GoalsWorkspace() {
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [entries, setEntries] = useState<Contribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<GoalRecord | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [historyGoal, setHistoryGoal] = useState<string | null>(null);
  const [contributionGoal, setContributionGoal] = useState<GoalRecord | null>(null);
  const [entryForm, setEntryForm] = useState({ entry_type: "contribution" as "contribution" | "withdrawal", amount: "", occurred_on: new Date().toISOString().slice(0, 10), note: "" });
  const [form, setForm] = useState({ name: "", target_amount: "", opening_amount: "0", currency: "KES", target_date: "", notes: "" });

  async function loadData() {
    if (!supabase) { setError("Database connection is not configured."); setLoading(false); return; }
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) { setError(authError?.message || "Please sign in again."); setLoading(false); return; }
    const [goalResult, entryResult] = await Promise.all([
      supabase.from("goals").select("id, name, target_amount, current_amount, currency, target_date, status, notes").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("goal_contributions").select("id, goal_id, entry_type, amount, occurred_on, note, created_at").eq("user_id", user.id).order("occurred_on", { ascending: false }).order("created_at", { ascending: false })
    ]);
    if (goalResult.error) throw goalResult.error;
    if (entryResult.error) throw entryResult.error;
    setGoals((goalResult.data || []).map(g => ({ ...g, target_amount: Number(g.target_amount), current_amount: Number(g.current_amount) } as GoalRecord)));
    setEntries((entryResult.data || []).map(e => ({ ...e, amount: Number(e.amount) } as Contribution)));
    setLoading(false);
  }

  useEffect(() => {
    let live = true;
    (async () => {
      try { await loadData(); } catch (err) { if (live) { setError(err instanceof Error ? err.message : "Could not load goals."); setLoading(false); } }
    })();
    return () => { live = false; };
  }, []);

  const visibleGoals = useMemo(() => goals.filter(g => showArchived ? g.status === "archived" : g.status !== "archived"), [goals, showArchived]);
  const activeGoals = goals.filter(g => g.status === "active");
  const completedGoals = goals.filter(g => g.status === "completed");
  const openForm = (goal?: GoalRecord) => {
    setEditing(goal || null);
    setForm(goal ? { name: goal.name, target_amount: String(goal.target_amount), opening_amount: "0", currency: goal.currency.trim(), target_date: goal.target_date || "", notes: goal.notes || "" } : { name: "", target_amount: "", opening_amount: "0", currency: "KES", target_date: "", notes: "" });
    setError(""); setMessage(""); setShowForm(true);
  };

  async function saveGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    const target = Number(form.target_amount), opening = Number(form.opening_amount);
    if (!form.name.trim() || !Number.isFinite(target) || target <= 0 || !Number.isFinite(opening) || opening < 0) { setError("Enter a goal name, a target above zero and a valid opening contribution."); return; }
    if (!editing && opening > target) { setError("Opening contribution cannot exceed the target."); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const values = { name: form.name.trim(), target_amount: target, currency: form.currency, target_date: form.target_date || null, notes: form.notes.trim() || null };
      if (editing) {
        const result = await supabase.from("goals").update(values).eq("user_id", user.id).eq("id", editing.id).select("id, name, target_amount, current_amount, currency, target_date, status, notes").single();
        if (result.error) throw result.error;
        setGoals(old => old.map(g => g.id === editing.id ? { ...result.data, target_amount: Number(result.data.target_amount), current_amount: Number(result.data.current_amount) } as GoalRecord : g));
        setMessage("Goal details updated. Contribution history is unchanged.");
      } else {
        const result = await supabase.from("goals").insert({ user_id: user.id, ...values, current_amount: 0, status: "active" }).select("id, name, target_amount, current_amount, currency, target_date, status, notes").single();
        if (result.error) throw result.error;
        if (opening > 0) {
          const entry = await supabase.from("goal_contributions").insert({ goal_id: result.data.id, user_id: user.id, entry_type: "contribution", amount: opening, occurred_on: new Date().toISOString().slice(0, 10), note: "Opening contribution" });
          if (entry.error) throw entry.error;
        }
        await loadData();
        setMessage("Goal created successfully.");
      }
      setShowForm(false); setEditing(null);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save this goal."); }
    finally { setSaving(false); }
  }

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !contributionGoal) return;
    const amount = Number(entryForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) { setError("Enter an amount greater than zero."); return; }
    if (entryForm.entry_type === "withdrawal" && amount > contributionGoal.current_amount) { setError("Withdrawal cannot exceed the goal's current saved balance."); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const result = await supabase.from("goal_contributions").insert({ goal_id: contributionGoal.id, user_id: user.id, entry_type: entryForm.entry_type, amount, occurred_on: entryForm.occurred_on, note: entryForm.note.trim() || null });
      if (result.error) throw result.error;
      await loadData();
      setContributionGoal(null);
      setEntryForm({ entry_type: "contribution", amount: "", occurred_on: new Date().toISOString().slice(0, 10), note: "" });
      setMessage(entryForm.entry_type === "contribution" ? "Contribution recorded and goal progress updated." : "Withdrawal recorded and goal progress updated.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not record this entry."); }
    finally { setSaving(false); }
  }

  async function setStatus(goal: GoalRecord, status: "active" | "completed" | "archived") {
    if (!supabase || saving) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const result = await supabase.from("goals").update({ status }).eq("user_id", user.id).eq("id", goal.id).select("id, status").single();
      if (result.error) throw result.error;
      setGoals(old => old.map(g => g.id === goal.id ? { ...g, status: result.data.status } : g));
      setMessage(status === "archived" ? "Goal archived. Its progress and history are preserved." : status === "completed" ? "Goal marked as completed." : "Goal reactivated.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update goal status."); }
    finally { setSaving(false); }
  }

  return <section className="space-y-5">
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3"><div><div className="text-[11px] uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Planning & milestones</div><h2 className="text-2xl font-semibold mt-2">Your goals</h2><p className="text-sm text-slate-500 mt-2">Set targets, record every contribution and follow your progress over time.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setShowArchived(v => !v)} className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${showArchived ? "border-amber-400/40 bg-amber-400/10 text-amber-300" : "border-white/[0.1] text-slate-300"}`}>{showArchived ? "← Active goals" : `Archived (${goals.filter(g => g.status === "archived").length})`}</button>{!showArchived && <button onClick={() => openForm()} className="bg-amber-400 text-[#17130b] rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2"><Plus size={15} /> Add goal</button>}</div></div>
    {error && <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.05] p-3 text-xs text-rose-200">{error}</div>}
    {message && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-3 text-xs text-emerald-200">{message}</div>}
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Active goals</div><div className="text-2xl font-semibold mt-2">{activeGoals.length}</div></div><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Completed goals</div><div className="text-2xl font-semibold mt-2">{completedGoals.length}</div></div><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Archived goals</div><div className="text-2xl font-semibold mt-2">{goals.filter(g => g.status === "archived").length}</div></div></div>
    {loading ? <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-10 text-center text-xs text-slate-500">Loading goals…</div> : visibleGoals.length === 0 ? <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-10 text-center"><Target size={26} className="mx-auto text-slate-500" /><p className="text-sm text-slate-300 mt-3">{showArchived ? "No archived goals" : "No goals yet"}</p><p className="text-xs text-slate-500 mt-1">{showArchived ? "Goals you archive will appear here." : "Create a goal to start tracking progress towards a target."}</p></div> : <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{visibleGoals.map(goal => { const pct = Math.min(100, Math.round(goal.current_amount / goal.target_amount * 100)); const goalEntries = entries.filter(entry => entry.goal_id === goal.id); return <article key={goal.id} className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="text-sm font-semibold truncate">{goal.name}</div><div className="text-[10px] text-slate-500 mt-1">{goal.target_date ? `Target date · ${goal.target_date}` : "No target date set"}</div></div><span className={`rounded-full px-2.5 py-1 text-[9px] ${goal.status === "completed" ? "bg-emerald-400/10 text-emerald-300" : goal.status === "archived" ? "bg-slate-500/15 text-slate-400" : "bg-amber-400/10 text-amber-300"}`}>{goal.status}</span></div><div className="mt-5"><div className="flex justify-between text-xs gap-2"><span className="text-slate-500">Progress</span><span className="font-semibold tabular-nums">{pct}%</span></div><div className="h-2 rounded-full bg-white/[0.07] mt-2 overflow-hidden"><div className="h-full rounded-full bg-amber-400" style={{ width: pct + "%" }} /></div><div className="flex justify-between gap-2 mt-3 text-xs"><span className="text-slate-300">{money(goal.current_amount, goal.currency.trim())} saved</span><span className="text-slate-500">of {money(goal.target_amount, goal.currency.trim())}</span></div></div>{goal.notes && <p className="text-[11px] text-slate-500 mt-4">{goal.notes}</p>}<div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-white/[0.06]"><button type="button" onClick={() => { setContributionGoal(goal); setEntryForm({ entry_type: "contribution", amount: "", occurred_on: new Date().toISOString().slice(0, 10), note: "" }); setError(""); }} className="flex-1 rounded-lg bg-amber-400 px-3 py-2.5 text-[11px] font-bold text-[#17130b]"><Plus size={13} className="inline mr-1" /> Add money</button><button type="button" onClick={() => setHistoryGoal(historyGoal === goal.id ? null : goal.id)} className="flex-1 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] font-semibold text-slate-300"><History size={13} className="inline mr-1" /> History ({goalEntries.length})</button><button type="button" onClick={() => openForm(goal)} className="rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] text-slate-300">Edit goal</button></div>{historyGoal === goal.id && <div className="mt-4 border-t border-white/[0.06] pt-3 space-y-2"><div className="text-[10px] uppercase tracking-wider text-slate-500">Contribution history</div>{goalEntries.length === 0 ? <p className="text-xs text-slate-500">No entries yet.</p> : goalEntries.map(entry => <div key={entry.id} className="flex items-start justify-between gap-3 rounded-lg bg-white/[0.03] p-3"><div className="flex items-start gap-2 min-w-0">{entry.entry_type === "contribution" ? <ArrowDownLeft size={14} className="text-emerald-300 mt-0.5" /> : <ArrowUpRight size={14} className="text-rose-300 mt-0.5" />}<div className="min-w-0"><div className="text-xs text-slate-200">{entry.entry_type === "contribution" ? "Contribution" : "Withdrawal"}</div><div className="text-[10px] text-slate-500">{entry.occurred_on}{entry.note ? ` · ${entry.note}` : ""}</div></div></div><div className={`text-xs font-semibold whitespace-nowrap ${entry.entry_type === "contribution" ? "text-emerald-300" : "text-rose-300"}`}>{entry.entry_type === "contribution" ? "+" : "−"}{money(entry.amount, goal.currency.trim())}</div></div>)}</div>}{goal.status === "archived" ? <button type="button" disabled={saving} onClick={() => setStatus(goal, "active")} className="w-full mt-3 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] text-slate-300 disabled:opacity-50">Reactivate</button> : goal.status === "completed" ? <button type="button" disabled={saving} onClick={() => setStatus(goal, "active")} className="w-full mt-3 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] text-slate-300 disabled:opacity-50">Reopen</button> : <button type="button" disabled={saving} onClick={() => setStatus(goal, "archived")} className="w-full mt-3 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] text-slate-300 disabled:opacity-50">Archive goal</button>}</article>; })}</div>}
    <div className="rounded-xl border border-sky-400/15 bg-sky-400/[0.04] px-4 py-3 text-[11px] leading-5 text-slate-400"><span className="text-sky-200 font-semibold">Goal tracking · </span>Every contribution and withdrawal is recorded in its own history entry. Goal progress is updated automatically; the saved amount is not counted as a second asset or account balance.</div>
    {showForm && <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"><form onSubmit={saveGoal} className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#101a2a] p-5"><div className="flex justify-between items-center"><div><h3 className="font-semibold text-lg">{editing ? "Edit goal details" : "Create a goal"}</h3><p className="text-xs text-slate-500 mt-1">{editing ? "Your contribution history will remain untouched." : "Set your target and optionally record an opening contribution."}</p></div><button type="button" onClick={() => setShowForm(false)} className="text-slate-400"><X size={18} /></button></div><label className="block text-xs text-slate-400 mt-5">Goal name<input required maxLength={100} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Emergency fund, laptop, rent deposit" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><div className="grid grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Target amount<input required type="number" min="0.01" step="0.01" value={form.target_amount} onChange={e => setForm(f => ({ ...f, target_amount: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label>{!editing && <label className="text-xs text-slate-400">Opening contribution<input type="number" min="0" step="0.01" value={form.opening_amount} onChange={e => setForm(f => ({ ...f, opening_amount: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label>}</div><div className="grid grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Currency<select value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs"><option>KES</option><option>USD</option><option>EUR</option><option>GBP</option></select></label><label className="text-xs text-slate-400">Target date (optional)<input type="date" value={form.target_date} onChange={e => setForm(f => ({ ...f, target_date: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs" /></label></div><label className="block text-xs text-slate-400 mt-4">Notes (optional)<textarea maxLength={1000} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><div className="flex gap-3 mt-6"><button type="button" onClick={() => setShowForm(false)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs">Cancel</button><button type="submit" disabled={saving} className="flex-1 rounded-xl bg-amber-400 py-3 text-xs font-bold text-[#17130b] disabled:opacity-60">{saving ? "Saving…" : editing ? "Save details" : "Create goal"}</button></div></form></div>}
    {contributionGoal && <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"><form onSubmit={addEntry} className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#101a2a] p-5"><div className="flex justify-between items-center"><div><h3 className="font-semibold text-lg">Record money movement</h3><p className="text-xs text-slate-500 mt-1">{contributionGoal.name} · Current saved {money(contributionGoal.current_amount, contributionGoal.currency.trim())}</p></div><button type="button" onClick={() => setContributionGoal(null)} className="text-slate-400"><X size={18} /></button></div><label className="block text-xs text-slate-400 mt-5">Entry type<select value={entryForm.entry_type} onChange={e => setEntryForm(f => ({ ...f, entry_type: e.target.value as "contribution" | "withdrawal" }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm"><option value="contribution">Contribution / deposit</option><option value="withdrawal">Withdrawal</option></select></label><label className="block text-xs text-slate-400 mt-4">Amount<input required type="number" min="0.01" step="0.01" value={entryForm.amount} onChange={e => setEntryForm(f => ({ ...f, amount: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><label className="block text-xs text-slate-400 mt-4">Date<input required type="date" value={entryForm.occurred_on} onChange={e => setEntryForm(f => ({ ...f, occurred_on: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><label className="block text-xs text-slate-400 mt-4">Note (optional)<input maxLength={500} value={entryForm.note} onChange={e => setEntryForm(f => ({ ...f, note: e.target.value }))} placeholder="e.g. Monthly savings" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><div className="flex gap-3 mt-6"><button type="button" onClick={() => setContributionGoal(null)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs">Cancel</button><button type="submit" disabled={saving} className="flex-1 rounded-xl bg-amber-400 py-3 text-xs font-bold text-[#17130b] disabled:opacity-60">{saving ? "Saving…" : entryForm.entry_type === "contribution" ? "Record contribution" : "Record withdrawal"}</button></div></form></div>}
  </section>;
}
