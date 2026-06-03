"use client";

import type { Session } from "@supabase/supabase-js";
import { GitBranch, Loader2, Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { hasSupabaseConfig, supabase } from "@/lib/supabase";

type AuthGateRenderProps = {
  session: Session;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSignOut: () => void;
};

type AuthGateProps = {
  children: (props: AuthGateRenderProps) => ReactNode;
};

export function AuthGate({ children }: AuthGateProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    if (!hasSupabaseConfig) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const actionLabel = useMemo(
    () => (authMode === "signin" ? "Sign in" : "Create account"),
    [authMode],
  );

  async function handleAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const response =
      authMode === "signin"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });

    setSubmitting(false);

    if (response.error) {
      setError(response.error.message);
      return;
    }

    if (authMode === "signup" && !response.data.session) {
      setError("Check your email to confirm the new account, then sign in.");
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f3f3f1] text-[#070707]">
        <Loader2 className="h-5 w-5 animate-spin text-black/48" aria-hidden="true" />
      </main>
    );
  }

  if (!hasSupabaseConfig) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f3f3f1] px-4 text-[#070707]">
        <section className="w-full max-w-md rounded-[0.8rem] border border-black/[0.06] bg-white p-6 shadow-[0_24px_80px_rgba(7,7,7,0.08)]">
          <h1 className="text-3xl font-black tracking-[-0.04em]">Branchr</h1>
          <p className="mt-3 text-sm leading-6 text-black/55">
            Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
            to start the app.
          </p>
        </section>
      </main>
    );
  }

  if (session) {
    return children({
      session,
      darkMode,
      onToggleDarkMode: () => setDarkMode((value) => !value),
      onSignOut: () => supabase.auth.signOut(),
    });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f3f3f1] px-4 py-10 text-[#070707]">
      <section className="w-full max-w-md rounded-[0.8rem] border border-black/[0.06] bg-white p-6 shadow-[0_24px_80px_rgba(7,7,7,0.08)]">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-[#070707] text-white">
              <GitBranch className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-5xl font-black leading-[0.95] tracking-[-0.045em]">
              Branchr
            </h1>
            <p className="mt-3 text-sm leading-6 text-black/55">
              Branch your thinking. Each path stays clean.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDarkMode((value) => !value)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] text-black/58 hover:bg-black/[0.05] hover:text-black"
            aria-label="Toggle dark mode"
          >
            {darkMode ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <form className="space-y-4" onSubmit={handleAuth}>
          <label className="block text-sm font-medium">
            Email
            <input
              className="mt-2 w-full rounded-full border border-black/[0.08] bg-[#f8f8f6] px-3 py-2 text-sm outline-none ring-black/20 transition focus:ring-2"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoComplete="email"
            />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input
              className="mt-2 w-full rounded-full border border-black/[0.08] bg-[#f8f8f6] px-3 py-2 text-sm outline-none ring-black/20 transition focus:ring-2"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              autoComplete={
                authMode === "signin" ? "current-password" : "new-password"
              }
              minLength={6}
            />
          </label>
          {error ? (
            <p className="rounded-[0.7rem] border border-ember-500/30 bg-ember-400/10 px-3 py-2 text-sm text-ember-500">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#070707] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            {actionLabel}
          </button>
        </form>

        <button
          type="button"
          onClick={() =>
            setAuthMode((mode) => (mode === "signin" ? "signup" : "signin"))
          }
          className="mt-5 w-full rounded-full border border-black/10 px-4 py-2 text-sm font-semibold text-black/62 transition hover:bg-black/[0.04] hover:text-black"
        >
          {authMode === "signin"
            ? "Need an account?"
            : "Already have an account?"}
        </button>
      </section>
    </main>
  );
}
