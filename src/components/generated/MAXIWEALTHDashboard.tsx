import { useMemo, useState } from "react";
import { Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BarChart3, Bell, BriefcaseBusiness, CalendarDays, ChevronDown, CircleDollarSign, FileText, Goal, LayoutDashboard, Landmark, Menu, Plus, ReceiptText, Search, Settings2, ShieldCheck, TrendingUp, Wallet, X, PiggyBank } from "lucide-react";
type Tab = "Overview" | "Transactions" | "Portfolio" | "Accounts" | "Goals" | "Reports" | "Prop Firms";
type ChallengeStatus = "planned" | "purchased" | "phase_1" | "phase_2" | "verification" | "funded" | "failed" | "breached" | "refunded" | "expired" | "cancelled";
type PropChallenge = {
  id: number;
  firm: string;
  challenge: string;
  accountSize: number;
  fee: number;
  status: ChallengeStatus;
  date: string;
};
type Tx = {
  id: number;
  title: string;
  category: string;
  account: string;
  date: string;
  amount: number;
  type: "income" | "expense" | "transfer";
};
const money = (n: number) => new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency: "KES",
  maximumFractionDigits: 2
}).format(n);
const navigation = [{
  label: "Overview",
  icon: LayoutDashboard
}, {
  label: "Transactions",
  icon: ArrowLeftRight
}, {
  label: "Portfolio",
  icon: BriefcaseBusiness
}, {
  label: "Accounts",
  icon: Wallet
}, {
  label: "Goals",
  icon: Goal
}, {
  label: "Reports",
  icon: BarChart3
}, {
  label: "Prop Firms",
  icon: ShieldCheck
}] as const;
export const MAXIWEALTHDashboard = () => {
  const [active, setActive] = useState<Tab>("Overview");
  const [showAdd, setShowAdd] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [challenges, setChallenges] = useState<PropChallenge[]>([]);
  const [challengeForm, setChallengeForm] = useState({
    firm: "",
    challenge: "",
    accountSize: "",
    fee: "",
    status: "purchased" as ChallengeStatus,
    date: "2027-01-01"
  });
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({
    title: "",
    category: "Other",
    account: "Cash",
    amount: "",
    type: "expense" as Tx["type"],
    date: "2027-01-01"
  });
  const totals = useMemo(() => ({
    income: transactions.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0),
    expenses: transactions.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0)
  }), [transactions]);
  const filtered = transactions.filter(t => (t.title + " " + t.category + " " + t.account).toLowerCase().includes(search.toLowerCase()));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.title.trim() || !Number.isFinite(amount) || amount <= 0) return;
    setTransactions(old => [{
      ...form,
      id: Date.now(),
      amount
    }, ...old]);
    setForm({
      title: "",
      category: "Other",
      account: "Cash",
      amount: "",
      type: "expense",
      date: "2027-01-01"
    });
    setShowAdd(false);
    setActive("Transactions");
  };
  const submitChallenge = (e: React.FormEvent) => {
    e.preventDefault();
    const accountSize = Number(challengeForm.accountSize),
      fee = Number(challengeForm.fee);
    if (!challengeForm.firm.trim() || !Number.isFinite(accountSize) || accountSize <= 0 || !Number.isFinite(fee) || fee < 0) return;
    setChallenges(old => [{
      id: Date.now(),
      firm: challengeForm.firm.trim(),
      challenge: challengeForm.challenge.trim(),
      accountSize,
      fee,
      status: challengeForm.status,
      date: challengeForm.date
    }, ...old]);
    setChallengeForm({
      firm: "",
      challenge: "",
      accountSize: "",
      fee: "",
      status: "purchased",
      date: "2027-01-01"
    });
  };
  const selectTab = (t: Tab) => {
    setActive(t);
    setMobileNav(false);
  };
  return <div className="min-h-screen bg-[#080d16] text-slate-100 flex">
  <aside className={`fixed z-40 inset-y-0 left-0 w-[250px] border-r border-white/[0.07] bg-[#0b1220] flex flex-col transition-transform lg:translate-x-0 lg:static ${mobileNav ? "translate-x-0" : "-translate-x-full"}`}>
   <div className="h-[82px] px-6 flex items-center gap-3 border-b border-white/[0.07]"><div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-300 to-amber-600 flex items-center justify-center text-[#17120a]"><CircleDollarSign size={23} /></div><div><div className="font-bold tracking-[0.12em] text-[14px]">iMAX <span className="text-amber-400">FINANCE</span></div><div className="text-[9px] text-slate-500 tracking-[0.12em] mt-1">EVERY SHILLING. EVERY ASSET. EVERY MOVE.</div></div><button className="ml-auto lg:hidden text-slate-400" onClick={() => setMobileNav(false)}><X size={18} /></button></div>
   <div className="px-4 pt-7"><div className="px-3 text-[10px] font-semibold text-slate-500 tracking-[0.18em] mb-3">WORKSPACE</div><nav className="space-y-1">{navigation.map(({
            label,
            icon: Icon
          }) => <button key={label} onClick={() => selectTab(label)} className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm transition ${active === label ? "bg-amber-400/[0.11] text-amber-300 border border-amber-400/15" : "text-slate-400 hover:bg-white/[0.04] hover:text-white"}`}><Icon size={18} /><span>{label}</span>{label === "Transactions" && <span className="ml-auto text-[10px] bg-white/[0.07] px-2 py-0.5 rounded-full">{transactions.length}</span>}</button>)}</nav></div>
   <div className="mt-auto p-4"><div className="rounded-2xl border border-amber-400/15 bg-amber-400/[0.06] p-4"><div className="flex items-center gap-2 text-amber-300 text-xs font-semibold"><ShieldCheck size={15} /> PRIVATE BY DESIGN</div><p className="text-xs leading-5 text-slate-400 mt-2">Your financial records are designed to stay private and accessible only to your account.</p></div><button className="w-full flex items-center gap-3 px-3 py-3 mt-3 text-sm text-slate-500 hover:text-slate-200"><Settings2 size={17} /> Settings</button><div className="border-t border-white/[0.07] pt-4 mt-1 flex items-center gap-3 px-2"><div className="w-9 h-9 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-amber-300">MW</div><div><div className="text-xs font-semibold">My Wealth Space</div><div className="text-[10px] text-slate-500 mt-1">Personal account</div></div><ChevronDown size={15} className="ml-auto text-slate-500" /></div></div>
  </aside>
  {mobileNav && <button aria-label="Close menu overlay" onClick={() => setMobileNav(false)} className="fixed inset-0 z-30 bg-black/60 lg:hidden" />}
  <main className="min-w-0 flex-1">
   <header className="h-[82px] px-4 sm:px-7 lg:px-10 border-b border-white/[0.07] flex items-center justify-between sticky top-0 z-20 bg-[#080d16]/95 backdrop-blur-xl"><div className="flex items-center gap-3"><button className="lg:hidden text-slate-400" onClick={() => setMobileNav(true)}><Menu size={21} /></button><div><div className="text-xs text-slate-500">Personal finance / <span className="text-slate-300">{active}</span></div><h1 className="text-lg sm:text-xl font-semibold mt-1">{active === "Overview" ? "Financial overview" : active}</h1></div></div><div className="flex items-center gap-2 sm:gap-4"><div className="hidden sm:flex items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-xs text-slate-400"><CalendarDays size={14} /> 2027 financial year <ChevronDown size={13} /></div><button className="w-9 h-9 rounded-xl border border-white/[0.08] flex items-center justify-center text-slate-400" aria-label="Notifications"><Bell size={17} /></button><button onClick={() => setShowAdd(true)} className="flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#17130b] px-3 sm:px-4 py-2.5 text-xs font-bold"><Plus size={16} /><span className="hidden sm:inline">Add transaction</span><span className="sm:hidden">Add</span></button></div></header>
   <div className="max-w-[1500px] mx-auto px-4 sm:px-7 lg:px-10 py-7 sm:py-9 pb-28 lg:pb-10">
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7"><div><div className="text-xs uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Your money, made visible</div><h2 className="text-2xl sm:text-3xl font-semibold tracking-tight mt-2">Know where you stand.</h2><p className="text-sm text-slate-500 mt-2">A clear picture of every shilling, every asset and every move.</p></div><div className="text-xs text-slate-500 flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-amber-400" /> Tracking from 01 Jan 2027</div></div>
    <div className="rounded-xl border border-amber-400/15 bg-amber-400/[0.045] px-4 py-3 flex gap-3 items-start mb-6"><ShieldCheck size={17} className="text-amber-300 mt-0.5 shrink-0" /><div className="text-xs leading-5 text-slate-400"><span className="text-amber-200 font-semibold">Initial setup · </span>Connect the secure database before entering real financial records. This preview keeps test entries in temporary page state only.</div></div>
    {active === "Overview" && <>
     <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">{[{
              title: "Total net worth",
              value: money(0),
              sub: "Assets minus liabilities",
              icon: Wallet,
              accent: "text-amber-300"
            }, {
              title: "Total income",
              value: money(totals.income),
              sub: "Recorded in 2027",
              icon: ArrowDownLeft,
              accent: "text-emerald-300"
            }, {
              title: "Total expenses",
              value: money(totals.expenses),
              sub: "Recorded in 2027",
              icon: ArrowUpRight,
              accent: "text-rose-300"
            }, {
              title: "Investment value",
              value: money(0),
              sub: "Latest recorded valuations",
              icon: TrendingUp,
              accent: "text-sky-300"
            }].map(m => <div key={m.title} className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 hover:border-white/[0.12] transition"><div className="flex items-center justify-between"><span className="text-xs text-slate-400">{m.title}</span><div className={`w-9 h-9 rounded-xl bg-white/[0.045] flex items-center justify-center ${m.accent}`}><m.icon size={18} /></div></div><div className="text-2xl font-semibold tracking-tight mt-4 tabular-nums">{m.value}</div><div className="text-[11px] text-slate-500 mt-2">{m.sub}</div></div>)}</div>
     <div className="grid grid-cols-1 xl:grid-cols-[1.55fr_1fr] gap-4 mt-4">
      <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6"><div className="flex items-center justify-between"><div><h3 className="font-semibold text-sm">Cash flow overview</h3><p className="text-xs text-slate-500 mt-1">Income and spending activity</p></div><span className="text-[10px] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-slate-400">2027 · YTD</span></div><div className="h-[210px] flex flex-col items-center justify-center text-center"><div className="w-12 h-12 rounded-2xl bg-white/[0.04] flex items-center justify-center text-slate-500"><BarChart3 size={22} /></div><p className="text-sm text-slate-300 mt-3">Your financial story starts here</p><p className="text-xs text-slate-500 mt-1 max-w-[280px]">Add income and expenses to build your cash flow history and monthly comparisons.</p><button onClick={() => setShowAdd(true)} className="text-xs text-amber-300 hover:text-amber-200 mt-4 font-semibold">Record your first transaction →</button></div><div className="grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-4"><div><div className="text-[10px] text-slate-500">Income recorded</div><div className="text-sm font-semibold text-emerald-300 mt-1">{money(totals.income)}</div></div><div><div className="text-[10px] text-slate-500">Expenses recorded</div><div className="text-sm font-semibold text-rose-300 mt-1">{money(totals.expenses)}</div></div></div></section>
      <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6"><div className="flex items-center justify-between"><div><h3 className="font-semibold text-sm">Financial allocation</h3><p className="text-xs text-slate-500 mt-1">Where your money is held</p></div><PiggyBank size={18} className="text-amber-300" /></div><div className="h-[210px] flex flex-col items-center justify-center text-center"><div className="w-12 h-12 rounded-2xl bg-white/[0.04] flex items-center justify-center text-slate-500"><Landmark size={22} /></div><p className="text-sm text-slate-300 mt-3">No accounts added yet</p><p className="text-xs text-slate-500 mt-1 max-w-[250px]">Add cash, M-Pesa, bank, savings and investment accounts to see your allocation.</p><button onClick={() => setActive("Accounts")} className="text-xs text-amber-300 hover:text-amber-200 mt-4 font-semibold">Set up accounts →</button></div></section>
     </div>
     <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6 mt-4"><div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold text-sm">Recent transactions</h3><p className="text-xs text-slate-500 mt-1">Your latest financial movements</p></div><button onClick={() => setActive("Transactions")} className="text-xs text-amber-300">View all →</button></div>{transactions.length === 0 ? <div className="py-9 text-center"><ReceiptText size={22} className="mx-auto text-slate-600" /><p className="text-sm text-slate-300 mt-3">Nothing recorded yet</p><p className="text-xs text-slate-500 mt-1">Your transactions will appear here once you start tracking.</p></div> : <div className="mt-4 space-y-2">{transactions.slice(0, 5).map(t => <TransactionRow key={t.id} tx={t} />)}</div>}</section>
    </>}
    {active === "Transactions" && <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6"><div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><h3 className="font-semibold">Transaction ledger</h3><p className="text-xs text-slate-500 mt-1">A chronological record of money moving in, out and between accounts.</p></div><button onClick={() => setShowAdd(true)} className="bg-amber-400 text-[#17130b] rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2"><Plus size={15} /> Add transaction</button></div><div className="relative mt-5 max-w-sm"><Search size={15} className="absolute left-3 top-3 text-slate-500" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search transactions..." className="w-full bg-[#080d16] border border-white/[0.08] rounded-xl pl-9 pr-3 py-2.5 text-xs outline-none focus:border-amber-400/50" /></div><div className="mt-5">{filtered.length ? filtered.map(t => <TransactionRow key={t.id} tx={t} />) : <div className="py-14 text-center text-xs text-slate-500">No matching transactions. Start by recording your first movement.</div>}</div></section>}
    {active === "Prop Firms" && <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3"><div><div className="text-[11px] uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Trading operations</div><h2 className="text-2xl font-semibold mt-2">Prop firm tracker</h2><p className="text-sm text-slate-500 mt-2 max-w-2xl">Track evaluations, fees, phase progress and funded accounts separately from personal cash and trading performance.</p></div><div className="text-xs text-slate-500">Challenge records · Preview mode</div></div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Challenges tracked</div><div className="text-2xl font-semibold mt-2">{challenges.length}</div></div><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Fees recorded</div><div className="text-2xl font-semibold mt-2 tabular-nums">{new Intl.NumberFormat("en-KE", {
                  style: "currency",
                  currency: "USD",
                  maximumFractionDigits: 2
                }).format(challenges.reduce((sum, item) => sum + item.fee, 0))}</div><div className="text-[10px] text-slate-600 mt-1">Challenge costs only · USD</div></div><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Funded accounts</div><div className="text-2xl font-semibold mt-2">{challenges.filter(item => item.status === "funded").length}</div><div className="text-[10px] text-slate-600 mt-1">Not counted as personal assets</div></div></div>
      <div className="rounded-2xl border border-amber-400/15 bg-amber-400/[0.045] px-4 py-3 text-xs leading-5 text-slate-400"><span className="font-semibold text-amber-200">Accounting rule · </span>Advertised challenge size is not your money. Fees are costs, while passing a challenge is not income. A funded account is tracked separately from your personal net worth.</div>
      <form onSubmit={submitChallenge} className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6"><div className="mb-4"><h3 className="font-semibold">Add a challenge</h3><p className="text-xs text-slate-500 mt-1">Capture the firm, challenge size, fee and current stage.</p></div><div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"><label className="text-xs text-slate-400">Prop firm<input required value={challengeForm.firm} onChange={e => setChallengeForm(f => ({
                  ...f,
                  firm: e.target.value
                }))} placeholder="e.g. The5ers" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100 outline-none focus:border-amber-400/50" /></label><label className="text-xs text-slate-400">Challenge name / type<input value={challengeForm.challenge} onChange={e => setChallengeForm(f => ({
                  ...f,
                  challenge: e.target.value
                }))} placeholder="e.g. 2-Step evaluation" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100 outline-none focus:border-amber-400/50" /></label><label className="text-xs text-slate-400">Advertised account size (USD)<input required type="number" min="1" step="any" value={challengeForm.accountSize} onChange={e => setChallengeForm(f => ({
                  ...f,
                  accountSize: e.target.value
                }))} placeholder="10000" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100 outline-none focus:border-amber-400/50" /></label><label className="text-xs text-slate-400">Fee paid (USD)<input required type="number" min="0" step="0.01" value={challengeForm.fee} onChange={e => setChallengeForm(f => ({
                  ...f,
                  fee: e.target.value
                }))} placeholder="0.00" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100 outline-none focus:border-amber-400/50" /></label><label className="text-xs text-slate-400">Current status<select value={challengeForm.status} onChange={e => setChallengeForm(f => ({
                  ...f,
                  status: e.target.value as ChallengeStatus
                }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100"><option value="planned">Planned</option><option value="purchased">Purchased</option><option value="phase_1">Phase 1</option><option value="phase_2">Phase 2</option><option value="verification">Verification</option><option value="funded">Funded</option><option value="failed">Failed</option><option value="breached">Breached</option><option value="refunded">Refunded</option><option value="expired">Expired</option><option value="cancelled">Cancelled</option></select></label><label className="text-xs text-slate-400">Purchase / start date<input type="date" value={challengeForm.date} onChange={e => setChallengeForm(f => ({
                  ...f,
                  date: e.target.value
                }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100" /></label></div><div className="flex justify-end mt-4"><button type="submit" className="rounded-xl bg-amber-400 hover:bg-amber-300 text-[#17130b] px-5 py-3 text-xs font-bold flex items-center gap-2"><Plus size={15} /> Add challenge</button></div><p className="text-[10px] text-slate-600 mt-3">Preview only — records are temporary until secure sign-in and database persistence are connected.</p></form>
      <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold">Challenge history</h3><p className="text-xs text-slate-500 mt-1">Active, completed and unsuccessful evaluations.</p></div><span className="text-xs text-slate-500">{challenges.length} records</span></div>{challenges.length === 0 ? <div className="py-12 text-center"><ShieldCheck size={24} className="mx-auto text-slate-600" /><p className="text-sm text-slate-300 mt-3">No challenges recorded</p><p className="text-xs text-slate-500 mt-1">Add your first prop firm challenge above.</p></div> : <div className="mt-4 space-y-3">{challenges.map(item => <div key={item.id} className="rounded-xl border border-white/[0.07] bg-[#080d16] p-4 flex flex-col sm:flex-row sm:items-center gap-3"><div className="min-w-0 flex-1"><div className="text-sm font-semibold">{item.firm}</div><div className="text-xs text-slate-500 mt-1">{item.challenge || "Prop firm challenge"} · {item.date}</div></div><div className="grid grid-cols-2 sm:flex sm:items-center gap-4 text-xs"><div><div className="text-[10px] text-slate-500">Account size</div><div className="font-semibold mt-1">{new Intl.NumberFormat("en-US", {
                        style: "currency",
                        currency: "USD",
                        maximumFractionDigits: 0
                      }).format(item.accountSize)}</div></div><div><div className="text-[10px] text-slate-500">Fee</div><div className="font-semibold mt-1">{new Intl.NumberFormat("en-US", {
                        style: "currency",
                        currency: "USD",
                        maximumFractionDigits: 2
                      }).format(item.fee)}</div></div><span className="capitalize rounded-lg border border-amber-400/20 bg-amber-400/[0.07] text-amber-200 px-3 py-2">{item.status.replace("_", " ")}</span></div></div>)}</div>}</div>
     </section>}
    {active !== "Overview" && active !== "Transactions" && active !== "Prop Firms" && <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-8 sm:p-12 text-center max-w-3xl mx-auto mt-8"><div className="w-14 h-14 rounded-2xl bg-amber-400/[0.09] text-amber-300 flex items-center justify-center mx-auto">{active === "Portfolio" ? <BriefcaseBusiness size={24} /> : active === "Accounts" ? <Wallet size={24} /> : active === "Goals" ? <Goal size={24} /> : <FileText size={24} />}</div><h3 className="text-lg font-semibold mt-5">{active} workspace</h3><p className="text-sm text-slate-500 max-w-md mx-auto mt-2">This module is part of the product architecture. We’ll connect it to the financial database and build its full workflows next.</p><div className="inline-flex items-center gap-2 text-[11px] text-amber-300/80 bg-amber-300/[0.06] rounded-full px-3 py-2 mt-5"><Activity size={13} /> Module planned · Setup pending</div></section>}
   </div>
  </main>
  <nav className="fixed bottom-0 inset-x-0 z-20 lg:hidden bg-[#0b1220]/95 backdrop-blur-xl border-t border-white/[0.08] px-2 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] grid grid-cols-6">{navigation.map(({
        label,
        icon: Icon
      }) => <button key={label} onClick={() => selectTab(label)} className={`flex flex-col items-center gap-1 py-2 text-[9px] ${active === label ? "text-amber-300" : "text-slate-500"}`}><Icon size={18} />{label}</button>)}</nav>
  {showAdd && <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onMouseDown={e => {
      if (e.target === e.currentTarget) setShowAdd(false);
    }}><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#101a2a] shadow-2xl p-5 sm:p-6"><div className="flex items-center justify-between"><div><h3 className="font-semibold text-lg">Add transaction</h3><p className="text-xs text-slate-500 mt-1">Record a financial movement</p></div><button type="button" onClick={() => setShowAdd(false)} className="w-8 h-8 rounded-lg bg-white/[0.05] flex items-center justify-center text-slate-400"><X size={17} /></button></div><div className="grid grid-cols-3 gap-2 mt-5">{(["expense", "income", "transfer"] as const).map(type => <button type="button" key={type} onClick={() => setForm(f => ({
            ...f,
            type
          }))} className={`rounded-xl py-2.5 text-xs capitalize border ${form.type === type ? "border-amber-400/40 bg-amber-400/10 text-amber-300" : "border-white/[0.08] text-slate-400"}`}>{type}</button>)}</div><label className="block text-xs text-slate-400 mt-4">Description<input required value={form.title} onChange={e => setForm(f => ({
            ...f,
            title: e.target.value
          }))} placeholder="e.g. Freelance payment, groceries" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100 outline-none focus:border-amber-400/50" /></label><label className="block text-xs text-slate-400 mt-4">Amount (KES)<input required min="0.01" step="0.01" type="number" value={form.amount} onChange={e => setForm(f => ({
            ...f,
            amount: e.target.value
          }))} placeholder="0.00" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100 outline-none focus:border-amber-400/50" /></label><div className="grid grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Category<select value={form.category} onChange={e => setForm(f => ({
              ...f,
              category: e.target.value
            }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs text-slate-100"><option>Other</option><option>Salary / wages</option><option>Business income</option><option>Trading</option><option>Food</option><option>Transport</option><option>Housing</option><option>Utilities</option><option>Shopping</option><option>Health</option><option>Education</option><option>Transfer</option></select></label><label className="text-xs text-slate-400">Account<select value={form.account} onChange={e => setForm(f => ({
              ...f,
              account: e.target.value
            }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs text-slate-100"><option>Cash</option><option>M-Pesa</option><option>Bank</option><option>Savings</option><option>Investment account</option></select></label></div><label className="block text-xs text-slate-400 mt-4">Date<input required type="date" value={form.date} onChange={e => setForm(f => ({
            ...f,
            date: e.target.value
          }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs text-slate-100" /></label><div className="flex gap-3 mt-6"><button type="button" onClick={() => setShowAdd(false)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs text-slate-300">Cancel</button><button type="submit" className="flex-1 rounded-xl bg-amber-400 hover:bg-amber-300 py-3 text-xs font-bold text-[#17130b]">Add to preview</button></div><p className="text-[10px] text-slate-600 mt-3 text-center">Preview only — this entry is not saved to a database yet.</p></form></div>}
 </div>;
};
function TransactionRow({
  tx
}: {
  tx: Tx;
}) {
  const income = tx.type === "income",
    transfer = tx.type === "transfer";
  return <div className="flex items-center gap-3 py-3 border-b border-white/[0.05] last:border-0"><div className={`w-9 h-9 rounded-xl flex items-center justify-center ${income ? "bg-emerald-400/10 text-emerald-300" : transfer ? "bg-sky-400/10 text-sky-300" : "bg-rose-400/10 text-rose-300"}`}>{income ? <ArrowDownLeft size={16} /> : transfer ? <ArrowLeftRight size={16} /> : <ArrowUpRight size={16} />}</div><div className="min-w-0 flex-1"><div className="text-xs font-medium truncate">{tx.title}</div><div className="text-[10px] text-slate-500 mt-1">{tx.category} · {tx.account} · {tx.date}</div></div><div className={`text-xs font-semibold tabular-nums ${income ? "text-emerald-300" : transfer ? "text-sky-300" : "text-slate-200"}`}>{income ? "+" : transfer ? "↔ " : "−"}{money(tx.amount)}</div></div>;
}