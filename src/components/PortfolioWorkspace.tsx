import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { Plus, TrendingUp, BriefcaseBusiness, X } from "lucide-react";

type Asset = { id: string; name: string; asset_type: string; currency: string; purchase_value: number; current_value: number; valuation_date: string | null; notes: string | null; is_active: boolean; };
type Valuation = { id: string; asset_id: string; valuation: number; currency: string; valued_on: string; notes: string | null; };
const money = (value: number, currency: string) => new Intl.NumberFormat("en-KE", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);

export function PortfolioWorkspace() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [history, setHistory] = useState<Valuation[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [valuing, setValuing] = useState<Asset | null>(null);
  const [form, setForm] = useState({ name: "", asset_type: "stocks", currency: "KES", purchase_value: "", current_value: "", valuation_date: "2027-01-01", notes: "" });
  const [valueForm, setValueForm] = useState({ valuation: "", valued_on: "2027-01-01", notes: "" });

  useEffect(() => {
    let live = true;
    async function load() {
      if (!supabase) { setError("Database connection is not configured."); setLoading(false); return; }
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) { setError(authError?.message || "Please sign in again."); setLoading(false); return; }
      const [a, v] = await Promise.all([
        supabase.from("assets").select("id, name, asset_type, currency, purchase_value, current_value, valuation_date, notes, is_active").eq("user_id", user.id).order("created_at", { ascending: false }),
        supabase.from("asset_valuations").select("id, asset_id, valuation, currency, valued_on, notes").eq("user_id", user.id).order("valued_on", { ascending: false }),
      ]);
      if (!live) return;
      if (a.error || v.error) setError(a.error?.message || v.error?.message || "Could not load portfolio.");
      else {
        setAssets((a.data || []).map(x => ({ ...x, purchase_value: Number(x.purchase_value), current_value: Number(x.current_value) } as Asset)));
        setHistory((v.data || []).map(x => ({ ...x, valuation: Number(x.valuation) } as Valuation)));
      }
      setLoading(false);
    }
    load();
    return () => { live = false; };
  }, []);

  const visibleAssets = useMemo(() => assets.filter(a => showArchived ? !a.is_active : a.is_active), [assets, showArchived]);
  const archivedCount = assets.filter(a => !a.is_active).length;

  const totals = useMemo(() => {
    const active = assets.filter(a => a.is_active);
    const kes = active.filter(a => a.currency === "KES");
    return { count: active.length, cost: kes.reduce((s, a) => s + a.purchase_value, 0), value: kes.reduce((s, a) => s + a.current_value, 0), kesCount: kes.length };
  }, [assets]);

  async function saveAsset(e: React.FormEvent) {
    e.preventDefault();
    const cost = Number(form.purchase_value), value = Number(form.current_value);
    if (!supabase || !form.name.trim() || !Number.isFinite(cost) || cost < 0 || !Number.isFinite(value) || value < 0) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const created = await supabase.from("assets").insert({ user_id: user.id, name: form.name.trim(), asset_type: form.asset_type, currency: form.currency, purchase_value: cost, current_value: value, valuation_date: form.valuation_date, notes: form.notes.trim() || null }).select("id, name, asset_type, currency, purchase_value, current_value, valuation_date, notes, is_active").single();
      if (created.error) throw created.error;
      const valuation = await supabase.from("asset_valuations").insert({ user_id: user.id, asset_id: created.data.id, valuation: value, currency: form.currency, valued_on: form.valuation_date, notes: "Initial valuation" }).select("id, asset_id, valuation, currency, valued_on, notes").single();
      setAssets(old => [{ ...created.data, purchase_value: Number(created.data.purchase_value), current_value: Number(created.data.current_value) } as Asset, ...old]);
      if (!valuation.error) setHistory(old => [{ ...valuation.data, valuation: Number(valuation.data.valuation) } as Valuation, ...old]);
      setForm({ name: "", asset_type: "stocks", currency: "KES", purchase_value: "", current_value: "", valuation_date: "2027-01-01", notes: "" });
      setShowAdd(false);
      setMessage(valuation.error ? "Asset saved. Its initial valuation history could not be recorded; refresh to verify." : "Asset added with its initial valuation.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save asset."); }
    finally { setSaving(false); }
  }

  async function saveValuation(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !valuing) return;
    const value = Number(valueForm.valuation);
    if (!Number.isFinite(value) || value < 0) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const inserted = await supabase.from("asset_valuations").insert({ user_id: user.id, asset_id: valuing.id, valuation: value, currency: valuing.currency, valued_on: valueForm.valued_on, notes: valueForm.notes.trim() || null }).select("id, asset_id, valuation, currency, valued_on, notes").single();
      if (inserted.error) throw inserted.error;
      const updated = await supabase.from("assets").update({ current_value: value, valuation_date: valueForm.valued_on }).eq("user_id", user.id).eq("id", valuing.id).select("id").single();
      if (updated.error) throw updated.error;
      setHistory(old => [{ ...inserted.data, valuation: Number(inserted.data.valuation) } as Valuation, ...old]);
      setAssets(old => old.map(a => a.id === valuing.id ? { ...a, current_value: value, valuation_date: valueForm.valued_on } : a));
      setValuing(null); setMessage("Valuation saved. Previous valuations remain in history.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save valuation."); }
    finally { setSaving(false); }
  }

  async function toggleArchive(asset: Asset) {
    if (!supabase || saving) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const result = await supabase.from("assets").update({ is_active: !asset.is_active }).eq("user_id", user.id).eq("id", asset.id).select("id, is_active").single();
      if (result.error) throw result.error;
      setAssets(old => old.map(a => a.id === asset.id ? { ...a, is_active: result.data.is_active } : a));
      setMessage(result.data.is_active ? "Asset reactivated." : "Asset archived. Valuation history is preserved.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update asset."); }
    finally { setSaving(false); }
  }

  return <section className="space-y-5">
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3"><div><div className="text-[11px] uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Assets & investments</div><h2 className="text-2xl font-semibold mt-2">Your portfolio</h2><p className="text-sm text-slate-500 mt-2">Track what you own, its original purchase cost and latest estimated value.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setShowArchived(v => !v)} className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${showArchived ? "border-amber-400/40 bg-amber-400/10 text-amber-300" : "border-white/[0.1] text-slate-300"}`}>{showArchived ? "← Active assets" : `Archived (${archivedCount})`}</button>{!showArchived && <button onClick={() => setShowAdd(true)} className="bg-amber-400 text-[#17130b] rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2"><Plus size={15} /> Add asset</button>}</div></div>
    {error && <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.05] p-3 text-xs text-rose-200">{error}</div>}
    {message && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-3 text-xs text-emerald-200">{message}</div>}
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Current value · KES</div><div className="text-xl font-semibold mt-2 tabular-nums">{money(totals.value, "KES")}</div></div><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Purchase cost · KES</div><div className="text-xl font-semibold mt-2 tabular-nums">{money(totals.cost, "KES")}</div></div><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Unrealised change · KES</div><div className={`text-xl font-semibold mt-2 tabular-nums ${totals.value >= totals.cost ? "text-emerald-300" : "text-rose-300"}`}>{money(totals.value - totals.cost, "KES")}</div></div></div>
    {loading ? <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-10 text-center text-xs text-slate-500">Loading portfolio…</div> : visibleAssets.length === 0 ? <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-10 text-center"><BriefcaseBusiness size={26} className="mx-auto text-slate-500" /><p className="text-sm text-slate-300 mt-3">{showArchived ? "No archived assets" : "Your portfolio is empty"}</p><p className="text-xs text-slate-500 mt-1">{showArchived ? "Assets you archive will appear here." : "Add an asset to start tracking its purchase cost and value."}</p></div> : <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{visibleAssets.map(a => <article key={a.id} className={`rounded-2xl border bg-[#0d1523] p-5 ${a.is_active ? "border-white/[0.07]" : "border-white/[0.04] opacity-70"}`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="text-sm font-semibold truncate">{a.name}</div><div className="text-[10px] text-slate-500 mt-1 capitalize">{a.asset_type.replace(/_/g, " ")}</div></div><span className={`rounded-full px-2.5 py-1 text-[9px] ${a.is_active ? "bg-emerald-400/10 text-emerald-300" : "bg-slate-500/15 text-slate-400"}`}>{a.is_active ? "Active" : "Archived"}</span></div><div className="mt-5"><div className="text-[10px] text-slate-500">Current value</div><div className="text-xl font-semibold mt-1 tabular-nums">{money(a.current_value, a.currency)}</div><div className="text-[10px] text-slate-500 mt-2">Purchase cost: {money(a.purchase_value, a.currency)}</div><div className={`text-[10px] mt-1 ${a.current_value >= a.purchase_value ? "text-emerald-300" : "text-rose-300"}`}>{a.current_value >= a.purchase_value ? "+" : ""}{money(a.current_value - a.purchase_value, a.currency)} unrealised</div></div><div className="flex gap-2 mt-5 pt-4 border-t border-white/[0.06]"><button type="button" disabled={!a.is_active || saving} onClick={() => { setValuing(a); setValueForm({ valuation: String(a.current_value), valued_on: "2027-01-01", notes: "" }); }} className="flex-1 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] font-semibold text-slate-300 disabled:opacity-40">Update value</button><button type="button" disabled={saving} onClick={() => toggleArchive(a)} className="flex-1 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] font-semibold text-slate-300 disabled:opacity-50">{a.is_active ? "Archive" : "Reactivate"}</button></div><div className="mt-3 text-[10px] text-slate-600">Last valued: {a.valuation_date || "Not recorded"}</div><div className="mt-3 border-t border-white/[0.05] pt-3"><div className="text-[10px] text-slate-500 mb-2">Recent valuation history</div>{history.filter(v => v.asset_id === a.id).slice(0, 3).map(v => <div key={v.id} className="flex justify-between gap-2 text-[10px] py-1"><span className="text-slate-500">{v.valued_on}</span><span className="text-slate-300 tabular-nums">{money(v.valuation, v.currency)}</span></div>)}{!history.some(v => v.asset_id === a.id) && <p className="text-[10px] text-slate-600">No valuation history yet.</p>}</div></article>)}</div>}
    <div className="rounded-xl border border-sky-400/15 bg-sky-400/[0.04] px-4 py-3 text-[11px] leading-5 text-slate-400"><span className="text-sky-200 font-semibold">Portfolio accounting · </span>Purchase cost and current value are tracked separately. Estimated value changes are unrealised, not cash income. This module does not automatically move money in your accounts. KES summary cards exclude foreign-currency assets; those remain visible in their own currency on each asset card.</div>
    {showAdd && <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"><form onSubmit={saveAsset} className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#101a2a] p-5"><div className="flex justify-between items-center"><div><h3 className="font-semibold text-lg">Add asset</h3><p className="text-xs text-slate-500 mt-1">Record purchase cost and current estimated value.</p></div><button type="button" onClick={() => setShowAdd(false)} className="text-slate-400"><X size={18} /></button></div><label className="block text-xs text-slate-400 mt-5">Asset name<input required maxLength={100} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Safaricom shares, land, laptop" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><div className="grid grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Type<select value={form.asset_type} onChange={e => setForm(f => ({ ...f, asset_type: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs"><option value="stocks">Stocks / ETFs</option><option value="bonds">Bonds / T-bills</option><option value="crypto">Crypto</option><option value="real_estate">Real estate</option><option value="business">Business</option><option value="vehicle">Vehicle</option><option value="equipment">Equipment</option><option value="other">Other</option></select></label><label className="text-xs text-slate-400">Currency<select value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs"><option>KES</option><option>USD</option><option>EUR</option><option>GBP</option></select></label></div><div className="grid grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Purchase cost<input required type="number" min="0" step="0.01" value={form.purchase_value} onChange={e => setForm(f => ({ ...f, purchase_value: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><label className="text-xs text-slate-400">Current value<input required type="number" min="0" step="0.01" value={form.current_value} onChange={e => setForm(f => ({ ...f, current_value: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label></div><label className="block text-xs text-slate-400 mt-4">Valuation date<input required type="date" value={form.valuation_date} onChange={e => setForm(f => ({ ...f, valuation_date: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs" /></label><label className="block text-xs text-slate-400 mt-4">Notes (optional)<textarea maxLength={1000} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><div className="flex gap-3 mt-6"><button type="button" onClick={() => setShowAdd(false)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs">Cancel</button><button type="submit" disabled={saving} className="flex-1 rounded-xl bg-amber-400 py-3 text-xs font-bold text-[#17130b] disabled:opacity-60">{saving ? "Saving…" : "Save asset"}</button></div></form></div>}
    {valuing && <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"><form onSubmit={saveValuation} className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#101a2a] p-5"><div className="flex justify-between items-center"><div><h3 className="font-semibold text-lg">Update valuation</h3><p className="text-xs text-slate-500 mt-1">{valuing.name}</p></div><button type="button" onClick={() => setValuing(null)} className="text-slate-400"><X size={18} /></button></div><label className="block text-xs text-slate-400 mt-5">New estimated value<input required type="number" min="0" step="0.01" value={valueForm.valuation} onChange={e => setValueForm(f => ({ ...f, valuation: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><label className="block text-xs text-slate-400 mt-4">Valuation date<input required type="date" value={valueForm.valued_on} onChange={e => setValueForm(f => ({ ...f, valued_on: e.target.value }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs" /></label><label className="block text-xs text-slate-400 mt-4">Notes (optional)<textarea maxLength={1000} value={valueForm.notes} onChange={e => setValueForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm" /></label><div className="flex gap-3 mt-6"><button type="button" onClick={() => setValuing(null)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs">Cancel</button><button type="submit" disabled={saving} className="flex-1 rounded-xl bg-amber-400 py-3 text-xs font-bold text-[#17130b] disabled:opacity-60">{saving ? "Saving…" : "Save valuation"}</button></div></form></div>}
  </section>;
}
