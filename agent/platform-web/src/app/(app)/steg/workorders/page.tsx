"use client";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Async, Btn, Card, Chip, PageTitle, cx } from "@/components/ui";
import { post, why } from "@/lib/api";
import { dataClock, WO_NEXT, WO_STATUS } from "@/lib/domain";
import { useGet } from "@/lib/hooks";
import type { WorkOrders } from "@/lib/types";
import { actionName, ago, houseName } from "@/lib/words";

const PATH = "/v1/platform/workorders";
const MOVE: Record<string, string> = { in_progress: "Start", done: "Mark done", cancelled: "Cancel" };
// the inspector's report closes the order that asked for the visit (the service writes this note, coordination/workorders.py)
const byInspection = (note: string) => note.startsWith("inspection reported");

export default function WorkOrdersPage() {
  const q = useGet<WorkOrders>(PATH, { refetchMs: 10000 });
  const qc = useQueryClient();
  const [f, setF] = useState<string>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<{ id: string; text: string } | null>(null);

  const move = async (id: string, status: string) => {
    setBusy(id); setErr(null);
    try { await post(`/v1/workorders/${encodeURIComponent(id)}/status`, { status, note: "" }); }
    catch (e) { setErr({ id, text: why(e) }); }       // a 409 carries the service's own sentence
    setBusy(null);
    qc.invalidateQueries({ queryKey: [PATH] });
  };

  return (
    <>
      <PageTitle title="Work orders" sub="What a person is asked to do once an action is approved. The agent never marks one done: a person does, or the inspector's report on the visit that was asked for." />
      <Async q={q} what="the work orders">{(d) => {
        const total = Object.values(d.counts).reduce((a, b) => a + b, 0);
        const chips: [string, string, number][] = [["all", "All", total], ...Object.keys(d.counts).map((s): [string, string, number] => [s, WO_STATUS[s]?.name ?? s, d.counts[s]])];
        const rows = d.work_orders.filter((w) => f === "all" || w.status === f);
        return (
          <>
            <div role="group" aria-label="Status" className="mb-4 flex flex-wrap gap-2">
              {chips.map(([k, label, n]) => (
                <button key={k} aria-pressed={f === k} onClick={() => setF(k)}
                  className={cx("rounded-lg border px-3 py-1.5 text-[13px] font-medium transition-colors", f === k ? "border-brand bg-brand text-white" : "border-line bg-white text-ink hover:bg-slate-50")}>
                  {label} <span className="num opacity-80">{n}</span></button>
              ))}
            </div>
            <Card>
              {rows.length === 0 ? (
                <p className="p-6 text-[13px] text-muted">{total ? "No work order has this status." : "No work order yet. One opens when a person approves an action that needs someone on site."}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13.5px]">
                    <thead>
                      <tr className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                        {["Order", "Action", "Where", "Who", "Due", "Status", "Case", "Move it"].map((h) => <th key={h} scope="col" className="border-b border-line px-4 py-3 first:pl-5 last:pr-5">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((w) => {
                        const st = WO_STATUS[w.status];
                        return (
                          <tr key={w.work_order_id} className="border-b border-line align-top last:border-0">
                            <td className="num whitespace-nowrap py-3 pl-5 pr-4 text-muted">{w.work_order_id}</td>
                            <td className="px-4 py-3"><b className="font-medium">{actionName(w.action)}</b><p className="mt-0.5 max-w-sm text-[12.5px] text-muted">{w.what}</p></td>
                            <td className="whitespace-nowrap px-4 py-3">{houseName(w.where)}</td>
                            <td className="px-4 py-3">{w.who}</td>
                            <td className="num whitespace-nowrap px-4 py-3">{dataClock(w.due)}</td>
                            <td className="px-4 py-3">
                              <Chip tone={st?.tone ?? "neutral"}>{st?.name ?? w.status}</Chip>
                              {byInspection(w.outcome_note) && <p className="mt-1 text-[12px] text-ok">Closed by the inspection</p>}
                              {w.outcome_note && <p className="mt-0.5 max-w-[14rem] text-[12px] text-muted">{w.outcome_note}</p>}
                              <p className="mt-0.5 text-[12px] text-muted">{ago(w.updated_at)}</p>
                            </td>
                            <td className="px-4 py-3">{w.investigation_id
                              ? <Link className="text-brand hover:underline" href={`/steg/case/?id=${encodeURIComponent(w.investigation_id)}`}>Open the case</Link>
                              : <span className="text-muted">none</span>}</td>
                            <td className="py-3 pl-4 pr-5">
                              <div className="flex flex-wrap gap-2">
                                {(WO_NEXT[w.status] ?? []).map((s) => (
                                  <Btn key={s} variant={s === "cancelled" ? "danger" : s === "done" ? "ok" : "primary"} disabled={busy === w.work_order_id} onClick={() => move(w.work_order_id, s)}>{MOVE[s] ?? s}</Btn>
                                ))}
                                {!(WO_NEXT[w.status] ?? []).length && <span className="text-[12.5px] text-muted">Final</span>}
                              </div>
                              {err?.id === w.work_order_id && <p role="alert" className="mt-1.5 max-w-[16rem] text-[12.5px] text-danger">{err.text}</p>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        );
      }}</Async>
    </>
  );
}
