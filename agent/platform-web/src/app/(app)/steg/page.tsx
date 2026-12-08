"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import AlertsColumn, { openForSteg } from "@/components/Alerts";
import TimeChart from "@/components/TimeChart";
import { Async, Card, CardHead, Kpi, PageTitle } from "@/components/ui";
import { headline, kindOf, urgency, who } from "@/lib/domain";
import { useGet, useReplay } from "@/lib/hooks";
import type { Feeder, Incident, TrafoSeries } from "@/lib/types";
import { why } from "@/lib/api";
import type { HouseInfo, Level } from "@/scene/LiveScene";
import dynamic from "next/dynamic";

// the three.js scene is client-only and loads on its own
const Scene = dynamic(() => import("@/scene/LiveScene"), { ssr: false, loading: () => <div className="h-[600px] animate-pulse rounded-xl bg-slate-100" /> });

export default function LivePage() {
  const router = useRouter();
  const inc = useGet<Incident[]>("/v1/platform/incidents", { refetchMs: 8000 });
  const feeder = useGet<Feeder>("/v1/platform/feeder", { refetchMs: 60000 });
  const rep = useReplay();
  const trafo = useGet<TrafoSeries>("/v1/platform/transformer/series?hours=48", { refetchMs: 15000 });
  const [level, setLevel] = useState<Level>("tunisia");
  const [selected, setSelected] = useState<string | null>(null);

  const open = useMemo(() => (inc.data ? openForSteg(inc.data) : []), [inc.data]);
  const power = rep.data?.summary?.power_kw;
  const info = useMemo(() => {
    const m: Record<string, HouseInfo> = {};
    for (const r of [...open].reverse()) {          // most urgent last: it wins
      for (const n of r.nodes?.length ? r.nodes : r.node ? [r.node] : []) {
        const red = urgency(r) === 0;
        if (m[n]?.status === "red" && !red) continue;
        m[n] = { status: red ? "red" : "amber", caseText: headline(r) };
      }
    }
    return m;
  }, [open]);

  const houses = feeder.data?.houses.length ?? 0;
  const flagged = Object.keys(info).length;
  const emergencies = open.filter((r) => urgency(r) === 0).length;
  const dataProblems = open.filter((r) => ["data", "unknown"].includes(kindOf(r.label, r.confidence))).length;
  const demand = power ? Object.values(power).reduce((a, b) => a + b, 0) : null;

  const tl = trafo.data;
  const lines = useMemo(() => (tl ? [{ label: "Transformer loading", values: tl.loading_pct, color: "#1d5fd1", fill: true }] : []), [tl]);
  const vlines = useMemo(() => (tl ? [{ label: "Transformer voltage", values: tl.voltage_v, color: "#0b2547" }] : []), [tl]);

  return (
    <>
      <PageTitle title="Live neighbourhood"
        sub={<>Feeder FDR-1 · {feeder.data ? `${houses} houses` : "houses unknown"} · one MV/LV transformer. Hover a house for its status, click it to open it.</>}
        right={
          <div className="grid w-full max-w-[720px] grid-cols-4 gap-3">
            <Kpi label="Emergencies" value={inc.data ? emergencies : "n/a"} tone={emergencies ? "danger" : "ok"} />
            <Kpi label="Data problems" value={inc.data ? dataProblems : "n/a"} tone={dataProblems ? "warn" : "ok"} />
            <Kpi label="Houses normal" value={feeder.data && inc.data ? `${Math.max(0, houses - flagged)}/${houses}` : "n/a"} tone="ok" />
            <Kpi label="Feeder demand" value={demand == null ? "n/a" : `${demand.toFixed(1)} kW`} sub={demand == null ? "no live readings" : undefined} />
          </div>
        } />

      <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-5">
        <Scene feeder={feeder.data ?? null} feederError={feeder.isError ? why(feeder.error) : feeder.data?.source?.startsWith("unavailable") ? feeder.data.source : null}
          power={power ?? {}} info={info} level={level} onLevel={setLevel} selected={selected} onSelect={setSelected}
          onOpen={(h) => router.push(`/steg/house/?h=${encodeURIComponent(h)}`)} height={600} />
        <AlertsColumn rows={inc.data} error={inc.error} loading={inc.isPending}
          className={level === "tunisia" || level === "region" ? "h-[600px]" : "sticky top-[72px] h-[calc(100vh-96px)] max-h-[760px]"} />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-5">
        <Card>
          <CardHead title="Transformer loading" note={tl ? `rated ${tl.rating_kva} kVA · last 48 h, live` : "%"} />
          <div className="p-4"><Async q={trafo} what="the transformer series">{() => <TimeChart t={tl!.t} lines={lines} unit="%" decimals={1} height={200} />}</Async></div>
        </Card>
        <Card>
          <CardHead title="Transformer voltage" note="last 48 h, live" />
          <div className="p-4"><Async q={trafo} what="the transformer series">{() => <TimeChart t={tl!.t} lines={vlines} unit="V" decimals={1} height={200} />}</Async></div>
        </Card>
      </div>
      <p className="mt-3 text-[12px] text-muted">{open[0] ? `Most urgent now: ${who(open[0])}, ${headline(open[0]).toLowerCase()}.` : ""}</p>
    </>
  );
}
