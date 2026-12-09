"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ConsentCard } from "@/components/Consent";
import TimeChart from "@/components/TimeChart";
import { Async, Card, CardHead, Chip, Kpi, Seg, Unavailable } from "@/components/ui";
import type { Home, Messages, Series } from "@/lib/customer";
import { useGet } from "@/lib/hooks";
import { ago } from "@/lib/words";

const HomeScene = dynamic(() => import("@/scene/HomeScene"), { ssr: false, loading: () => <div className="h-[400px] animate-pulse rounded-xl bg-slate-100" /> });
type Range = "3" | "24" | "168";
const f = (x: number | null | undefined, d = 1) => (x == null ? "n/a" : x.toFixed(d));
const hhmm = (iso?: string) => (iso ? iso.slice(11, 16) : "");

function Consumption() {
  const [range, setRange] = useState<Range>("24");
  const q = useGet<Series>(`/v1/customer/series?hours=${range}`, { refetchMs: 30000 });
  const lines = useMemo(() => (q.data?.main_kw ? [{ label: "My consumption", values: q.data.main_kw, color: "#1d5fd1", fill: true },
    ...(q.data.pv_kw ? [{ label: "My solar production", values: q.data.pv_kw, color: "#e8a317" }] : [])] : []), [q.data]);
  return (
    <Card>
      <CardHead title="My consumption" note={q.data?.pv_kw ? "Your own meter, and your solar panels." : "Your own meter only."} right={<Seg<Range> label="Time range" value={range} onChange={setRange} options={[["3", "3 h"], ["24", "24 h"], ["168", "7 days"]]} />} />
      <div className="p-4">
        <Async q={q} what="your consumption">{(d) => d.main_kw ? <TimeChart t={d.t} lines={lines} unit="kW" height={220} /> : <Unavailable what="your consumption" reason={d.missing.main ?? "the meter sent no power reading"} />}</Async>
      </div>
    </Card>
  );
}

export default function MyHome() {
  const home = useGet<Home>("/v1/customer/home", { refetchMs: 10000 });
  const msgs = useGet<Messages>("/v1/customer/messages", { refetchMs: 15000 });
  const m = msgs.data?.messages ?? [];
  const fresh = m.filter((x) => x.status === "open" && !x.reply).length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight">My home</h1>
        <p className="mt-1 text-[13.5px] text-muted">Your own meter only. Your neighbours cannot see your readings, and you cannot see theirs.</p>
      </div>

      <div className="relative">
        <Async q={home} what="your home">{(h) => (
          <>
            <HomeScene kw={h.now?.kw ?? null} pv={h.equipment.has_pv} battery={h.equipment.has_battery} height={400} />
            <div className="absolute left-4 top-4 rounded-xl border border-line bg-white/95 px-4 py-3 shadow-card backdrop-blur">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">Your home now</p>
              <p className="num mt-0.5 text-[28px] font-semibold leading-none">{h.now ? `${h.now.kw.toFixed(2)} kW` : "n/a"}</p>
              <p className="mt-1.5 text-[12.5px] font-medium text-warn">{msgs.data ? (fresh ? `${fresh} message${fresh === 1 ? "" : "s"} from STEG to read` : "No new message") : ""}</p>
              {!h.now && <p className="mt-1 text-[12px] text-muted">No live reading yet.</p>}
            </div>
            <div className="absolute bottom-4 left-4 flex gap-2">
              {h.equipment.has_pv && <Chip tone="info">Solar roof</Chip>}
              {h.equipment.has_battery && <Chip tone="ok">Battery</Chip>}
            </div>
          </>
        )}</Async>
      </div>

      <Card>
        <CardHead title="Alerts on my home" note={<span className="num">{fresh} to read</span>} right={<Link href="/customer/messages/" className="font-medium text-brand hover:underline">All alerts</Link>} />
        <Async q={msgs} what="your messages">{() => m.length ? (
          <ul>
            {m.slice(0, 6).map((x) => (
              <li key={x.id}>
                <Link href={`/customer/message/?id=${encodeURIComponent(x.id)}`} className="flex items-start justify-between gap-4 border-b border-l-[3px] border-b-line border-l-warn-bar px-5 py-3.5 last:border-b-0 hover:bg-brand-soft/40">
                  <span><b className="block text-[14.5px]">{x.title}</b><span className="mt-0.5 block text-[13.5px] text-muted">{x.what_happened}</span>{x.status === "open" && !x.reply && <Chip tone="warn" className="mt-2">your answer is welcome</Chip>}</span>
                  <span className="num shrink-0 text-[12px] text-muted">{ago(x.at) || "just now"}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="p-5 text-[13.5px] text-muted">No message. When the agent finds something on your home it writes to you here, in plain words.</p>}</Async>
      </Card>

      <Async q={home} what="your figures">{(h) => {
        const ep = h.evening_peak, v = h.supply_voltage;
        return (
          <>
            <div className="grid grid-cols-4 gap-4">
              <Kpi label="Last 24 hours" value={h.kwh_24h == null ? "n/a" : `${f(h.kwh_24h)} kWh`} sub={h.export_kwh_24h ? `${f(h.export_kwh_24h)} kWh sent back to the grid` : "taken from the grid"} />
              <Kpi label="Highest draw" value={h.highest_draw ? `${f(h.highest_draw.kw, 2)} kW` : "n/a"} sub={h.highest_draw ? `at ${hhmm(h.highest_draw.at)}` : undefined} />
              <Kpi label="In the evening peak" value={ep?.share == null ? "n/a" : `${f(ep.share * 100, 0)} %`} sub={ep ? `of your energy, ${ep.from_h}:00 to ${ep.to_h}:00` : undefined} />
              <Kpi label="Supply voltage" value={v ? `${f(v.now_v, 0)} V` : "n/a"} tone={v && !v.within_band ? "warn" : undefined} sub={v ? `${v.within_band ? "within" : "outside"} ${v.band[0]} to ${v.band[1]} V` : undefined} />
            </div>
            <Card>
              <CardHead title="For your bill and for the neighbourhood" note="Computed from your own readings, nothing else." />
              <div className="grid grid-cols-2 gap-3 p-5">
                {h.advice.map((a) => <div key={a.kind} className="rounded-lg bg-slate-50 px-4 py-3.5"><p className="text-[14px] leading-relaxed">{a.text}</p></div>)}
                {!h.advice.length && <p className="text-[13.5px] text-muted">Nothing to suggest right now: your use looks balanced.</p>}
              </div>
            </Card>
          </>
        );
      }}</Async>
      <Consumption />
      <ConsentCard />
    </div>
  );
}
