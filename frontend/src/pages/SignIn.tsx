// Sign in, sign up and one-click demo accounts.
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { Emblem, JOURNEY, JourneyIcon, Sky, SUBLINE, TAGLINE, Wordmark } from "../components/brand/Brand";
import { REPLAY_EVENT } from "../components/brand/IntroSplash";
import { useAuth } from "../context/auth";
import ThemeSwitch from "../components/ThemeSwitch";
import { useApi } from "../hooks/useApi";
import { ROLE_LABEL, ROLE_PROMISE } from "../lib/access";
import type { DemoAccount, Role } from "../types";

const INPUT = "mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-[15px] text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15";
const ROLE_DOT: Record<Role, string> = { company: "from-lime-400 to-emerald-600", authority: "from-cyan-400 to-sky-700", public: "from-amber-300 to-orange-600", analyst: "from-violet-400 to-indigo-700" };

const NEW_ACCOUNTS: { id: "company" | "public"; label: string; hint: string }[] = [
  { id: "company", label: "Investor / planner", hint: "I invest in or plan data centres" },
  { id: "public", label: "Public", hint: "I want to see my district" },
];

/** The free server sleeps when idle, so say whether it is awake. */
function useServer() {
  const [state, setState] = useState<"waking" | "up" | "down">("waking");
  useEffect(() => {
    let alive = true;
    api.presets().then(() => alive && setState("up")).catch(() => alive && setState("down"));
    return () => { alive = false; };
  }, []);
  return state;
}

export default function SignIn() {
  const { signIn, signUp, notice } = useAuth();
  const server = useServer();
  const demos = useApi<DemoAccount[]>(() => api.demoAccounts(), [server === "up"]);
  const [tab, setTab] = useState<"in" | "up">("in");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [district, setDistrict] = useState("");
  const [role, setRole] = useState<"company" | "public">("company");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const regions = useApi(() => api.regions(), [tab === "up"]);

  const attempt = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (e) {
      const message = (e as Error).message;
      setError(/failed to fetch/i.test(message) ? "The server is not reachable yet. Wait a few seconds and try again." : message);
      setBusy(null);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (tab === "in") {
      if (!username.trim() || !password) return setError("Enter your username and password.");
      return void attempt("form", () => signIn(username, password));
    }
    if (name.trim().length < 2) return setError("Enter your name.");
    if (role === "company" && organisation.trim().length < 2) return setError("Enter your organisation name.");
    if (!/^[A-Za-z0-9._-]{3,40}$/.test(username.trim())) return setError("Username: 3 to 40 letters, numbers, dots, dashes or underscores.");
    if (password.length < 8) return setError("Use a password of at least 8 characters.");
    void attempt("form", () => signUp({
      role, username: username.trim(), password, name: name.trim(),
      organisation: role === "company" ? organisation.trim() : null,
      district_id: role === "public" && district ? district : null,
    }));
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.08fr_1fr]">
      {/* brand side */}
      <section className="zv-night relative flex flex-col overflow-hidden px-6 pb-10 pt-6 sm:px-10 lg:min-h-screen lg:pb-56">
        <Sky />
        <img src="/brand/horizon.webp" alt="" className="zv-horizon hidden lg:block" />
        <div className="relative z-10 flex items-center justify-end gap-2">
          <ThemeSwitch id="signin-theme" />
          <button type="button" onClick={() => window.dispatchEvent(new Event(REPLAY_EVENT))} className="rounded-full border border-lime-300/40 bg-white/5 px-4 py-1.5 text-xs font-semibold text-lime-200 backdrop-blur transition hover:bg-white/10">
            ▶ Replay intro
          </button>
        </div>
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center text-center">
          <motion.div initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8 }}>
            <Emblem orbit className="w-40 sm:w-56 lg:w-72" />
          </motion.div>
          <Wordmark className="mt-2 w-64 sm:w-96" />
          <p className="mt-3 text-sm font-medium text-white sm:text-lg"><span className="zv-gradient-text font-semibold">{TAGLINE}</span></p>
          <p className="mt-2 text-[10px] uppercase tracking-[0.38em] text-emerald-100/70 sm:text-xs">{SUBLINE}</p>
          <ol className="mt-8 hidden grid-cols-4 gap-4 sm:grid">
            {JOURNEY.map((label, i) => (
              <motion.li key={label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.15 }} whileHover={{ y: -6 }} className="flex w-24 flex-col items-center gap-2">
                <span className="rounded-2xl border border-lime-300/25 bg-white/5 p-3 text-lime-300 backdrop-blur"><JourneyIcon index={i} className="h-8 w-8" /></span>
                <span className="text-xs leading-4 text-emerald-50">{label}</span>
              </motion.li>
            ))}
          </ol>
        </div>
      </section>

      {/* form side */}
      <main className="flex items-start justify-center bg-[#f5faf7] px-5 py-8 sm:px-10 lg:items-center">
        <div className="w-full max-w-[480px]">
          <h1 className="text-3xl font-bold tracking-tight text-ink">{tab === "in" ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-2 flex items-center gap-2 text-sm text-muted" role="status">
            <span className={`h-2 w-2 rounded-full ${server === "up" ? "bg-ok" : server === "down" ? "bg-breach" : "animate-pulse bg-warning"}`} />
            {server === "up" ? "Server online" : server === "down" ? "Server not reachable yet. It may still be waking up." : "Waking the server. This can take up to a minute."}
          </p>
          {notice && <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{notice}</p>}

          <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-emerald-900/5 p-1" role="tablist" aria-label="Sign in or sign up">
            {([["in", "Sign in"], ["up", "Sign up"]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setError(null); setPassword(""); }} className={`relative rounded-lg py-2.5 text-sm font-semibold ${tab === id ? "text-brand" : "text-slate-600"}`}>
                {tab === id && <motion.span layoutId="auth-tab" className="absolute inset-0 rounded-lg bg-white shadow-sm" />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>

          <form onSubmit={submit} noValidate className="mt-5 space-y-4">
            <AnimatePresence initial={false}>
              {tab === "up" && (
                <motion.div key="extra" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="space-y-4 overflow-hidden">
                  <fieldset>
                    <legend className="text-sm font-semibold text-ink">Account type</legend>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      {NEW_ACCOUNTS.map((a) => (
                        <label key={a.id} className={`cursor-pointer rounded-xl border p-3 transition ${role === a.id ? "border-brand bg-brand-light" : "border-slate-200 bg-white hover:border-brand/40"}`}>
                          <input type="radio" name="account-role" value={a.id} checked={role === a.id} onChange={() => setRole(a.id)} className="sr-only" />
                          <span className="block text-sm font-semibold text-ink">{a.label}</span>
                          <span className="block text-xs text-muted">{a.hint}</span>
                        </label>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-muted">Authority and analyst accounts are issued by the department, so they cannot be self-created.</p>
                  </fieldset>
                  <label className="block text-sm font-semibold text-ink">Your name
                    <input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} />
                  </label>
                  {role === "company" ? (
                    <label className="block text-sm font-semibold text-ink">Organisation name
                      <input className={INPUT} value={organisation} onChange={(e) => setOrganisation(e.target.value)} autoComplete="organization" maxLength={120} />
                    </label>
                  ) : (
                    <label className="block text-sm font-semibold text-ink">Your district <span className="font-normal text-muted">(optional)</span>
                      <select className={INPUT} value={district} onChange={(e) => setDistrict(e.target.value)}>
                        <option value="">Choose later</option>
                        {(regions.data ?? []).map((r) => <option key={String(r.id)} value={String(r.id)}>{String(r.district ?? r.name)}</option>)}
                      </select>
                    </label>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            <label className="block text-sm font-semibold text-ink">Username
              <input id="auth-username" className={INPUT} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" maxLength={40} />
            </label>
            <label className="block text-sm font-semibold text-ink">Password
              <input id="auth-password" type="password" className={INPUT} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={tab === "in" ? "current-password" : "new-password"} maxLength={200} />
            </label>
            {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</p>}
            <motion.button type="submit" disabled={busy !== null} whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} className="h-12 w-full rounded-xl bg-gradient-to-r from-emerald-700 to-teal-600 text-[15px] font-semibold text-white shadow-lg shadow-emerald-700/20 disabled:opacity-60">
              {busy === "form" ? "Please wait…" : tab === "in" ? "Sign in →" : "Create account →"}
            </motion.button>
          </form>

          {(demos.data?.length ?? 0) > 0 && (
            <div className="mt-6">
              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-slate-200" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">or try a demo account</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {demos.data!.map((account, i) => (
                  <motion.button
                    key={account.username}
                    type="button"
                    data-demo={account.username}
                    disabled={busy !== null}
                    onClick={() => void attempt(account.username, () => signIn(account.username, account.password))}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.07 * i }}
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.97 }}
                    className={`flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm hover:border-brand disabled:opacity-60 ${i === demos.data!.length - 1 && i % 2 === 0 ? "sm:col-span-2" : ""}`}
                  >
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-base font-bold text-white ${ROLE_DOT[account.role]}`}>
                      {busy === account.username ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : ROLE_LABEL[account.role].slice(0, 1)}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">{account.organisation ?? ROLE_LABEL[account.role]}</span>
                      <span className="block text-xs leading-4 text-muted">{account.blurb}</span>
                    </span>
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          <details className="mt-5 rounded-xl border border-slate-200 bg-white p-3 text-sm">
            <summary className="cursor-pointer font-semibold text-ink">What can each account see?</summary>
            <ul className="mt-2 space-y-2">
              {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                <li key={r}><span className="font-semibold text-ink">{ROLE_LABEL[r]}:</span> <span className="text-muted">{ROLE_PROMISE[r]}</span></li>
              ))}
            </ul>
          </details>
        </div>
      </main>
    </div>
  );
}
