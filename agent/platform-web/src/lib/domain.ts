import type { Incident } from "./types";
import { cap, causeName, houseName } from "./words";

/** The detector's own "I don't know" line (configs/policy.yaml abstain_below). */
export const ABSTAIN_BELOW = 0.55;

export type Kind = "real" | "data" | "unknown";

/** Real grid event, data problem, or I don't know yet: from the detector's label and its confidence, never invented. */
export function kindOf(label: string | null | undefined, confidence: number | null | undefined): Kind {
  if (!label || label === "unresolved") return "unknown";
  if (confidence != null && confidence < ABSTAIN_BELOW) return "unknown";
  return label === "physical_event" ? "real" : "data";
}
export type Family = Kind | "manip";
/** Causes that mean someone may have altered what is reported (agent/contracts HYPOTHESIS_FAMILY, measurement side). */
export const MANIP_CAUSES = new Set(["falsified_reporting", "delay_or_replay"]);
export const hasManip = (r: Pick<Incident, "causes">) => (r.causes?.supported ?? []).some((c) => MANIP_CAUSES.has(c.split(":")[0]));
/** What the chip says: a case the detector calls a grid event but whose supported causes include falsified reporting is
 *  never shown as a real grid event, and never as an accusation either. */
export const familyOf = (r: Pick<Incident, "label" | "confidence" | "causes">): Family => {
  const k = kindOf(r.label, r.confidence);
  return k === "real" && hasManip(r) ? "manip" : k;
};
export const KIND_TEXT: Record<Kind, { title: string; blurb: string }> = {
  real: { title: "Real grid event", blurb: "The network really changed. Grid action may be needed." },
  data: { title: "Data problem", blurb: "The grid is fine; a measurement is wrong. No grid action." },
  unknown: { title: "I don't know yet", blurb: "The evidence does not settle it. A person decides." },
};

// the wording of the security_check action (configs/locales): readings that disagree, something to check on site; the AI never accuses
export const MANIP_TEXT = { title: "Readings to verify on site", blurb: "The readings disagree in a way a meter's seals, enclosure and link should be checked for. Not a finding: someone has to check." };

export type Phase = "investigating" | "person" | "closed" | "superseded" | "fallback";
const WORKING = new Set(["evidence_received", "investigating", "retrieving", "proposing", "policy_evaluated"]);
export function phaseOf(r: Incident): Phase {
  if (WORKING.has(r.state)) return "investigating";
  if (r.state === "awaiting_approval") return "person";
  if (r.state === "closed") return "closed";
  if (r.state === "superseded") return "superseded";
  return r.proposal_status === "fallback" ? "fallback" : "closed";
}
export const PHASE_TEXT: Record<Phase, string> = { investigating: "The agent is investigating", person: "A person decides", closed: "Closed",
  superseded: "Replaced by a newer version", fallback: "Flagged, the agent could not conclude" };

/** 0 = emergency (a real grid event), 1 = needs a decision, 2 = data problem being checked, 3 = done. */
export function urgency(r: Incident): number {
  const p = phaseOf(r), k = familyOf(r);
  if (p === "closed" || p === "superseded") return 3;
  if (k === "real") return 0;
  if (k === "manip") return 1;
  if (p === "person" || k === "unknown") return 1;
  return 2;
}
export const URGENCY = [
  { name: "Emergencies", tone: "danger" }, { name: "Needs a decision", tone: "warn" },
  { name: "Data problems being checked", tone: "info" }, { name: "Done", tone: "ok" },
] as const;

/** "Demand change, or a data problem" - the leading cause in words, said the way the platform always says it. */
export function headline(r: Pick<Incident, "causes" | "label" | "confidence">): string {
  const lead = r.causes?.supported?.[0] ?? r.causes?.open?.[0];
  const k = kindOf(r.label, r.confidence);
  const name = lead ? cap(causeName(lead)) : k === "data" ? "A measurement problem" : k === "real" ? "A grid event" : "Something unusual";
  return k === "unknown" && lead ? `${name}, or a data problem` : name;
}
export const who = (r: Pick<Incident, "node" | "nodes">) => `${r.node ? houseName(r.node) : "Feeder"}${(r.nodes || []).length > 1 ? ` +${r.nodes.length - 1}` : ""}`;

/** Does a STEG alert column show it? (the service says; a missing field is shown, with a note) */
export const forSteg = (r: Incident) => r.audience !== "customer";

export const kw = (x: number | null | undefined, d = 2) => (x == null ? "n/a" : `${x.toFixed(d)} kW`);

export function dataClock(iso?: string | null): string {
  const d = new Date(String(iso || "").slice(0, 19));
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

// Work order statuses and the moves a person may make, mirrored once from TRANSITIONS in
// agent/energymind_agent/coordination/workorders.py (the service stays the judge: a refused move answers 409).
export const WO_STATUS: Record<string, { name: string; tone: "info" | "brand" | "ok" | "neutral" }> = {
  open: { name: "Open", tone: "info" }, in_progress: { name: "In progress", tone: "brand" },
  done: { name: "Done", tone: "ok" }, cancelled: { name: "Cancelled", tone: "neutral" },
};
export const WO_NEXT: Record<string, string[]> = { open: ["in_progress", "done", "cancelled"], in_progress: ["done", "cancelled"], done: [], cancelled: [] };
