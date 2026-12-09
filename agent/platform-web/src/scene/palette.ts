export const C = {
  land: "#f8fafd", landSide: "#cfd8e6", sea: "#d9e6f4", outline: "#0b2547", road: "#cfd6e0", ground: "#eef2f8",
  wall: "#ffffff", roof: "#e8a98c", roofDark: "#c98363", panel: "#1c3f77", panelFrame: "#aebbd0", door: "#1d5fd1", glass: "#9ec1f2",
  line: "#1d5fd1", pole: "#59677c", ok: "#2f9e6b", warn: "#f79009", danger: "#d92d20", flowIn: "#f5a524", flowOut: "#16a34a", trafo: "#123560",
};
export type Status = "ok" | "amber" | "red" | "off";       // off: a region with no live data
export const STATUS_COLOR: Record<Status, string> = { ok: "#cfe9dc", amber: "#fbd08a", red: "#f6a39b", off: "#dde2ea" };
