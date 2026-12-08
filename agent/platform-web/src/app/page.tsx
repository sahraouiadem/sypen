"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import Logo from "@/components/Logo";
import { Btn } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { signIn, SPACE_HOME, spaceOf, useMe } from "@/lib/session";

export default function SignIn() {
  const router = useRouter();
  const me = useMe();
  const [key, setKey] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (me) router.replace(SPACE_HOME[spaceOf(me.role)]); }, [me, router]);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setBusy(true); setErr("");
    try {
      const m = await signIn(key);
      router.replace(SPACE_HOME[spaceOf(m.role)]);
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 401 ? "This key is not known to the agent service."
        : e instanceof ApiError && e.status === 404 ? "The service does not offer /v1/me yet: it cannot tell which space this key opens."
        : e instanceof ApiError && e.status === 0 ? "The agent service does not answer. Check that it is running."
        : `The agent service refused: ${(e as Error).message}`);
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-navy p-14 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,#1d5fd144,transparent_65%)]" />
        <Logo />
        <div className="relative max-w-lg">
          <h1 className="text-[40px] font-semibold leading-[1.1] tracking-tight">A grid that says what it knows, and what it does not.</h1>
          <p className="mt-5 text-[16px] leading-relaxed text-white/85">Every alert tells a real grid event from a data problem, shows how sure the AI is, who decides, and keeps the trace of every decision.</p>
          <ul className="mt-8 space-y-3 text-[14px] text-white/85">
            <li className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#6fa4ff]" />STEG operator: the live neighbourhood and every case</li>
            <li className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#6fa4ff]" />Technical manager: security of shared knowledge, results</li>
            <li className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#6fa4ff]" />Customer: your own home only, in plain words</li>
          </ul>
        </div>
        <p className="relative text-[12px] text-white/70">TSYP14 Phase 2 · simulated feeder, injected anomalies: not field results.</p>
      </section>
      <section className="flex items-center justify-center bg-canvas p-8">
        <form onSubmit={submit} className="em-in w-full max-w-sm rounded-2xl border border-line bg-white p-8 shadow-pop">
          <div className="mb-6 text-navy lg:hidden"><Logo accent="#1d4ed8" /></div>
          <h2 className="text-[22px] font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1 text-[13.5px] text-muted">Your access key decides which space opens.</p>
          <label htmlFor="key" className="mt-6 block text-[12.5px] font-semibold">Access key</label>
          <input id="key" type="password" autoComplete="off" autoFocus required value={key} onChange={(e) => setKey(e.target.value)}
            aria-describedby={err ? "keyErr" : undefined} className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-[14px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" />
          {err && <p id="keyErr" role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger">{err}</p>}
          <Btn variant="primary" className="mt-5 w-full py-2.5" disabled={busy || !key.trim()}>{busy ? "Checking" : "Open my space"}</Btn>
          <p className="mt-4 text-[12px] leading-relaxed text-muted">The key stays in this browser tab only and is sent to the agent service with every request.</p>
        </form>
      </section>
    </div>
  );
}
