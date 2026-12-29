import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { RefreshCw, Save } from "lucide-react";

type Rate = { id: string; base_currency: string; foreign_currency: string; rate: number; effective_date: string };
const currencies = ["KES","USD","EUR","GBP","TZS","UGX","ZAR","NGN","GHS","AED","CAD","AUD","CHF","JPY","INR"];

export function CurrencySettingsWorkspace() {
  const [base, setBase] = useState("KES");
  const [rates, setRates] = useState<Rate[]>([]);
  const [foreign, setForeign] = useState("USD");
  const [rateValue, setRateValue] = useState("");
  const [rateDate, setRateDate] = useState(new Date().toISOString().slice(0,10));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    if (!supabase) { setError("Database connection is not configured."); setLoading(false); return; }
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) { setError(authError?.message || "Please sign in again."); setLoading(false); return; }
    const [pref, fx] = await Promise.all([
      supabase.from("user_preferences").select("base_currency").eq("user_id", user.id).maybeSingle(),
      supabase.from("user_currency_rates").select("id,base_currency,foreign_currency,rate,effective_date").eq("user_id", user.id).order("foreign_currency").order("effective_date", { ascending: false })
    ]);
    if (pref.error || fx.error) { setError(pref.error?.message || fx.error?.message || "Could not load currency settings."); setLoading(false); return; }
    const chosen = pref.data?.base_currency?.trim() || "KES";
    setBase(chosen);
    setRates((fx.data || []).map((r: any) => ({ ...r, rate: Number(r.rate), base_currency: r.base_currency.trim(), foreign_currency: r.foreign_currency.trim() })));
    setForeign(currencies.find(c => c !== chosen) || "USD");
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const saveBase = async () => {
    if (!supabase) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const { error: saveError } = await supabase.from("user_preferences").upsert({ user_id: user.id, base_currency: base, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (saveError) throw saveError;
      setSuccess("Base currency saved. Add rates for any other currencies to include them in converted totals.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save base currency."); }
    finally { setSaving(false); }
  };

  const saveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(rateValue);
    if (!supabase || foreign === base || !Number.isFinite(value) || value <= 0) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw authError || new Error("Please sign in again.");
      const { error: saveError } = await supabase.from("user_currency_rates").upsert({
        user_id: user.id, base_currency: base, foreign_currency: foreign,
        rate: value, effective_date: rateDate, updated_at: new Date().toISOString()
      }, { onConflict: "user_id,base_currency,foreign_currency,effective_date" });
      if (saveError) throw saveError;
      setSuccess("Exchange rate saved.");
      setRateValue("");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save exchange rate."); }
    finally { setSaving(false); }
  };

  if (loading) return <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-8 text-sm text-slate-400">Loading currency settings…</div>;

  return <section className="space-y-5">
    <div><div className="text-[11px] uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Preferences</div><h2 className="text-2xl font-semibold mt-2">Currency settings</h2><p className="text-sm text-slate-500 mt-2">Choose the currency used to present your overall financial position. Original account and transaction currencies remain unchanged.</p></div>
    {error && <div className="rounded-xl border border-rose-400/20 bg-rose-400/5 px-4 py-3 text-xs text-rose-300">{error}</div>}
    {success && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-xs text-emerald-300">{success}</div>}
    <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6">
      <h3 className="font-semibold text-sm">Base currency</h3><p className="text-xs text-slate-500 mt-1">All converted net worth totals will be presented in this currency.</p>
      <div className="flex flex-col sm:flex-row gap-3 mt-4"><select value={base} onChange={e => { const next = e.target.value; setBase(next); if (foreign === next) setForeign(currencies.find(c => c !== next) || "USD"); }} className="flex-1 rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100">{currencies.map(c => <option key={c} value={c}>{c}</option>)}</select><button disabled={saving} onClick={() => void saveBase()} className="rounded-xl bg-amber-400 px-5 py-3 text-xs font-bold text-[#17130b] disabled:opacity-50"><Save size={14} className="inline mr-2"/>{saving ? "Saving…" : "Save base currency"}</button></div>
    </div>
    <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6">
      <h3 className="font-semibold text-sm">Exchange rates</h3><p className="text-xs text-slate-500 mt-1">Enter how much one unit of a foreign currency is worth in your base currency. Example: if 1 USD = 130 KES, enter 130 when KES is the base.</p>
      <form onSubmit={saveRate} className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-4">
        <label className="text-xs text-slate-400">Foreign currency<select value={foreign} onChange={e => setForeign(e.target.value)} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100">{currencies.filter(c => c !== base).map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="text-xs text-slate-400">Rate (1 {foreign} = ? {base})<input required type="number" min="0.00000001" step="any" value={rateValue} onChange={e => setRateValue(e.target.value)} placeholder="e.g. 130" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100"/></label>
        <label className="text-xs text-slate-400">Effective date<input required type="date" value={rateDate} onChange={e => setRateDate(e.target.value)} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100"/></label>
        <button disabled={saving} className="self-end rounded-xl bg-amber-400 px-4 py-3 text-xs font-bold text-[#17130b] disabled:opacity-50"><Save size={14} className="inline mr-2"/>Save rate</button>
      </form>
      <div className="mt-5 divide-y divide-white/[0.05]">{rates.filter(r => r.base_currency === base).length ? rates.filter(r => r.base_currency === base).map(r => <div key={r.id} className="flex items-center justify-between gap-3 py-3"><div><div className="text-sm font-medium">1 {r.foreign_currency} = {r.rate.toLocaleString(undefined,{maximumFractionDigits:8})} {base}</div><div className="text-[10px] text-slate-500 mt-1">Effective {r.effective_date}</div></div><span className="text-[10px] text-slate-500">Manual rate</span></div>) : <p className="py-5 text-xs text-slate-500">No rates saved for {base} yet. Add rates for currencies you hold to include them in consolidated totals.</p>}</div>
      <button onClick={() => void load()} className="mt-3 text-xs text-amber-300"><RefreshCw size={12} className="inline mr-1"/> Refresh rates</button>
    </div>
    <p className="text-[11px] leading-5 text-slate-500">Rates are user-entered and dated. iMax will not invent or silently fetch an exchange rate. When a rate is missing, that currency should remain clearly unconverted rather than being counted as zero.</p>
  </section>;
}
