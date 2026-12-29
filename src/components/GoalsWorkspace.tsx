import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { Plus, Target, X, CheckCircle2 } from "lucide-react";

type GoalRecord = { id: string; name: string; target_amount: number; current_amount: number; currency: string; target_date: string | null; status: string; notes: string | null; };
const money = (value: number, currency: string) => new Intl.NumberFormat("en-KE", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);

export function GoalsWorkspace() {
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<GoalRecord | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [form, setForm] = useState({ name: "", target_amount: "", current_amount: "0", currency: "KES", target_date: "", notes: "" });

  useEffect(() => {
    let live = true;
    async function load() {
      if (!supabase) { setError("Database connection is not configured."); setLoading(false); return; }
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) { setError(authError?.message || "Please sign in again."); setLoading(false); return; }
      const result = await supabase.from("goals").select("id, name, target_amount, current_amount, currency, target_date, status, notes").eq("user_id", user.id).order("created_at", { ascending: false });
      if (!live) return;
      if (result.error) setError(result.error.message);
      else setGoals((result.data || []).map(g => ({ ...g, target_amount: Number(g.target_amount), current_amount: Number(g.current_amount) } as GoalRecord)));
      setLoading(false);
    }
    load();
    return () => { live = false; };
  }, []);

  const visibleGoals = useMemo(() => goals.filter(g => showArchived ? g.status === "archived" : g.status !== "archived"), [goals, showArchived]);
  const activeGoals = goals.filter(g => g.status === "active");
  const completedGoals = goals.filter(g => g.status === "completed");
  const openForm = (goal?: GoalRecord) => {
    setEditing(goal || null);
    setForm(goal ? { name: goal.name, target_amount: String(goal.target_amount), current_amount: String(goal.current_amount), currency: goal.currency.trim(), target_date: goal.target_date || "", notes: goal.notes || "" } : { name: "", target_amount: "", current_amount: "0", currency: "KES", target_date: "", notes: "" });
    setError(""); setMessage(""); setShowForm(true);
  };

  async function saveGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    const target = Number(form.target_amount), current = Number(form.current_amount);
    if (!form.name.trim() || !Number.isFinite(target) || target <= 0 || !Number.isFinite(current) || current < 0) { setError("Enter a goal name, a target above zero and a valid saved amount."); return; }
    if (current > target) { setError("Saved amount cannot exceed the target. Increase the target if needed."); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const values = { name: form.name.trim(), target_amount: target, current_amount: current, currency: form.currency, target_date: form.target_date || null, notes: form.notes.trim() || null };
      if (editing) {
        const nextStatus = editing.status === "archived" ? "archived" : current >= target ? "completed" : "active";
        const result = await supabase.from("goals").update({ ...values, status: nextStatus }).eq("user_id", user.id).eq("id", editing.id).select("id, name, target_amount, current_amount, currency, target_date, status, notes").single();
        if (result.error) throw result.error;
        setGoals(old => old.map(g => g.id === editing.id ? { ...result.data, target_amount: Number(result.data.target_amount), current_amount: Number(result.data.current_amount) } as GoalRecord : g));
        setMessage("Goal updated successfully.");
      } else {
        const result = await supabase.from("goals").insert({ user_id: user.id, ...values, status: current >= target ? "completed" : "active" }).select("id, name, target_amount, current_amount, currency, target_date, status, notes").single();
        if (result.error) throw result.error;
        setGoals(old => [{ ...result.data, target_amount: Number(result.data.target_amount), current_amount: Number(result.data.current_amount) } as GoalRecord, ...old]);
        setMessage("Goal created successfully.");
      }
      setShowForm(false); setEditing(null);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save this goal."); }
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
      setMessage(status === "archived" ? "Goal archived. Its progress is preserved." : status === "completed" ? "Goal marked as completed." : "Goal reactivated.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update goal status."); }
    finally { setSaving(false); }
  }

  return <section className="space-y-5">
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3"><div><div className="text-[11px] uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Planning & milestones</div><h2 className="text-2xl font-semibold mt-2">Your goals</h2><p className="text-sm text-slate-500 mt-2">Set targets, track progress and keep your next milestones visible.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setShowArchived(v => !v)} className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${showArchived ? "border-amber-400/40 bg-amber-400/10 text-amber-300" : "border-white/[0.1] text-slate-300"}`}>{showArchived ? "← Active goals" : `Archived (${goals.filter(g => g.status === "archived").length})`}</button>{!showArchived && <button onClick={() => openForm()} className="bg-amber-400 text-[#17130b] rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2"><Plus size={15} /> Add goal</button>}</div></div>
    {error && <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.05] p-3 text-xs text-rose-200">{error}</div>}
    {message && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-3 text-xs text-emerald-200">{message}</div>}
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Active goals</div><div className="text-2xl font-semibold mt-2">{activeGoals.length}</div></div><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Completed goals</div><div className="text-2xl font-semibold mt-2">{completedGoals.length}</div></div><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Archived goals</div><div className="text-2xl font-semibold mt-2">{goals.filter(g => g.status === "archived").length}</div></div></div>
    {loading ? <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-10 text-center text-xs text-slate-500">Loading goals…</div> : visibleGoals.length === 0 ? <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-10 text-center"><Target size={26} className="mx-auto text-slate-500" /><p className="text-sm text-slate-300 mt-3">{showArchived ? "No archived goals" : "No goals yet"}</p><p className="text-xs text-slate-500 mt-1">{showArchived ? "Goals you archive will appear here." : "Create a goal to start tracking progress towards a target."}</p></div> : <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{visibleGoals.map(goal => { const pct = Math.min(100, Math.round(goal.current_amount / goal.target_amount * 100)); return <article key={goal.id} className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="text-sm font-semibold truncate">{goal.name}</div><div className="text-[10px] text-slate-500 mt-1">{goal.target_date ? `Target date · ${goal.target_date}` : "No target date set"}</div></div><span className={`rounded-full px-2.5 py-1 text-[9px] ${goal.status === "completed" ? "bg-emerald-400/10 text-emerald-300" : goal.status === "archived" ? "bg-slate-500/15 text-slate-400" : "bg-amber-400/10 text-amber-300"}`}>{goal.status}</span></div><div className="mt-5"><div className="flex justify-between text-xs gap-2"><span className="text-slate-500">Progress</span><span className="font-semibold tabular-nums">{pct}%</span></div><div className="h-2 rounded-full bg-white/[0.07] mt-2 overflow-hidden"><div className="h-full rounded-full bg-amber-400" style={{ width: pct + "%" }} /></div><div className="flex justify-between gap-2 mt-3 text-xs"><span className="text-slate-300">{money(goal.current_amount, goal.currency.trim())} saved</span><span className="text-slate-500">of {money(goal.target_amount, goal.currency.trim())}</span></div></div>{goal.notes && <p className="text-[11px] text-slate-500 mt-4">{goal.notes}</p>}<div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-white/[0.06]"><button type="button" onClick={() => openForm(goal)} className="flex-1 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] font-semibold text-slate-300">Edit / update progress</button>{goal.status === "archived" ? <button type="button" disabled={saving} onClick={() => setStatus(goal, "active")} className="flex-1 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] text-slate-300 disabled:opacity-50">Reactivate</button> : goal.status === "completed" ? <button type="button" disabled={saving} onClick={() => setStatus(goal, "active")} className="flex-1 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] text-slate-300 disabled:opacity-50">Reopen</button> : <><button type="button" disabled={saving} onClick={() => setStatus(goal, "completed")} className="rounded-lg border border-emerald-400/20 px-3 py-2.5 text-[11px] text-emerald-300 disabled:opacity-50">Complete</button><button type="button" disabled={saving} onClick={() => setStatus(goal, "archived")} className="rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] text-slate-300 disabled:opacity-50">Archive</button></>}</div></article>; })}</div>}
    <div className="rounded-xl border border-sky-400/15 bg-sky-400/[0.04] px-4 py-3 text-[11px] leading-5 text-slate-400"><span className="text-sky-200 font-semibold">Goal tracking · </span>The saved amount is entered manually for planning. It is not a separate asset or account balance, so it will not be added to net worth. Update it when you make progress; keep the actual money recorded in its account.</div>
    {showForm && <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"><form onSubmit={saveGoal} className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#101a2a] p-5"><div className="flex justify-between items-center"><div><h3 className="font-semibold text-lg">{editing ? "Update goal" : "Create a goal"}</h3><p className="text-xs text-slate-500 mt-1">Set a target and record your current progress.</p></div><button type="button" onClick={() => setShowForm(false)} className="text-slate-400"><X size={18} /></button></div><label className="block text-xs text-slate-400 mt-5">Goal name<input required maxLength={100} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Emergency fund, laptop, rent deposit" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><div className="grid grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Target amount<input required type="number" min="0.01" step="0.01" value={form.target_amount} onChange={e => setForm(f => ({ ...f, target_amount: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><label className="text-xs text-slate-400">Saved so far<input required type="number" min="0" step="0.01" value={form.current_amount} onChange={e => setForm(f => ({ ...f, current_amount: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label></div><div className="grid grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Currency<select value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs"><option>KES</option><option>USD</option><option>EUR</option><option>GBP</option></select></label><label className="text-xs text-slate-400">Target date (optional)<input type="date" value={form.target_date} onChange={e => setForm(f => ({ ...f, target_date: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs" /></label></div><label className="block text-xs text-slate-400 mt-4">Notes (optional)<textarea maxLength={1000} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><div className="flex gap-3 mt-6"><button type="button" onClick={() => setShowForm(false)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs">Cancel</button><button type="submit" disabled={saving} className="flex-1 rounded-xl bg-amber-400 py-3 text-xs font-bold text-[#17130b] disabled:opacity-60">{saving ? "Saving…" : editing ? "Save changes" : "Create goal"}</button></div></form></div>}
  </section>;
}
