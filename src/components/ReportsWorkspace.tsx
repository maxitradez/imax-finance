import { useMemo, useState } from "react";
import { BarChart3, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, TrendingUp, FileText } from "lucide-react";

type ReportTransaction = {
  id: string;
  title: string;
  category: string;
  account: string;
  date: string;
  amount: number;
  currency: string;
  type: "income" | "expense" | "transfer";
};

type Period = "all" | "30" | "90" | "365";

const formatMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);

const monthLabel = (key: string) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-KE", { month: "short", year: "2-digit" });
};

export const ReportsWorkspace = ({ transactions }: { transactions: ReportTransaction[] }) => {
  const [currency, setCurrency] = useState("KES");
  const [period, setPeriod] = useState<Period>("all");

  const currencies = useMemo(
    () => Array.from(new Set(transactions.map((transaction) => transaction.currency || "KES"))).sort(),
    [transactions]
  );

  const filtered = useMemo(() => {
    const now = new Date();
    const cutoff = new Date(now);
    if (period !== "all") cutoff.setDate(cutoff.getDate() - Number(period));
    return transactions.filter((transaction) => {
      const matchesCurrency = (transaction.currency || "KES") === currency;
      if (!matchesCurrency) return false;
      if (period === "all") return true;
      const date = new Date(`${transaction.date}T00:00:00`);
      return date >= cutoff && date <= now;
    });
  }, [transactions, currency, period]);

  const summary = useMemo(() => {
    const income = filtered.filter((t) => t.type === "income").reduce((sum, t) => sum + t.amount, 0);
    const expenses = filtered.filter((t) => t.type === "expense").reduce((sum, t) => sum + t.amount, 0);
    const transfers = filtered.filter((t) => t.type === "transfer").length;
    return { income, expenses, net: income - expenses, transfers };
  }, [filtered]);

  const monthly = useMemo(() => {
    const buckets = new Map<string, { income: number; expenses: number }>();
    filtered.forEach((transaction) => {
      if (transaction.type === "transfer") return;
      const key = transaction.date.slice(0, 7);
      const bucket = buckets.get(key) || { income: 0, expenses: 0 };
      if (transaction.type === "income") bucket.income += transaction.amount;
      if (transaction.type === "expense") bucket.expenses += transaction.amount;
      buckets.set(key, bucket);
    });
    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([key, values]) => ({ key, ...values }));
  }, [filtered]);

  const categories = useMemo(() => {
    const totals = new Map<string, number>();
    filtered.filter((t) => t.type === "expense").forEach((transaction) => {
      totals.set(transaction.category || "Other", (totals.get(transaction.category || "Other") || 0) + transaction.amount);
    });
    return Array.from(totals.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [filtered]);

  const maxMonthly = Math.max(1, ...monthly.flatMap((month) => [month.income, month.expenses]));
  const maxCategory = Math.max(1, ...categories.map((category) => category.amount));

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Financial intelligence</div>
          <h2 className="text-2xl font-semibold mt-2">Reports & analytics</h2>
          <p className="text-sm text-slate-500 mt-2">Understand where money comes from, where it goes, and how cash flow changes.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select value={currency} onChange={(event) => setCurrency(event.target.value)} className="rounded-xl border border-white/[0.1] bg-[#0d1523] px-3 py-2.5 text-xs text-slate-200">
            {currencies.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select value={period} onChange={(event) => setPeriod(event.target.value as Period)} className="rounded-xl border border-white/[0.1] bg-[#0d1523] px-3 py-2.5 text-xs text-slate-200">
            <option value="all">All time</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="365">Last 12 months</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">Income <ArrowDownLeft size={16} className="text-emerald-300" /></div>
          <div className="text-xl font-semibold text-emerald-300 mt-3 tabular-nums">{formatMoney(summary.income, currency)}</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">Expenses <ArrowUpRight size={16} className="text-rose-300" /></div>
          <div className="text-xl font-semibold text-rose-300 mt-3 tabular-nums">{formatMoney(summary.expenses, currency)}</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">Net cash flow <TrendingUp size={16} className="text-amber-300" /></div>
          <div className={`text-xl font-semibold mt-3 tabular-nums ${summary.net >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{formatMoney(summary.net, currency)}</div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">Transfers excluded <ArrowLeftRight size={16} className="text-sky-300" /></div>
          <div className="text-xl font-semibold mt-3 tabular-nums">{summary.transfers}</div>
          <div className="text-[10px] text-slate-500 mt-1">Internal movements, not income or spending</div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.45fr_1fr] gap-4">
        <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6">
          <div className="flex items-center gap-2"><BarChart3 size={17} className="text-amber-300" /><h3 className="font-semibold text-sm">Monthly cash flow</h3></div>
          <p className="text-xs text-slate-500 mt-1">Income compared with expenses · {currency}</p>
          {monthly.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center"><FileText size={24} className="text-slate-600" /><p className="text-sm text-slate-300 mt-3">No transactions in this period</p><p className="text-xs text-slate-500 mt-1">Try a wider date range or another currency.</p></div>
          ) : (
            <div className="mt-6 space-y-4">
              <div className="flex gap-4 text-[10px] text-slate-400"><span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-400" />Income</span><span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-rose-400" />Expenses</span></div>
              {monthly.map((month) => (
                <div key={month.key}>
                  <div className="flex justify-between text-[10px] text-slate-400 mb-2"><span>{monthLabel(month.key)}</span><span>{formatMoney(month.income - month.expenses, currency)} net</span></div>
                  <div className="space-y-1.5">
                    <div className="h-2.5 rounded-full bg-white/[0.045] overflow-hidden"><div className="h-full rounded-full bg-emerald-400" style={{ width: `${(month.income / maxMonthly) * 100}%` }} /></div>
                    <div className="h-2.5 rounded-full bg-white/[0.045] overflow-hidden"><div className="h-full rounded-full bg-rose-400" style={{ width: `${(month.expenses / maxMonthly) * 100}%` }} /></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6">
          <h3 className="font-semibold text-sm">Spending by category</h3>
          <p className="text-xs text-slate-500 mt-1">Where your recorded expenses go</p>
          {categories.length === 0 ? <div className="h-56 flex items-center justify-center text-center text-xs text-slate-500">No expenses in this period.</div> : <div className="mt-6 space-y-4">{categories.map((category) => <div key={category.name}><div className="flex justify-between gap-3 text-xs mb-2"><span className="text-slate-300 truncate">{category.name}</span><span className="text-slate-400 tabular-nums">{formatMoney(category.amount, currency)}</span></div><div className="h-2 rounded-full bg-white/[0.045] overflow-hidden"><div className="h-full rounded-full bg-amber-400" style={{ width: `${(category.amount / maxCategory) * 100}%` }} /></div></div>)}</div>}
        </section>
      </div>

      <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold text-sm">Monthly breakdown</h3><p className="text-xs text-slate-500 mt-1">A clear record of income, expenses and net cash flow</p></div><span className="text-[10px] text-slate-500">{filtered.length} records · {currency}</span></div>
        {monthly.length === 0 ? <div className="py-10 text-center text-xs text-slate-500">No monthly data available.</div> : <div className="overflow-x-auto mt-4"><table className="w-full min-w-[520px] text-xs"><thead><tr className="text-left text-slate-500 border-b border-white/[0.07]"><th className="py-3 font-medium">Month</th><th className="py-3 font-medium text-right">Income</th><th className="py-3 font-medium text-right">Expenses</th><th className="py-3 font-medium text-right">Net</th></tr></thead><tbody>{monthly.map((month) => <tr key={month.key} className="border-b border-white/[0.045] last:border-0"><td className="py-3 text-slate-300">{monthLabel(month.key)}</td><td className="py-3 text-right text-emerald-300 tabular-nums">{formatMoney(month.income, currency)}</td><td className="py-3 text-right text-rose-300 tabular-nums">{formatMoney(month.expenses, currency)}</td><td className={`py-3 text-right font-semibold tabular-nums ${month.income - month.expenses >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{formatMoney(month.income - month.expenses, currency)}</td></tr>)}</tbody></table></div>}
      </section>
      <p className="text-[10px] text-slate-500">Reports use saved transactions only. Transfers are excluded from income and expenses. Each currency is reported separately; no exchange-rate conversion is applied.</p>
    </section>
  );
};
