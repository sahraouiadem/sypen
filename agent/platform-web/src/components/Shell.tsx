"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { useReplay } from "@/lib/hooks";
import { LiveProvider, useLive } from "@/lib/live";
import { isAdmin, signOut, SPACE_HOME, spaceOf, spacesOf, useMe, type Space } from "@/lib/session";
import { dataClock } from "@/lib/domain";
import { cx } from "./ui";
import Logo from "./Logo";
import { ConsentGate } from "./Consent";

const NAV: Record<Space, { label: string; href: string }[]> = {
  steg: [
    { label: "Live neighbourhood", href: "/steg/" }, { label: "Cases", href: "/steg/cases/" }, { label: "Noosphere", href: "/steg/noosphere/" },
    { label: "Client requests", href: "/steg/requests/" }, { label: "Work orders", href: "/steg/workorders/" },
    { label: "History", href: "/steg/history/" }, { label: "Test lab", href: "/steg/lab/" },
  ],
  manager: [{ label: "Security", href: "/manager/" }, { label: "Cases", href: "/steg/cases/" }, { label: "Results", href: "/manager/results/" }],
  customer: [{ label: "My home", href: "/customer/" }, { label: "Alerts on my home", href: "/customer/messages/" }, { label: "Requests to STEG", href: "/customer/requests/" }, { label: "My equipment", href: "/customer/equipment/" }, { label: "Weekly report", href: "/customer/report/" }],
};
const SPACE_NAME: Record<Space, string> = { steg: "STEG · Operator", manager: "Technical manager", customer: "Customer space" };

/** The space the current path belongs to. A technical manager reads cases under /steg but stays in the manager space. */
function spaceOfPath(path: string, role: string): Space {
  if (!isAdmin({ role, house: null, display: "" })) return spaceOf(role);
  return path.startsWith("/manager") ? "manager" : path.startsWith("/customer") ? "customer" : "steg";
}

function LiveClock() {
  const { link } = useLive();
  const rep = useReplay();
  const t = rep.data?.position || rep.data?.summary?.time;
  // a connected link with a finished replay is not "Live": say what the replay is doing
  const rs = rep.data?.state;
  const state = link === "down" ? "Disconnected" : link === "connecting" ? "Connecting" : rs === "running" || (!rs && link === "live") ? "Live" : rs ? `Stream ${rs}` : "Idle";
  return (
    <span className="flex items-center gap-2 text-[13px] text-white/85" aria-live="polite">
      <span aria-hidden className={cx("h-2 w-2 rounded-full", state === "Live" ? "bg-emerald-400 em-live" : state === "Disconnected" ? "bg-red-400" : "bg-slate-400")} />
      <span className="num">{state}{t ? ` · ${dataClock(t)}` : ""}</span>
    </span>
  );
}

function Bar({ space, name, role }: { space: Space; name: string; role: string }) {
  const path = usePathname();
  const router = useRouter();
  const me = useMe();
  const active = (href: string) => (href === SPACE_HOME[space] ? path === href : path.startsWith(href) || (href === "/steg/cases/" && path.startsWith("/steg/case/")));
  return (
    <header className="sticky top-0 z-40 bg-navy text-white shadow-[0_1px_0_rgb(255,255,255,0.06)]">
      <div className="mx-auto flex h-14 max-w-[1500px] items-center gap-6 px-6">
        <Link href={SPACE_HOME[space]} className="shrink-0 text-white" aria-label="EnergyMind home"><Logo /></Link>
        <span className="hidden border-l border-white/15 pl-6 text-[13px] text-white/70 lg:block">{SPACE_NAME[space]}</span>
        <nav aria-label="Main" className="flex h-full flex-1 items-stretch gap-1">
          {NAV[space].map((n) => (
            <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined}
              className={cx("relative flex items-center px-3 text-[13.5px] font-medium transition-colors", active(n.href) ? "text-white" : "text-white/70 hover:text-white")}>
              {n.label}
              {active(n.href) && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-t bg-[#6fa4ff]" />}
            </Link>
          ))}
        </nav>
        {isAdmin(me) && (
          <label className="flex items-center gap-2 text-[12.5px] text-white/70">Space
            <select value={space} onChange={(e) => router.push(SPACE_HOME[e.target.value as Space])}
              className="rounded-md border border-white/20 bg-navy-2 px-2 py-1 text-white">
              {spacesOf(me).map((s) => <option key={s} value={s}>{s === "steg" ? "STEG" : s === "manager" ? "Manager" : "Customer"}</option>)}
            </select>
          </label>
        )}
        {space !== "customer" && <LiveClock />}
        <span className="text-[13px] text-white/85">{name}<span className="sr-only"> ({role})</span></span>
        <button onClick={() => { signOut(); router.replace("/"); }}
          className="rounded-lg border border-white/25 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-white/10">Sign out</button>
      </div>
    </header>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const me = useMe();
  const path = usePathname();
  const router = useRouter();
  const space = me ? spaceOfPath(path, me.role) : null;
  const allowed = me ? (isAdmin(me) || path.startsWith(SPACE_HOME[spaceOf(me.role)]) || (me.role === "tech_manager" && path.startsWith("/steg/case"))) : false;

  // the hydration render sees the server snapshot (no session): never redirect from it, or a deep link lands on home
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);

  useEffect(() => {
    if (!hydrated) return;
    if (!me) router.replace("/");
    else if (!allowed) router.replace(SPACE_HOME[spaceOf(me.role)]);
  }, [hydrated, me, allowed, router]);

  if (!me || !space || !allowed) return <p role="status" className="p-10 text-center text-muted">Opening the platform</p>;
  return (
    <LiveProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      <Bar space={space} name={me.display || me.role} role={me.role} />
      <main id="main" className="mx-auto max-w-[1500px] px-6 pb-16 pt-6">{children}</main>
      {space === "customer" && me.role === "client" && <ConsentGate />}
      <footer className="mx-auto max-w-[1500px] px-6 pb-8 text-[12px] text-muted">
        EnergyMind trust layer for a smart-metered neighbourhood. Simulated SimBench feeder adapted to Tunisia, injected anomalies: not field results.
      </footer>
    </LiveProvider>
  );
}
