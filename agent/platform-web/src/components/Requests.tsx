"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Async, Btn, Card, CardHead, Chip, cx } from "@/components/ui";
import { post, why } from "@/lib/api";
import { useGet } from "@/lib/hooks";
import { ago, houseName } from "@/lib/words";

// A request thread. The service's field names are read defensively: it is documented by its routes, not yet by a schema.
export type Req = Record<string, unknown> & { id?: string | number; request_id?: string | number; house?: string; status?: string; created_at?: string };
const idOf = (r: Req) => String(r.id ?? r.request_id ?? "");
const text = (r: Req) => String(r.text ?? r.message ?? r.body ?? "");
const subject = (r: Req) => String(r.subject ?? r.title ?? "");
type Reply = { text?: string; message?: string; by?: string; role?: string; author?: string; created_at?: string; ts?: string };
const repliesOf = (r: Req): Reply[] => (Array.isArray(r.replies) ? (r.replies as Reply[]) : r.reply ? [{ text: String(r.reply), created_at: String(r.replied_at ?? "") }] : []);
const statusTone = (s?: string) => (s === "answered" || s === "closed" ? "ok" : "warn");

function Thread({ r }: { r: Req }) {
  return (
    <div className="space-y-3 text-[13.5px]">
      <div className="rounded-lg bg-slate-50 px-4 py-3">
        <p className="text-[12px] text-muted">{r.house ? houseName(String(r.house)) : "Customer"} · {ago(r.created_at)}</p>
        {subject(r) && <p className="mt-1 font-semibold">{subject(r)}</p>}
        <p className="mt-1 whitespace-pre-wrap">{text(r)}</p>
      </div>
      {repliesOf(r).map((x, i) => (
        <div key={i} className="ml-6 rounded-lg bg-brand-soft/60 px-4 py-3">
          <p className="text-[12px] text-muted">STEG · {ago(x.created_at ?? x.ts)}</p>
          <p className="mt-1 whitespace-pre-wrap">{x.text ?? x.message}</p>
        </div>
      ))}
    </div>
  );
}

/** The operator's inbox: customer requests, reply, status. */
export function Inbox() {
  const qc = useQueryClient();
  const q = useGet<Req[] | { requests: Req[] }>("/v1/platform/requests", { refetchMs: 10000 });
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<{ ok: boolean; t: string } | null>(null);

  async function send(ev: FormEvent, id: string) {
    ev.preventDefault();
    if (!draft.trim()) return;
    try {
      await post(`/v1/platform/requests/${encodeURIComponent(id)}/reply`, { text: draft.trim() });
      setDraft(""); setNote({ ok: true, t: "Sent to the customer." });
      qc.invalidateQueries({ queryKey: ["/v1/platform/requests"] });
    } catch (e) { setNote({ ok: false, t: why(e) }); }
  }

  return (
    <Async q={q} what="the client requests">{(d) => {
      const rows = Array.isArray(d) ? d : d.requests ?? [];
      const cur = rows.find((r) => idOf(r) === sel) ?? rows[0];
      return (
        <div className="grid grid-cols-[360px_minmax(0,1fr)] items-start gap-5">
          <Card>
            <CardHead title="Inbox" note={`${rows.length} request${rows.length === 1 ? "" : "s"}`} />
            <ul className="max-h-[640px] overflow-y-auto">
              {rows.map((r) => (
                <li key={idOf(r)}>
                  <button onClick={() => { setSel(idOf(r)); setNote(null); }} aria-current={cur && idOf(cur) === idOf(r)}
                    className={cx("block w-full border-b border-line px-5 py-3 text-left hover:bg-brand-soft/40", cur && idOf(cur) === idOf(r) && "bg-brand-soft/60")}>
                    <span className="flex items-baseline justify-between gap-2"><b className="text-[14px]">{r.house ? houseName(String(r.house)) : "Customer"}</b><span className="num text-[12px] text-muted">{ago(r.created_at)}</span></span>
                    <span className="mt-0.5 line-clamp-2 text-[13px] text-muted">{subject(r) || text(r)}</span>
                    <span className="mt-1.5 block"><Chip tone={statusTone(r.status)}>{String(r.status ?? "open").replaceAll("_", " ")}</Chip></span>
                  </button>
                </li>
              ))}
              {!rows.length && <li className="p-5 text-[13px] text-muted">No customer has written yet.</li>}
            </ul>
          </Card>
          <Card>
            <CardHead title={cur ? (subject(cur) || "Request") : "Request"} note={cur ? <Chip tone={statusTone(cur.status)}>{String(cur.status ?? "open").replaceAll("_", " ")}</Chip> : null} />
            <div className="p-5">
              {cur ? (
                <>
                  <Thread r={cur} />
                  <form onSubmit={(e) => send(e, idOf(cur))} className="mt-5">
                    <label htmlFor="reply" className="text-[12.5px] font-semibold">Your reply</label>
                    <textarea id="reply" value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} className="mt-1.5 w-full rounded-lg border border-line px-3 py-2 text-[13.5px] outline-none focus:border-brand" placeholder="Answer in plain words." />
                    <div className="mt-2 flex items-center gap-3"><Btn variant="primary" disabled={!draft.trim()}>Send reply</Btn>
                      {note && <span role="status" className={cx("text-[13px]", note.ok ? "text-ok" : "text-danger")}>{note.t}</span>}</div>
                  </form>
                </>
              ) : <p className="text-[13px] text-muted">Select a request.</p>}
            </div>
          </Card>
        </div>
      );
    }}</Async>
  );
}

/** The customer's side: their own requests with STEG's replies, and a form to write a new one. */
export function MyRequests() {
  const qc = useQueryClient();
  const q = useGet<Req[] | { requests: Req[] }>("/v1/customer/requests", { refetchMs: 10000 });
  const [subj, setSubj] = useState(""), [body, setBody] = useState("");
  const [note, setNote] = useState<{ ok: boolean; t: string } | null>(null);
  async function send(ev: FormEvent) {
    ev.preventDefault();
    try {
      await post("/v1/customer/requests", { subject: subj.trim(), text: body.trim() });
      setSubj(""); setBody(""); setNote({ ok: true, t: "Sent to STEG." });
      qc.invalidateQueries({ queryKey: ["/v1/customer/requests"] });
    } catch (e) { setNote({ ok: false, t: why(e) }); }
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-5">
      <Card>
        <CardHead title="Your requests" note="and what STEG answered" />
        <Async q={q} what="your requests">{(d) => {
          const rows = Array.isArray(d) ? d : d.requests ?? [];
          return <ul className="divide-y divide-line">
            {rows.map((r) => <li key={idOf(r)} className="p-5"><div className="mb-2 flex items-center gap-2"><Chip tone={statusTone(r.status)}>{String(r.status ?? "open").replaceAll("_", " ")}</Chip></div><Thread r={r} /></li>)}
            {!rows.length && <li className="p-5 text-[13px] text-muted">You have not written to STEG yet.</li>}
          </ul>;
        }}</Async>
      </Card>
      <Card>
        <CardHead title="Write to STEG" />
        <form onSubmit={send} className="space-y-3 p-5">
          <label className="block text-[12.5px] font-semibold">Subject
            <input value={subj} onChange={(e) => setSubj(e.target.value)} maxLength={120} className="mt-1.5 w-full rounded-lg border border-line px-3 py-2 text-[13.5px] font-normal outline-none focus:border-brand" /></label>
          <label className="block text-[12.5px] font-semibold">Your message
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} className="mt-1.5 w-full rounded-lg border border-line px-3 py-2 text-[13.5px] font-normal outline-none focus:border-brand" /></label>
          <Btn variant="primary" disabled={!body.trim()}>Send</Btn>
          {note && <p role="status" className={cx("text-[13px]", note.ok ? "text-ok" : "text-danger")}>{note.t}</p>}
          <p className="text-[12px] text-muted">Only STEG sees it. Your neighbours never do.</p>
        </form>
      </Card>
    </div>
  );
}
