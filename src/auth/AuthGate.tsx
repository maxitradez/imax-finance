import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowRight, BarChart3, BriefcaseBusiness, CheckCircle2, ChevronRight,
  LayoutDashboard, LockKeyhole, ShieldCheck, Target,
  TrendingUp, Wallet
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

type InfoPage = "how-it-works" | "privacy" | "terms" | "disclaimer";
type AuthView = "home" | "signin" | "signup" | "workspace" | InfoPage;

function readAuthView(): AuthView {
  const value = new URLSearchParams(window.location.search).get("auth");
  if (value === "signin" || value === "signup" || value === "home" || value === "workspace") return value === "home" ? "home" : value;
  const page = new URLSearchParams(window.location.search).get("page");
  return page === "how-it-works" || page === "privacy" || page === "terms" || page === "disclaimer" ? page : "home";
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
    const url = next === "home" ? "/?auth=home" : next === "signin" || next === "signup" || next === "workspace" ? `/?auth=${next}` : `/?page=${next}`;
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

  if (view === "how-it-works" || view === "privacy" || view === "terms" || view === "disclaimer") {
    return <PublicInfoPage page={view} onNavigate={navigate} onCreate={() => navigate("signup")} onLogin={() => navigate("signin")} />;
  }

  if (session && view === "home") {
    return <LandingPage onCreate={() => navigate("signup")} onLogin={() => navigate("signin")} onPage={navigate} onWorkspace={() => navigate("workspace")} />;
  }

  if (session && view === "workspace") {
    return <>{children}</>;
  }

  if (!session) {
    if (view === "home") {
      return <LandingPage onCreate={() => navigate("signup")} onLogin={() => navigate("signin")} onPage={navigate} />;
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
        <p className="mt-3 text-center text-[10px] leading-5 text-slate-500">
          {view === "signup" ? "By creating an account, you acknowledge our " : "Please review our "}
          <button type="button" onClick={() => navigate("terms")} className="text-emerald-300 hover:text-emerald-200">Terms</button>
          {" · "}
          <button type="button" onClick={() => navigate("privacy")} className="text-emerald-300 hover:text-emerald-200">Privacy Policy</button>
          {" · "}
          <button type="button" onClick={() => navigate("disclaimer")} className="text-emerald-300 hover:text-emerald-200">Financial Disclaimer</button>
        </p>
      </AuthShell>
    );
  }

  return <>{children}</>;
}

function LandingPage({ onCreate, onLogin, onPage, onWorkspace }: { onCreate: () => void; onLogin: () => void; onPage: (page: AuthView) => void; onWorkspace?: () => void }) {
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
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <a href="/" className="flex shrink-0 items-center gap-3" aria-label="iMax Finance home">
          <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-xl border border-sky-400/20 bg-white/[0.04] p-1.5"><img src="/imax-solutions-mark.svg" alt="iMax Solutions logo" className="h-full w-full object-contain" /></span>
          <span className="text-sm font-black tracking-[0.16em]">iMAX <span className="text-emerald-300">FINANCE</span></span>
        </a>
        <nav className="hidden items-center gap-6 text-xs font-medium text-slate-300 lg:flex">
          <a href="#home" className="hover:text-emerald-300">Home</a><a href="#how-it-works" className="hover:text-emerald-300">How it works</a><a href="#features" className="hover:text-emerald-300">Features</a><a href="#about" className="hover:text-emerald-300">About</a>
        </nav>
        <nav className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button onClick={onLogin} className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white">Log in</button>
          <button onClick={onCreate} className="rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-bold text-[#06130e] transition hover:bg-emerald-300">Get started <ArrowRight className="ml-1 inline" size={15} /></button>
        </nav>
      </header>

      <section id="home" className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-16 pt-10 sm:px-8 sm:pt-14 lg:grid-cols-[0.92fr_1.08fr] lg:gap-10 lg:pb-20">
        <div className="pointer-events-none absolute -left-40 top-0 h-96 w-96 rounded-full bg-emerald-400/[0.07] blur-3xl" />
        <div className="relative">
          <a href="https://imax-solutions.pages.dev/" target="_blank" rel="noreferrer" className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-300/[0.07] px-4 py-2 text-[11px] font-semibold tracking-wide text-emerald-200 transition hover:bg-emerald-300/[0.12]"><span className="grid h-6 w-6 place-items-center rounded-md bg-sky-500/15 text-sky-400 font-black">M</span> A product of iMax Solutions <ArrowRight size={12}/></a>
          <h1 className="max-w-3xl text-4xl font-semibold leading-[1.04] tracking-tight sm:text-5xl lg:text-[4.25rem]">Your money. <span className="text-emerald-300">Your vision.</span> Your future.</h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-slate-400 sm:text-lg sm:leading-8">A focused financial workspace to organize your money, track your investments, manage trading finances and understand your progress — all in one place.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button onClick={onCreate} className="rounded-xl bg-emerald-400 px-6 py-3.5 text-sm font-bold text-[#06130e] shadow-lg shadow-emerald-500/10 transition hover:-translate-y-0.5 hover:bg-emerald-300">Create your account <ArrowRight className="ml-2 inline" size={16} /></button>
            <button onClick={onLogin} className="rounded-xl border border-white/10 bg-white/[0.03] px-6 py-3.5 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.07]">I already have an account</button>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-400" /> One organized workspace</span><span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-400" /> Your chosen base currency</span><span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-emerald-400" /> Private sign-in</span></div>
        </div>

        <div className="relative mx-auto w-full max-w-2xl">
          <div className="absolute -inset-6 rounded-[2rem] bg-emerald-400/[0.10] blur-3xl" />
          <div className="relative min-h-[360px] overflow-hidden rounded-[2rem] border border-white/10 bg-[#101c2b] shadow-2xl shadow-black/50 sm:min-h-[500px]">
            <img src="https://images.unsplash.com/photo-1755182740856-618bafd66566?auto=format&fit=crop&fm=jpg&ixid=NHwxMjA3fDA%3D&ixlib=rb-4.1.0&q=60&w=3000" alt="Modern glass office tower representing financial ambition and progress" className="absolute inset-0 h-full w-full object-cover object-center" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050b12] via-[#06101b]/25 to-[#06101b]/10" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-[#07140f]/75 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-200 backdrop-blur">Built by iMax Solutions</span>
              <p className="mt-4 max-w-md text-2xl font-semibold leading-tight text-white sm:text-3xl">A clearer view of everything you're building.</p>
              <p className="mt-3 max-w-sm text-sm leading-6 text-slate-200">One place for your everyday finances, assets and trading-related records.</p>
            </div>
            <div className="absolute right-5 top-5 rounded-2xl border border-white/20 bg-[#07111d]/70 px-4 py-3 backdrop-blur-md">
              <div className="text-[10px] font-bold tracking-[0.18em] text-slate-300">iMAX</div><div className="text-sm font-black tracking-[0.12em] text-emerald-300">FINANCE</div>
            </div>
          </div>
          <p className="mt-2 text-right text-[10px] text-slate-600">Architecture photo by Simon Clotour / Unsplash</p>
        </div>
      </section>

      <section id="features" className="border-y border-white/[0.06] bg-white/[0.015]">
        <div id="how-it-works" className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="max-w-2xl"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">One clear picture</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Your finances are connected. Your tools should be too.</h2><p className="mt-4 text-sm leading-7 text-slate-400">From everyday spending to long-term assets, iMax Finance brings the important pieces together so you can make decisions with better context.</p></div>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{features.map(({icon:Icon,title,body})=><article key={title} className="rounded-2xl border border-white/[0.07] bg-[#0d1523]/80 p-5 transition hover:border-emerald-300/20"><div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-300/10 text-emerald-300"><Icon size={19}/></div><h3 className="mt-5 text-sm font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-400">{body}</p></article>)}</div>
        </div>
      </section>

      <section id="about" className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="grid gap-6 rounded-3xl border border-sky-400/15 bg-gradient-to-br from-sky-400/[0.08] via-[#0d1523] to-emerald-400/[0.06] p-7 sm:p-10 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">The company behind the product</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">A product of <span className="text-white">iMax Solutions.</span></h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">iMax Finance is developed by iMax Solutions, a digital solutions company building practical web experiences and business tools. Finance is one part of a wider commitment to useful, thoughtfully built technology.</p>
            <p className="mt-4 text-sm font-medium text-slate-300">Your Business. Our Digital Solutions.</p>
          </div>
          <a href="https://imax-solutions.pages.dev/" target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-300/25 bg-sky-300/[0.08] px-5 py-3 text-sm font-semibold text-sky-200 transition hover:bg-sky-300/[0.14]">Visit iMax Solutions <ArrowRight size={15}/></a>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 pb-16 sm:px-8 sm:pb-20">
        <div className="rounded-3xl border border-emerald-300/15 bg-gradient-to-br from-emerald-300/[0.10] to-transparent p-7 sm:p-10 lg:flex lg:items-center lg:justify-between">
          <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">Start with clarity</p><h2 className="mt-3 text-2xl font-semibold sm:text-3xl">Make every shilling count.</h2><p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">Create your account and build a clearer view of where you are — and where you're going.</p></div>
          <button onClick={onCreate} className="mt-7 whitespace-nowrap rounded-xl bg-emerald-400 px-6 py-3.5 text-sm font-bold text-[#06130e] transition hover:bg-emerald-300 lg:mt-0">Get started <ChevronRight className="ml-1 inline" size={16}/></button>
        </div>
      </section>

      <footer className="border-t border-white/[0.07]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex flex-wrap items-center gap-3"><span className="font-bold tracking-[0.14em] text-slate-300">iMAX <span className="text-emerald-300">FINANCE</span></span><span className="text-[10px] text-slate-600">A product of <a className="text-sky-400 hover:text-sky-300" href="https://imax-solutions.pages.dev/" target="_blank" rel="noreferrer">iMax Solutions</a></span></div>
          <span>EVERY SHILLING. EVERY ASSET. EVERY MOVE.</span>
          <div className="flex flex-wrap gap-x-4 gap-y-2"><button onClick={() => onPage("how-it-works")} className="hover:text-emerald-300">How it works</button><button onClick={() => onPage("privacy")} className="hover:text-emerald-300">Privacy</button><button onClick={() => onPage("terms")} className="hover:text-emerald-300">Terms</button><button onClick={() => onPage("disclaimer")} className="hover:text-emerald-300">Disclaimer</button></div><span>© {new Date().getFullYear()} iMax Finance</span>
        </div>
      </footer>
    </main>
  );
}


function PublicInfoPage({ page, onNavigate, onCreate, onLogin }: { page: InfoPage; onNavigate: (page: AuthView) => void; onCreate: () => void; onLogin: () => void }) {
  const pages: Record<InfoPage, { eyebrow: string; title: string; intro: string; sections: { heading: string; body: string; bullets?: string[] }[] }> = {
    "how-it-works": {
      eyebrow: "A clearer financial picture",
      title: "How iMax Finance works",
      intro: "iMax Finance is a personal financial recordkeeping workspace. Bring your day-to-day money, assets, goals and trading-related finances into one place, then use the summaries to understand your position.",
      sections: [
        { heading: "1. Create your private workspace", body: "Register with your email address and sign in to your own account. Your workspace is designed for your records, not for sharing financial information publicly." },
        { heading: "2. Choose your base currency", body: "Select the currency you want to use for your overall financial view. You can also record accounts and assets in their own currencies where supported." },
        { heading: "3. Add your financial records", body: "Create cash and bank accounts, record income and expenses, set budgets and goals, and add assets or liabilities. You enter and maintain the information; iMax Finance does not automatically connect to your bank or broker." },
        { heading: "4. Track trading-related finances", body: "Record personal trading account deposits, withdrawals and balance adjustments, and keep track of prop firm challenge fees, refunds and payouts. iMax Finance is not a trade journal and does not execute trades." },
        { heading: "5. Review your progress", body: "Use your overview, net worth and reports to see the information you have recorded in one place. Check entries and exchange rates before relying on any summary." },
      ],
    },
    privacy: {
      eyebrow: "Your information",
      title: "Privacy policy",
      intro: "This page explains, at a high level, how iMax Finance handles information entered into the service. It should be reviewed and completed with the service operator's actual contact, retention and data-request procedures before public launch.",
      sections: [
        { heading: "Information you provide", body: "When you register, the service processes your email address and authentication information. When you use the workspace, you may enter financial records such as account names and balances, transactions, budgets, goals, assets, liabilities, investment valuations and trading or prop firm records." },
        { heading: "How information is used", body: "Information is used to provide the workspace, display your financial summaries and reports, maintain your account, and support the security and operation of the service." },
        { heading: "Service providers", body: "iMax Finance uses Supabase for authentication and application data services, and Cloudflare Pages to host and deliver the web application. Those providers may process technical information as needed to provide their services and are subject to their own terms and privacy documentation." },
        { heading: "Your choices and responsibilities", body: "Only enter information you are comfortable storing in the service. Do not enter bank passwords, PINs, full payment-card details, recovery phrases or other credentials. Keep your sign-in details private and use a strong, unique password." },
        { heading: "Security, retention and requests", body: "Reasonable technical safeguards are used, but no internet service can guarantee absolute security. Records may be retained while your account is in use and as needed to operate, secure or resolve issues with the service. A dedicated privacy contact and clear account-deletion/data-request process must be published before broad public launch." },
        { heading: "Changes to this policy", body: "This policy may be updated as the service and its providers change. The latest version will be made available on this page." },
      ],
    },
    terms: {
      eyebrow: "Using the service",
      title: "Terms of use",
      intro: "By accessing iMax Finance, you agree to use it responsibly and understand the limits of a personal financial recordkeeping tool.",
      sections: [
        { heading: "What the service provides", body: "iMax Finance provides tools to record, organise and review financial information that you choose to enter. Features may change, be unavailable or be updated as the product develops." },
        { heading: "Your account", body: "You are responsible for the accuracy of information you enter, keeping your login credentials secure, and activity carried out through your account. Do not attempt to access another person's account or data." },
        { heading: "No financial services or advice", body: "iMax Finance is not a bank, payment provider, broker, investment manager, lender, tax adviser or legal adviser. It does not hold, transfer or invest your money, execute trades, or recommend specific financial products." },
        { heading: "Accuracy and availability", body: "Dashboards, totals, reports and currency conversions depend on the information and rates entered or available in the service. They may contain errors or delays. Verify important figures independently and keep your own records where necessary." },
        { heading: "Acceptable use", body: "Do not misuse the service, interfere with its operation, attempt to bypass security controls, or upload unlawful, harmful or misleading content." },
        { heading: "Updates and termination", body: "We may update these terms and may suspend access where reasonably necessary to protect the service, users or its security. Continued use after an updated version is published means you accept the revised terms." },
      ],
    },
    disclaimer: {
      eyebrow: "Important information",
      title: "Financial disclaimer",
      intro: "iMax Finance is an organisational and recordkeeping tool. It is not a source of professional financial advice.",
      sections: [
        { heading: "Not financial, investment, tax or legal advice", body: "Nothing in iMax Finance, its reports, labels, calculations or educational descriptions should be treated as a personal recommendation or professional advice. Consider your own circumstances and consult a suitably qualified professional where needed." },
        { heading: "No investment recommendations or guarantees", body: "The service does not recommend buying, selling or holding any asset, currency, security or trading account. It does not guarantee investment results, trading profits, funding outcomes or financial progress." },
        { heading: "User-entered information", body: "You are responsible for the information you enter, including balances, valuations, transaction dates, fees, payouts and exchange rates. Incorrect or incomplete inputs can produce misleading totals and reports." },
        { heading: "Trading and prop firm records", body: "Trading-account and prop-firm features are for tracking financial movements and records only. They do not provide signals, execute orders, assess whether a trade is suitable, or guarantee a prop firm's payment or refund." },
        { heading: "Independent verification", body: "Always verify balances, fees, exchange rates, tax obligations and provider statements against the original source before making a financial decision." },
      ],
    },
  };
  const content = pages[page];
  const navItems: { label: string; value: InfoPage }[] = [
    { label: "How it works", value: "how-it-works" },
    { label: "Privacy", value: "privacy" },
    { label: "Terms", value: "terms" },
    { label: "Disclaimer", value: "disclaimer" },
  ];
  return (
    <main className="min-h-screen bg-[#080d16] text-slate-100">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-5 sm:px-8">
        <button onClick={() => onNavigate("home")} className="flex items-center gap-3 text-left">
          <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-xl border border-sky-400/20 bg-white/[0.04] p-1.5"><img src="/imax-solutions-mark.svg" alt="iMax Solutions logo" className="h-full w-full object-contain" /></span>
          <span className="text-sm font-black tracking-[0.16em]">iMAX <span className="text-emerald-300">FINANCE</span></span>
        </button>
        <div className="flex items-center gap-2">
          <button onClick={onLogin} className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5">Log in</button>
          <button onClick={onCreate} className="rounded-xl bg-emerald-400 px-3 py-2.5 text-xs font-bold text-[#06130e] hover:bg-emerald-300">Get started</button>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-5 pb-16 pt-8 sm:px-8 sm:pt-14">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">{content.eyebrow}</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{content.title}</h1>
          <p className="mt-5 text-base leading-8 text-slate-400">{content.intro}</p>
        </div>
        <nav aria-label="Information pages" className="mt-9 flex flex-wrap gap-2 border-b border-white/[0.08] pb-5">
          {navItems.map(item => <button key={item.value} onClick={() => onNavigate(item.value)} className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${page === item.value ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-200" : "border-white/[0.07] text-slate-400 hover:bg-white/5 hover:text-white"}`}>{item.label}</button>)}
        </nav>
        <div className="mt-8 grid gap-4">
          {content.sections.map((section, index) => <section key={section.heading} className="rounded-2xl border border-white/[0.07] bg-[#0d1523]/80 p-5 sm:p-7">
            <div className="flex items-start gap-4">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-300/10 text-xs font-bold text-emerald-300">{String(index + 1).padStart(2, "0")}</span>
              <div><h2 className="text-base font-semibold">{section.heading}</h2><p className="mt-3 text-sm leading-7 text-slate-400">{section.body}</p>{section.bullets && <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-400">{section.bullets.map(item => <li key={item}>{item}</li>)}</ul>}</div>
            </div>
          </section>)}
        </div>
        <div className="mt-8 rounded-2xl border border-amber-300/15 bg-amber-300/[0.04] p-5 text-xs leading-6 text-slate-400">
          These pages are product information and draft terms, not legal advice. Before opening iMax Finance broadly to the public, have the privacy and terms wording reviewed for the jurisdictions where the service will operate and publish an official privacy contact and data-request process.
        </div>
      </div>
      <footer className="border-t border-white/[0.07]">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-5 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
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
