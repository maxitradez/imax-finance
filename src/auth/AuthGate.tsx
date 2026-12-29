import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowRight, BarChart3, BriefcaseBusiness, CheckCircle2, ChevronRight,
  CircleDollarSign, LayoutDashboard, LockKeyhole, ShieldCheck, Target,
  TrendingUp, Wallet, X
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

type AuthView = "home" | "signin" | "signup";

function readAuthView(): AuthView {
  const value = new URLSearchParams(window.location.search).get("auth");
  return value === "signin" || value === "signup" ? value : "home";
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<AuthView>(readAuthView);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function navigate(next: AuthView) {
    const url = next === "home" ? "/" : `/?auth=${next}`;
    window.history.pushState({}, "", url);
    setView(next);
    setError("");
    setMessage("");
  }

  useEffect(() => {
    function onPopState() {
      setView(readAuthView());
      setError("");
      setMessage("");
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!mounted) return;
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      if (view === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        if (data.session) {
          setSession(data.session);
          setMessage("Your account is ready.");
        } else {
          setMessage("Account created. Check your email for the confirmation link, then sign in.");
          navigate("signin");
          setMessage("Account created. Check your email for the confirmation link, then sign in.");
        }
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        setSession(data.session);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-[#080d16] text-slate-300 grid place-items-center text-sm">Preparing your secure workspace…</div>;
  }

  if (!session) {
    if (view === "home") {
      return <LandingPage onCreate={() => navigate("signup")} onLogin={() => navigate("signin")} />;
    }

    if (!isSupabaseConfigured || !supabase) {
      return (
        <AuthShell onHome={() => navigate("home")}>
          <div className="text-center">
            <LockKeyhole className="mx-auto text-emerald-300" size={28} />
            <h1 className="text-xl font-semibold mt-4">Secure connection not configured</h1>
            <p className="text-sm text-slate-400 mt-3 leading-6">The app is waiting for its Supabase project URL and publishable key. Add the two Vite environment variables in the Cloudflare Pages build settings, then redeploy.</p>
          </div>
        </AuthShell>
      );
    }

    return (
      <AuthShell onHome={() => navigate("home")}>
        <div className="text-center">
          <div className="w-12 h-12 rounded-2xl bg-emerald-400/10 text-emerald-300 grid place-items-center mx-auto"><ShieldCheck size={24} /></div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-emerald-300 mt-5 font-semibold">Private financial workspace</p>
          <h1 className="text-2xl font-semibold mt-2">{view === "signin" ? "Welcome back." : "Create your account."}</h1>
          <p className="text-sm text-slate-400 mt-2">iMax Finance · Every shilling. Every asset. Every move.</p>
        </div>
        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <label className="block text-xs text-slate-300">Email address
            <input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className="mt-2 w-full rounded-xl bg-[#080f0c] border border-white/[0.09] px-4 py-3.5 text-sm outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/10" placeholder="you@example.com" />
          </label>
          <label className="block text-xs text-slate-300">Password
            <input type="password" autoComplete={view === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/10 px-4 py-3 text-sm outline-none focus:border-emerald-400/60" placeholder="At least 8 characters" />
          </label>
          {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
          {message && <p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">{message}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-[#06130e] font-bold text-sm py-3.5 shadow-lg shadow-emerald-500/10 transition">{busy ? "Please wait…" : view === "signin" ? "Sign in securely" : "Create account"}</button>
        </form>
        <p className="text-center text-xs text-slate-400 mt-6">
          {view === "signin" ? "New to iMax Finance?" : "Already have an account?"}{" "}
          <button type="button" onClick={() => navigate(view === "signin" ? "signup" : "signin")} className="text-emerald-300 font-semibold">{view === "signin" ? "Create account" : "Sign in"}</button>
        </p>
        <p className="text-[10px] leading-5 text-slate-600 text-center mt-6">Your financial workspace is private to your account.</p>
      </AuthShell>
    );
  }

  return <>{children}</>;
}

function LandingPage({ onCreate, onLogin }: { onCreate: () => void; onLogin: () => void }) {
  const features = [
    { icon: Wallet, title: "Know where your money goes", body: "Keep accounts, income, expenses and budgets organized in one clear view." },
    { icon: TrendingUp, title: "Track your investments", body: "Record assets, valuations and progress as your portfolio changes." },
    { icon: BriefcaseBusiness, title: "Bring trading finances together", body: "Track personal broker balances, deposits, withdrawals and prop firm finances." },
    { icon: Target, title: "Plan with purpose", body: "Set financial goals, monitor liabilities and measure your progress." },
    { icon: BarChart3, title: "See the bigger picture", body: "Understand cash flow, net worth and financial trends through reports." },
    { icon: ShieldCheck, title: "Your own private workspace", body: "Your records stay behind your sign-in and are separated from other users." },
  ];

  return (
    <main className="min-h-screen overflow-hidden bg-[#080d16] text-slate-100">
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <a href="/" className="flex items-center gap-3" aria-label="iMax Finance home">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-emerald-300/20 bg-emerald-300/10 text-emerald-300"><CircleDollarSign size={23} /></span>
          <span className="text-sm font-black tracking-[0.16em]">iMAX <span className="text-emerald-300">FINANCE</span></span>
        </a>
        <nav className="flex items-center gap-2 sm:gap-3">
          <button onClick={onLogin} className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white">Log in</button>
          <button onClick={onCreate} className="rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-bold text-[#06130e] transition hover:bg-emerald-300">Get started <ArrowRight className="ml-1 inline" size={15} /></button>
        </nav>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-14 sm:px-8 sm:pt-20 lg:grid-cols-[1.08fr_0.92fr] lg:gap-16 lg:pb-28">
        <div className="pointer-events-none absolute -left-40 top-0 h-96 w-96 rounded-full bg-emerald-400/[0.07] blur-3xl" />
        <div className="relative">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/[0.07] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Your financial life, in one place</div>
          <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">Take control of every part of your <span className="text-emerald-300">financial life.</span></h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-slate-400 sm:text-lg sm:leading-8">iMax Finance helps you organize your money, track your investments, manage trading finances and understand your progress — all from one private workspace.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button onClick={onCreate} className="rounded-xl bg-emerald-400 px-6 py-3.5 text-sm font-bold text-[#06130e] shadow-lg shadow-emerald-500/10 transition hover:-translate-y-0.5 hover:bg-emerald-300">Create your free account <ArrowRight className="ml-2 inline" size={16} /></button>
            <button onClick={onLogin} className="rounded-xl border border-white/10 bg-white/[0.03] px-6 py-3.5 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.07]">I already have an account</button>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-400" /> One organized workspace</span><span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-400" /> Your chosen base currency</span><span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-400" /> Private sign-in</span></div>
        </div>

        <div className="relative mx-auto w-full max-w-lg">
          <div className="absolute -inset-6 rounded-[2rem] bg-emerald-400/[0.06] blur-2xl" />
          <div className="relative rounded-3xl border border-white/10 bg-[#0d1523] p-4 shadow-2xl shadow-black/40 sm:p-5">
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-4">
              <div><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Your overview</p><p className="mt-1 text-sm font-semibold">Financial command centre</p></div>
              <span className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] text-emerald-300">Illustrative preview</span>
            </div>
            <div className="mt-4 rounded-2xl border border-white/[0.07] bg-[#080d16] p-4">
              <div className="flex items-center justify-between"><span className="text-xs text-slate-400">Net worth</span><LayoutDashboard size={16} className="text-emerald-300" /></div>
              <div className="mt-2 text-3xl font-semibold tracking-tight">Your full picture</div>
              <div className="mt-1 text-xs text-slate-500">Accounts · Investments · Liabilities</div>
              <div className="mt-5 flex h-20 items-end gap-1.5">{[28,38,32,47,42,57,49,68,60,78,70,92,82,100,88,108,96,118,105,130].map((h,i)=><span key={i} className="flex-1 rounded-t-sm bg-gradient-to-t from-emerald-500/20 to-emerald-300/80" style={{height:`${h/1.3}%`}} />)}</div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {[{icon:Wallet,label:"Cash flow",sub:"Income & expenses"},{icon:TrendingUp,label:"Portfolio",sub:"Assets & valuations"},{icon:BriefcaseBusiness,label:"Trading",sub:"Broker & prop accounts"},{icon:Target,label:"Goals",sub:"Plans & progress"}].map(item=><div key={item.label} className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3"><item.icon size={17} className="text-emerald-300" /><p className="mt-3 text-xs font-semibold">{item.label}</p><p className="mt-1 text-[10px] text-slate-500">{item.sub}</p></div>)}
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 text-[11px] text-slate-400"><ShieldCheck size={15} className="text-emerald-400" /> A private workspace for your financial records</div>
          </div>
        </div>
      </section>

      <section className="border-y border-white/[0.06] bg-white/[0.015]">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="max-w-2xl"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">One clear picture</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Your finances are connected. Your tools should be too.</h2><p className="mt-4 text-sm leading-7 text-slate-400">From everyday spending to long-term assets, iMax Finance brings the important pieces together so you can make decisions with better context.</p></div>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{features.map(({icon:Icon,title,body})=><article key={title} className="rounded-2xl border border-white/[0.07] bg-[#0d1523]/80 p-5 transition hover:border-emerald-300/20"><div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-300/10 text-emerald-300"><Icon size={19}/></div><h3 className="mt-5 text-sm font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-400">{body}</p></article>)}</div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="rounded-3xl border border-emerald-300/15 bg-gradient-to-br from-emerald-300/[0.10] to-transparent p-7 sm:p-10 lg:flex lg:items-center lg:justify-between">
          <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">Start with clarity</p><h2 className="mt-3 text-2xl font-semibold sm:text-3xl">Make every shilling count.</h2><p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">Create your account and build a clearer view of where you are — and where you're going.</p></div>
          <button onClick={onCreate} className="mt-7 whitespace-nowrap rounded-xl bg-emerald-400 px-6 py-3.5 text-sm font-bold text-[#06130e] transition hover:bg-emerald-300 lg:mt-0">Get started <ChevronRight className="ml-1 inline" size={16}/></button>
        </div>
      </section>

      <footer className="border-t border-white/[0.07]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span className="font-bold tracking-[0.14em] text-slate-300">iMAX <span className="text-emerald-300">FINANCE</span></span>
          <span>EVERY SHILLING. EVERY ASSET. EVERY MOVE.</span>
          <span>© {new Date().getFullYear()} iMax Finance</span>
        </div>
      </footer>
    </main>
  );
}

function AuthShell({ children, onHome }: { children: React.ReactNode; onHome: () => void }) {
  return (
    <main className="min-h-screen bg-[#070b0a] text-slate-100 flex items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-white/[0.08] bg-[#0d1523] p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="text-sm font-bold tracking-[0.14em]">iMAX <span className="text-emerald-400">FINANCE</span></div>
          <button type="button" onClick={onHome} className="text-xs text-slate-400 hover:text-white">Back to home</button>
        </div>
        {children}
      </section>
    </main>
  );
}
