"use client";
import { useEffect, useRef } from "react";
import type uPlot from "uplot";

export type Line = { label: string; values: (number | null)[]; color: string; fill?: boolean; dash?: number[]; width?: number };
type Props = {
  t: (number | string)[]; lines: Line[]; unit: string; height?: number; band?: [number, number] | null;
  yRange?: [number, number]; decimals?: number; markers?: { at: number | string; label: string }[];
};

const secs = (v: number | string) => (typeof v === "string" ? Date.parse(v) / 1000 : v > 1e11 ? v / 1000 : v);
const hhmm = (s: number) => new Date(s * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** A time series on uPlot: light grid, an optional allowed band, a crosshair legend. Re-uses the plot when data changes. */
export default function TimeChart({ t, lines, unit, height = 200, band, yRange, decimals = 2, markers }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const plot = useRef<uPlot | null>(null);
  const data = useRef<uPlot.AlignedData>([[]]);
  const shape = lines.map((l) => l.label).join("|") + (band ? band.join() : "") + unit + (yRange?.join() ?? "");

  // live data: keep the latest, and update the plot in place
  useEffect(() => { data.current = [t.map(secs), ...lines.map((l) => l.values)] as uPlot.AlignedData; plot.current?.setData(data.current); }, [t, lines]);

  // build when the series layout changes
  useEffect(() => {
    let dead = false;
    const el = host.current;
    if (!el) return;
    import("uplot").then(({ default: U }) => {
      if (dead || !el) return;
      const mk: uPlot.Hooks.Arrays = {
        drawClear: [(u) => {
          if (!band) return;
          const { ctx } = u, { left, width } = u.bbox;
          const y1 = u.valToPos(band[1], "y", true), y0 = u.valToPos(band[0], "y", true);
          ctx.save(); ctx.fillStyle = "rgba(6,118,71,0.07)"; ctx.fillRect(left, y1, width, y0 - y1); ctx.restore();
        }],
        draw: [(u) => {
          if (!markers?.length) return;
          const { ctx } = u, { top, height: h } = u.bbox;
          ctx.save(); ctx.strokeStyle = "rgba(217,45,32,0.7)"; ctx.setLineDash([4, 4]); ctx.fillStyle = "#d92d20"; ctx.font = "11px Inter Variable, sans-serif";
          for (const m of markers) { const x = u.valToPos(secs(m.at), "x", true); ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + h); ctx.stroke(); ctx.fillText(m.label, x + 4, top + 12); }
          ctx.restore();
        }],
      };
      const opts: uPlot.Options = {
        width: el.clientWidth || 600, height, hooks: mk,
        legend: { live: true }, padding: [8, 12, 0, 0],
        cursor: { drag: { x: false, y: false }, points: { size: 7 } },
        scales: { x: { time: true }, y: { range: yRange ? () => yRange : (_u, min, max) => { const p = ((max - min) || 1) * 0.12; return [min - p, max + p]; } } },
        axes: [
          { stroke: "#5a6a7e", font: "11.5px Inter Variable, sans-serif", grid: { stroke: "#edf1f6", width: 1 }, ticks: { show: false },
            values: (_u, v) => v.map((x) => hhmm(x)) },
          { stroke: "#5a6a7e", font: "11.5px Inter Variable, sans-serif", grid: { stroke: "#edf1f6", width: 1 }, ticks: { show: false }, size: 52,
            values: (_u, v) => v.map((x) => x.toFixed(decimals > 1 ? 1 : decimals)) },
        ],
        series: [{ label: "Time", value: (_u, v) => (v == null ? "" : new Date(v * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })) },
          ...lines.map((l) => ({ label: l.label, stroke: l.color, width: l.width ?? 1.6, dash: l.dash, spanGaps: false,
            fill: l.fill ? `${l.color}1f` : undefined, points: { show: false },
            value: (_u: uPlot, v: number | null) => (v == null ? "n/a" : `${v.toFixed(decimals)} ${unit}`) }))],
      };
      plot.current = new U(opts, data.current, el);
    });
    const ro = new ResizeObserver(() => { if (plot.current && el.clientWidth) plot.current.setSize({ width: el.clientWidth, height }); });
    ro.observe(el);
    return () => { dead = true; ro.disconnect(); plot.current?.destroy(); plot.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, height]);


  return <div ref={host} className="w-full" role="img" aria-label={`${lines.map((l) => l.label).join(", ")} over time, in ${unit}`} />;
}
