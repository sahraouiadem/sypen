"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Async, Btn, Card, CardHead, Chip, Dot, PageTitle, Unavailable, cx } from "@/components/ui";
import { ApiError, post, why } from "@/lib/api";
import { useGet, useReducedMotion } from "@/lib/hooks";
import { useMe } from "@/lib/session";
import { cap, causeName } from "@/lib/words";

type LifeCard = { candidate_id: string; card_id: string | null; stage: string; candidate_status: string; refusal: string; approved_by_role: string | null;
  equipment_class: string | null; recipients: string[]; fingerprint: string | null; k: number | null; valid_until: string | null;
  retrieved_count: number; denied_count: number; tamper_count: number; revoked: boolean; revoked_reason: string | null };
type Summary = { site: string; k: number; counts: Record<string, number>; cards: LifeCard[]; peers: { site: string; this_site: boolean; fingerprint: string | null }[];
  alerts_open: number; ledger_entries: number; recent_reads: { event: string; card_id: string; site?: string; ts?: string }[] };
type Candidate = { candidate_id: string; status: string; reason: string; equipment_class: string | null; verified_cause: string | null; origin: string | null; scope: string | null };
type Design = { shared: { kind: string; what: string; example: string }[]; local: { what: string; why: string }[]; peers: { name: string; kind: string; status: string }[];
  protocol: { text: string; status: string }[] };

const STAGES = ["Candidate", "Approved", "Sealed", "Retrieved", "Revoked"];
const stageIndex = (s: string) => ({ pending: 0, sealed: 2, retrieved: 3, revoked: 4 } as Record<string, number>)[s] ?? -1;
const KIND_TITLE: Record<string, string> = { case_card: "Case cards", calibration: "Calibration insights", detector_bundle: "Detector updates" };

function Network({ s, design }: { s: Summary | undefined; design: Design | undefined }) {
  const reduced = useReducedMotion();
  const live = (s?.peers ?? []).filter((p) => !p.this_site);
  const names = new Set(live.map((p) => p.site.toLowerCase()));
  const dashed = (design?.peers ?? []).filter((p) => ![...names].some((n) => p.name.toLowerCase().includes(n) || n.includes(p.name.toLowerCase().split(",")[0])));
  const nodes = [...live.map((p) => ({ name: p.site, sub: p.fingerprint ? `key ${p.fingerprint.slice(0, 8)}` : "no key", live: true })), ...dashed.map((p) => ({ name: p.name, sub: p.kind, live: false }))];
  const W = 860, H = 340, me = { x: 170, y: H / 2 };
  const pos = nodes.map((n, i) => ({ ...n, x: 660, y: nodes.length === 1 ? H / 2 : 52 + (i * (H - 104)) / (nodes.length - 1) }));
  const sent = (name: string) => (s?.cards ?? []).filter((c) => c.card_id && c.recipients.includes(name) && !c.revoked).length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="This site and its peer sites; sealed cards travel along the lines" className="w-full">
      <defs><radialGradient id="g" cx="50%" cy="50%"><stop offset="0%" stopColor="#1d5fd1" stopOpacity="0.18" /><stop offset="100%" stopColor="#1d5fd1" stopOpacity="0" /></radialGradient></defs>
      <circle cx={me.x} cy={me.y} r="150" fill="url(#g)" />
      {pos.map((p, i) => {
        const d = `M${me.x + 96} ${me.y} C ${me.x + 280} ${me.y}, ${p.x - 290} ${p.y}, ${p.x - 104} ${p.y}`;
        const n = sent(p.name);
        return (
          <g key={p.name + i}>
            <path d={d} fill="none" stroke={p.live ? "#1d5fd1" : "#9fb2cc"} strokeWidth={p.live && n ? 2.2 : 1.4} strokeDasharray={p.live ? undefined : "5 5"} />
            {p.live && n > 0 && !reduced && Array.from({ length: Math.min(n, 3) }, (_, k) => (
              <circle key={k} r="4.5" fill="#f5a524"><animateMotion dur="4s" begin={`${k * 1.3}s`} repeatCount="indefinite" path={d} /></circle>
            ))}
            <text x={(me.x + p.x) / 2 + 20} y={(me.y + p.y) / 2 - 10} textAnchor="middle" fontSize="11.5" fill="#5a6a7e">{p.live ? `${n} sealed card${n === 1 ? "" : "s"}` : "design: not connected"}</text>
          </g>
        );
      })}
      <g><rect x={me.x - 96} y={me.y - 46} width="192" height="92" rx="14" fill="#0b2547" />
        <text x={me.x} y={me.y - 12} textAnchor="middle" fontSize="15" fontWeight="600" fill="#fff">Tunis FDR-1</text>
        <text x={me.x} y={me.y + 8} textAnchor="middle" fontSize="12" fill="#b9c8dc">this site · live</text>
        <text x={me.x} y={me.y + 28} textAnchor="middle" fontSize="11.5" fill="#6fa4ff">{s ? `k = ${s.k} · ${s.ledger_entries} ledger entries` : ""}</text></g>
      {pos.map((p, i) => (
        <g key={`n${i}`}><rect x={p.x - 104} y={p.y - 30} width="208" height="60" rx="12" fill={p.live ? "#fff" : "#f4f6fa"} stroke={p.live ? "#1d5fd1" : "#b9c8dc"} strokeDasharray={p.live ? undefined : "5 5"} />
          <text x={p.x} y={p.y - 4} textAnchor="middle" fontSize="14" fontWeight="600" fill="#0f1b2d">{cap(p.name)}</text>
          <text x={p.x} y={p.y + 14} textAnchor="middle" fontSize="11.5" fill="#5a6a7e">{p.sub}</text></g>
      ))}
    </svg>
  );
}

function Track({ c }: { c: LifeCard }) {
  const at = stageIndex(c.stage);
  const bad = c.stage === "quarantined" || c.stage === "refused" || c.stage === "declined";
  return (
    <ol className="flex items-center gap-1.5 text-[11.5px]" aria-label={`Stage: ${c.stage}`}>
      {STAGES.map((st, i) => {
        const done = at >= 0 && i <= at && !(i === 4 && at !== 4) && !(i === 3 && at < 3);
        const skip = i === 1 && at >= 2;
        return (
          <li key={st} className="flex items-center gap-1.5">
            <span className={cx("rounded-full px-2.5 py-1 font-medium", i === 4 && at === 4 ? "bg-danger-soft text-danger" : done || skip ? "bg-ok-soft text-ok" : "bg-slate-100 text-slate-400", i === at && "ring-2 ring-brand/40")}>{st}</span>
            {i < STAGES.length - 1 && <span aria-hidden className="h-px w-3 bg-slate-300" />}
          </li>
        );
      })}
      {bad && <Chip tone="danger" className="ml-2">{c.stage}</Chip>}
    </ol>
  );
}

function Lifecycle({ s, canRevoke }: { s: Summary; canRevoke: boolean }) {
  const qc = useQueryClient();
  const [why_, setWhy] = useState<Record<string, string>>({});
  const [note, setNote] = useState<Record<string, string>>({});
  async function revoke(c: LifeCard) {
    const reason = (why_[c.card_id!] ?? "").trim();
    if (!reason) { setNote({ ...note, [c.card_id!]: "Say why the card is withdrawn." }); return; }
    try { await post(`/v1/security/cards/${encodeURIComponent(c.card_id!)}/revoke`, { reason }); qc.invalidateQueries({ queryKey: ["/v1/security/noosphere/summary"] }); }
    catch (e) { setNote({ ...note, [c.card_id!]: why(e) }); }
  }
  return (
    <ul>
      {s.cards.map((c) => (
        <li key={c.candidate_id} className="border-b border-line px-5 py-4 last:border-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px]"><b>{cap(c.equipment_class ?? "equipment")}</b> <span className="num text-[12px] text-muted">{c.card_id ?? c.candidate_id}</span></p>
            <Track c={c} />
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
            {c.card_id && <Chip tone="brand">signed Ed25519</Chip>}{c.card_id && <Chip tone="brand">sealed AES-256-GCM</Chip>}
            {c.k != null && <Chip tone="ok">k-anonymous, k = {c.k}</Chip>}
            {c.approved_by_role && <Chip>approved by {c.approved_by_role}</Chip>}
            {c.recipients.length > 0 && <Chip>for {c.recipients.join(", ")}</Chip>}
            {c.retrieved_count > 0 && <Chip tone="ok">retrieved {c.retrieved_count}×</Chip>}
            {c.denied_count > 0 && <Chip tone="warn">{c.denied_count} read refused</Chip>}
            {c.tamper_count > 0 && <Chip tone="danger">{c.tamper_count} tamper alert{c.tamper_count === 1 ? "" : "s"}</Chip>}
            {c.valid_until && <span className="text-muted">valid until {new Date(c.valid_until).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>}
          </p>
          {c.refusal && <p className="mt-2 text-[12.5px] text-warn">{c.refusal}</p>}
          {c.revoked && <p className="mt-2 text-[12.5px] text-danger">Withdrawn{c.revoked_reason ? `: ${c.revoked_reason}` : ""}. Retrieval stopped at once.</p>}
          {canRevoke && c.card_id && !c.revoked && c.stage !== "quarantined" && (
            <div className="mt-3 flex items-center gap-2">
              <label className="sr-only" htmlFor={`rv-${c.card_id}`}>Why withdraw it</label>
              <input id={`rv-${c.card_id}`} value={why_[c.card_id] ?? ""} onChange={(e) => setWhy({ ...why_, [c.card_id!]: e.target.value })} placeholder="Why withdraw it: wrong, outdated, a duplicate"
                className="w-72 rounded-lg border border-line px-3 py-1.5 text-[12.5px] outline-none focus:border-brand" />
              <Btn variant="danger" className="py-1.5" onClick={() => revoke(c)}>Revoke</Btn>
              {note[c.card_id] && <span role="status" className="text-[12.5px] text-danger">{note[c.card_id]}</span>}
            </div>
          )}
        </li>
      ))}
      {!s.cards.length && <li className="p-5 text-[13px] text-muted">No card yet. A case a person records the true cause of becomes a candidate here.</li>}
    </ul>
  );
}

function Candidates({ canDecide }: { canDecide: boolean }) {
  const qc = useQueryClient();
  const q = useGet<{ candidates: Candidate[] }>("/v1/security/candidates?status=pending", { refetchMs: 15000 });
  const [msg, setMsg] = useState<Record<string, { ok: boolean; t: string }>>({});
  async function act(c: Candidate, what: "approve" | "decline") {
    try {
      await post(`/v1/security/candidates/${encodeURIComponent(c.candidate_id)}/${what}`, what === "decline" ? { reason: "declined by the operator" } : {});
      setMsg({ ...msg, [c.candidate_id]: { ok: true, t: what === "approve" ? "Approved: k-anonymity checked, then signed and sealed." : "Declined." } });
      qc.invalidateQueries({ predicate: (x) => String(x.queryKey[0]).startsWith("/v1/security") });
    } catch (e) { setMsg({ ...msg, [c.candidate_id]: { ok: false, t: e instanceof ApiError ? why(e) : String(e) } }); }
  }
  return (
    <Card>
      <CardHead title="Candidates waiting for approval" note="Nothing is shared until a person approves" />
      <Async q={q} what="the candidates">{(d) => (
        <ul>
          {d.candidates.map((c) => (
            <li key={c.candidate_id} className="border-b border-line px-5 py-4 last:border-0">
              <p className="text-[14px]"><b>{cap(causeName(c.verified_cause ?? "unknown cause"))}</b> on {c.equipment_class ?? "equipment"}</p>
              <p className="mt-0.5 text-[12.5px] text-muted">scope {c.scope ?? "equipment class"} · {c.origin === "simulated_inspection" ? "from a simulated inspection" : c.origin === "check_confirmed" ? "confirmed by a check, closed by the agent" : c.origin ?? ""}</p>
              <div className="mt-3 flex items-center gap-2">
                {canDecide ? <><Btn variant="primary" onClick={() => act(c, "approve")}>Approve and share</Btn><Btn onClick={() => act(c, "decline")}>Decline</Btn></> : <span className="text-[12.5px] text-muted">Only the STEG operator or the customer approves.</span>}
                {msg[c.candidate_id] && <span role="status" className={cx("text-[12.5px]", msg[c.candidate_id].ok ? "text-ok" : "text-danger")}>{msg[c.candidate_id].t}</span>}
              </div>
            </li>
          ))}
          {!d.candidates.length && <li className="p-5 text-[13px] text-muted">Nothing waits for approval.</li>}
        </ul>
      )}</Async>
    </Card>
  );
}

export default function NoospherePage() {
  const me = useMe();
  const sum = useGet<Summary>("/v1/security/noosphere/summary", { refetchMs: 10000 });
  const design = useGet<Design>("/v1/platform/noosphere", { refetchMs: 60000 });
  const canDecide = me?.role === "operator" || me?.role === "client" || me?.role === "ops" || me?.role === "admin";
  const counts = sum.data?.counts;
  const stages = useMemo(() => [["Pending", counts?.pending], ["Sealed", counts?.sealed], ["Retrieved", counts?.retrieved], ["Revoked", counts?.revoked], ["Quarantined", counts?.quarantined]] as [string, number | undefined][], [counts]);
  return (
    <>
      <PageTitle title="Noosphere" sub="Sites learn from each other without sharing anyone's readings. A card carries a pattern, never a house; it is shared only after a person approves it, signed and sealed for its recipients." />
      <Card className="mb-5">
        <CardHead title="The network of sites" note={sum.data ? `${sum.data.alerts_open} open security alert${sum.data.alerts_open === 1 ? "" : "s"}` : ""} />
        <div className="px-4 py-3">
          {sum.isError ? <div className="p-2"><Unavailable what="the vault" reason={why(sum.error)} /></div> : <Network s={sum.data} design={design.data} />}
        </div>
        {sum.data && <p className="flex flex-wrap gap-x-6 gap-y-1 border-t border-line px-5 py-3 text-[12.5px] text-muted">{stages.map(([k, v]) => <span key={k}><Dot tone={k === "Revoked" || k === "Quarantined" ? "danger" : "ok"} /> {k} <b className="num text-ink">{v ?? 0}</b></span>)}</p>}
      </Card>

      <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-start gap-5">
        <Card>
          <CardHead title="Card lifecycle" note="candidate, approved, sealed, retrieved, revoked" />
          <Async q={sum} what="the card lifecycle">{(s) => <Lifecycle s={s} canRevoke />}</Async>
        </Card>
        <Candidates canDecide={!!canDecide} />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-5">
        <Card>
          <CardHead title="What travels between sites" note="the pattern only" />
          <Async q={design} what="what is shared">{(d) => (
            <dl className="divide-y divide-line px-5">
              {d.shared.map((x) => <div key={x.kind} className="py-3"><dt className="flex items-center gap-2 text-[14px] font-semibold"><span aria-hidden className="text-ok">✓</span>{KIND_TITLE[x.kind] ?? x.kind}</dt><dd className="mt-1 text-[13px] text-muted">{x.what}<span className="mt-1 block">For example: {x.example}.</span></dd></div>)}
            </dl>
          )}</Async>
        </Card>
        <Card>
          <CardHead title="What never leaves a site, and why" note="household data stays home" />
          <Async q={design} what="what stays local">{(d) => (
            <dl className="divide-y divide-line px-5">
              {d.local.map((x) => <div key={x.what} className="py-3"><dt className="flex items-center gap-2 text-[14px] font-semibold"><span aria-hidden className="text-danger">⊘</span>{x.what}</dt><dd className="mt-1 text-[13px] text-muted">{x.why}</dd></div>)}
            </dl>
          )}</Async>
        </Card>
      </div>
    </>
  );
}
