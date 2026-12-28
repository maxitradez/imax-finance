import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { LockKeyhole, LogOut, ShieldCheck } from "lucide-react";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

type AuthMode = "signin" | "signup";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [membershipReady, setMembershipReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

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

  useEffect(() => {
    let active = true;

    async function activateImaxMembership() {
      if (!session || !supabase) {
        setMembershipReady(false);
        return;
      }

      setMembershipReady(false);
      const { error: membershipError } = await supabase.functions.invoke("register-imax-membership");
      if (!active) return;

      if (membershipError) {
        setError("We couldn't verify your iMax Finance access. Please retry your secure connection.");
        setMembershipReady(false);
      } else {
        setError("");
        setMembershipReady(true);
      }
    }

    void activateImaxMembership();
    return () => {
      active = false;
    };
  }, [session]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      if (mode === "signup") {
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
          setMode("signin");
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

  async function handleSignOut() {
    if (!supabase) return;
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    else setSession(null);
  }

  if (loading) {
    return <div className="min-h-screen bg-[#080d16] text-slate-300 grid place-items-center text-sm">Checking your secure session…</div>;
  }

  if (!isSupabaseConfigured || !supabase) {
    return (
      <AuthShell>
        <div className="text-center">
          <LockKeyhole className="mx-auto text-amber-300" size={28} />
          <h1 className="text-xl font-semibold mt-4">Secure connection not configured</h1>
          <p className="text-sm text-slate-400 mt-3 leading-6">The app is waiting for its Supabase project URL and publishable key. Add the two Vite environment variables in the Cloudflare Pages build settings, then redeploy.</p>
          <p className="text-xs text-slate-500 mt-4">No financial records should be entered until the connection and persistence checks are complete.</p>
        </div>
      </AuthShell>
    );
  }

  if (!session) {
    return (
      <AuthShell>
        <div className="text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-400/10 text-amber-300 grid place-items-center mx-auto"><ShieldCheck size={24} /></div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-amber-300 mt-5 font-semibold">Private financial workspace</p>
          <h1 className="text-2xl font-semibold mt-2">{mode === "signin" ? "Welcome back." : "Create your account."}</h1>
          <p className="text-sm text-slate-400 mt-2">iMax Finance · Every shilling. Every asset. Every move.</p>
        </div>
        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <label className="block text-xs text-slate-300">Email address
            <input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/10 px-4 py-3 text-sm outline-none focus:border-amber-400/60" placeholder="you@example.com" />
          </label>
          <label className="block text-xs text-slate-300">Password
            <input type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/10 px-4 py-3 text-sm outline-none focus:border-amber-400/60" placeholder="At least 8 characters" />
          </label>
          {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
          {message && <p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">{message}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#17130b] font-bold text-sm py-3">{busy ? "Please wait…" : mode === "signin" ? "Sign in securely" : "Create account"}</button>
        </form>
        <p className="text-center text-xs text-slate-400 mt-6">
          {mode === "signin" ? "New to iMax Finance?" : "Already have an account?"}{" "}
          <button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setMessage(""); }} className="text-amber-300 font-semibold">{mode === "signin" ? "Create account" : "Sign in"}</button>
        </p>
        <p className="text-[10px] leading-5 text-slate-600 text-center mt-6">Your account is protected by Supabase authentication and database row-level security.</p>
      </AuthShell>
    );
  }

  if (session && !membershipReady) {
    return (
      <AuthShell>
        <div className="text-center">
          <ShieldCheck className="mx-auto text-amber-300" size={28} />
          <h1 className="text-xl font-semibold mt-4">Securing your workspace</h1>
          <p className="text-sm text-slate-400 mt-3 leading-6">
            {error || "Verifying your iMax Finance membership before opening your financial records…"}
          </p>
          {error && (
            <button
              type="button"
              onClick={() => { setError(""); setMembershipReady(false); void supabase?.functions.invoke("register-imax-membership").then(({ error: retryError }) => {
                if (retryError) setError("We couldn't verify your iMax Finance access. Please try again.");
                else setMembershipReady(true);
              }); }}
              className="mt-5 rounded-xl bg-amber-400 px-4 py-3 text-sm font-semibold text-[#17130b]"
            >
              Retry secure connection
            </button>
          )}
        </div>
      </AuthShell>
    );
  }

  return (
    <>
      {children}
      <button onClick={handleSignOut} className="fixed right-3 bottom-20 lg:bottom-5 z-[60] rounded-xl border border-white/10 bg-[#111c2c] px-3 py-2 text-[11px] text-slate-300 shadow-lg flex items-center gap-2"><LogOut size={14} /> Sign out</button>
    </>
  );
}

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#080d16] text-slate-100 flex items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-white/[0.08] bg-[#0d1523] p-6 sm:p-8 shadow-2xl">
        <div className="text-center font-bold tracking-[0.14em] text-sm">iMAX <span className="text-amber-400">FINANCE</span></div>
        {children}
      </section>
    </main>
  );
}
