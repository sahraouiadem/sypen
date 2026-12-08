// Shapes of the customer API (agent/energymind_agent/service/customer.py). Every field is optional on the wire: a missing
// one stays null and the screens show "n/a", never a made-up value.

export type Home = {
  house: string;
  now: { kw: number; at: string } | null;
  kwh_24h: number | null;
  export_kwh_24h: number | null;
  highest_draw: { kw: number; at: string } | null;
  evening_peak: { share: number | null; from_h: number; to_h: number } | null;
  supply_voltage: { now_v: number; min_v: number; max_v: number; band: [number, number]; within_band: boolean; outside_share: number } | null;
  equipment: { has_pv: boolean; has_battery: boolean };
  advice: { kind: string; text: string }[];
  missing: Record<string, string>;
};

export type Series = { t: string[]; main_kw: (number | null)[] | null; voltage_v: (number | null)[] | null; pv_kw: (number | null)[] | null; missing: Record<string, string> };

export type Reply = { house: string; agree: boolean; comment: string; at: string };
export type Msg = {
  id: string; incident_id: string; at: string | null; audience: string; status: "open" | "closed"; title: string; what_happened: string;
  kind: "real_event" | "data_problem" | "unknown" | "normal" | null; reply: Reply | null;
};
export type MsgDetail = Msg & { what_to_do: string; confidence: number | null; who_decides: string; decided_by: "person" | "ai" | "none"; ai_did: string[] };

export type Messages = { house: string; messages: Msg[] };
