"use client";
import { Html } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import type { Layout, V2 } from "@/lib/layout";
import { houseShort } from "@/lib/words";
import Flow, { type Route } from "./Flow";
import HomeModel from "./HomeModel";
import { C, STATUS_COLOR, type Status } from "./palette";

const tmp = new THREE.Object3D();
const TILT = Math.atan2(3.6, 5.4);

function roofGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-5.4, 0); s.lineTo(0, 3.6); s.lineTo(5.4, 0); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 10.6, bevelEnabled: false });
  g.translate(0, 0, -5.3);
  return g;
}
function setSeg(m: THREE.InstancedMesh, i: number, a: V2, b: V2, y: number) {
  tmp.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
  tmp.rotation.set(0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0);
  tmp.scale.set(Math.hypot(b[0] - a[0], b[1] - a[1]), 1, 1);
  tmp.updateMatrix();
  m.setMatrixAt(i, tmp.matrix);
}

type Props = {
  layout: Layout; status: Record<string, Status>; power: RefObject<Record<string, number>>; hovered: string | null;
  selected: string | null; detail: string | null; reduced: boolean; showLabels: boolean;
  onHover: (h: string | null) => void; onPick: (h: string) => void; tip: (h: string) => ReactNode;
  pv: Record<string, boolean>;
};

export default function Neighbourhood({ layout, status, power, hovered, selected, detail, reduced, showLabels, onHover, onPick, tip, pv }: Props) {
  const n = layout.houses.length;
  const bodies = useRef<THREE.InstancedMesh>(null), roofs = useRef<THREE.InstancedMesh>(null), panels = useRef<THREE.InstancedMesh>(null);
  const halos = useRef<THREE.InstancedMesh>(null), ripples = useRef<THREE.InstancedMesh>(null);
  const lines = useRef<THREE.InstancedMesh>(null), roads = useRef<THREE.InstancedMesh>(null), drops = useRef<THREE.InstancedMesh>(null), poles = useRef<THREE.InstancedMesh>(null);
  const roof = useMemo(() => roofGeometry(), []);
  const pvIdx = useMemo(() => layout.houses.map((h, i) => (pv[h.house] || h.has_pv ? i : -1)).filter((i) => i >= 0), [layout, pv]);
  const routes = useMemo<Route[]>(() => layout.houses.filter((h) => h.path.length > 1).map((h) => ({ key: h.house, path: h.path, len: h.len, total: h.total })), [layout]);
  const col = useMemo(() => new THREE.Color(), []);

  // static geometry: houses, roofs, panels, lines, poles (count = what is drawn; unused slots are never drawn)
  useLayoutEffect(() => {
    const k = (m: RefObject<THREE.InstancedMesh | null>, c: number) => { if (m.current) m.current.count = c; };
    k(bodies, n); k(roofs, n); k(halos, n); k(ripples, n); k(panels, pvIdx.length); k(lines, layout.segments.length);
    k(roads, layout.segments.length); k(drops, n); k(poles, layout.poles.length);
    layout.houses.forEach((h, i) => {
      const f = detail === h.house ? 0 : 1;            // the selected house is drawn in detail instead
      tmp.rotation.set(0, 0, 0); tmp.scale.set(f, f, f); tmp.position.set(h.pos[0], 0, h.pos[1]); tmp.updateMatrix();
      bodies.current?.setMatrixAt(i, tmp.matrix);
      tmp.position.set(h.pos[0], 5.6, h.pos[1]); tmp.updateMatrix();
      roofs.current?.setMatrixAt(i, tmp.matrix);
      tmp.rotation.set(-Math.PI / 2, 0, 0); tmp.scale.set(1, 1, 1); tmp.position.set(h.pos[0], 0.6, h.pos[1]); tmp.updateMatrix();
      halos.current?.setMatrixAt(i, tmp.matrix);
    });
    pvIdx.forEach((hi, j) => {
      const h = layout.houses[hi], f = detail === h.house ? 0 : 1;
      tmp.position.set(h.pos[0] + 2.76, 7.48, h.pos[1]); tmp.rotation.set(0, 0, -TILT); tmp.scale.set(f, f, f); tmp.updateMatrix();
      panels.current?.setMatrixAt(j, tmp.matrix);
    });
    layout.segments.forEach(([a, b], i) => { setSeg(lines.current!, i, a, b, 6); setSeg(roads.current!, i, a, b, 0.3); });
    layout.houses.forEach((h, i) => setSeg(drops.current!, i, h.path.at(-2) ?? h.pos, h.pos, 5.4));
    layout.poles.forEach((p, i) => { tmp.position.set(p[0], 3.1, p[1]); tmp.rotation.set(0, 0, 0); tmp.scale.set(1, 1, 1); tmp.updateMatrix(); poles.current?.setMatrixAt(i, tmp.matrix); });
    for (const m of [bodies, roofs, panels, halos, lines, roads, drops, poles]) if (m.current) m.current.instanceMatrix.needsUpdate = true;
  }, [layout, pvIdx, detail, n]);

  // status colours of the halos
  useLayoutEffect(() => {
    layout.houses.forEach((h, i) => { col.set(STATUS_COLOR[status[h.house] ?? "ok"]); halos.current?.setColorAt(i, col); });
    if (halos.current?.instanceColor) halos.current.instanceColor.needsUpdate = true;
  }, [layout, status, col]);

  // houses with an open STEG alert send out a ring: red for a real event, amber for the rest
  useFrame(({ clock }) => {
    const m = ripples.current;
    if (!m) return;
    const t = clock.elapsedTime;
    layout.houses.forEach((h, i) => {
      const s = status[h.house];
      if (!s || s === "ok" || s === "off" || detail === h.house) { tmp.scale.setScalar(0); tmp.position.set(0, -20, 0); }
      else {
        const k = reduced ? 0.4 : ((t * 0.55 + i * 0.37) % 1);
        tmp.position.set(h.pos[0], 0.9, h.pos[1]); tmp.scale.setScalar(1 + k * 1.15);
      }
      tmp.rotation.set(-Math.PI / 2, 0, 0); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix);
      col.set(s === "red" ? C.danger : C.warn); m.setColorAt(i, col);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>) => { e.stopPropagation(); return e.instanceId == null ? null : layout.houses[e.instanceId]?.house ?? null; };
  const handlers = {
    onPointerMove: (e: ThreeEvent<PointerEvent>) => { const h = pick(e); if (h !== hovered) onHover(h); },
    onPointerOut: () => onHover(null),
    onClick: (e: ThreeEvent<MouseEvent>) => { const h = pick(e); if (h) onPick(h); },
  };
  const sel = layout.houses.find((h) => h.house === selected);
  const detailH = layout.houses.find((h) => h.house === detail);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, 0]}><circleGeometry args={[layout.radius + 30, 64]} /><meshStandardMaterial color={C.ground} roughness={1} /></mesh>

      <instancedMesh ref={roads} args={[undefined, undefined, Math.max(1, layout.segments.length)]} frustumCulled={false}>
        <boxGeometry args={[1, 0.1, 7]} /><meshStandardMaterial color={C.road} roughness={1} />
      </instancedMesh>
      <instancedMesh ref={halos} args={[undefined, undefined, Math.max(1, n)]} frustumCulled={false} {...handlers}>
        <circleGeometry args={[12.5, 36]} /><meshBasicMaterial /> 
      </instancedMesh>
      <instancedMesh ref={ripples} args={[undefined, undefined, Math.max(1, n)]} frustumCulled={false}>
        <ringGeometry args={[12.5, 13.6, 48]} /><meshBasicMaterial transparent opacity={0.5} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={bodies} args={[undefined, undefined, Math.max(1, n)]} frustumCulled={false} {...handlers}>
        <boxGeometry args={[10, 5.6, 10]} /><meshStandardMaterial color={C.wall} roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={roofs} args={[roof, undefined, Math.max(1, n)]} frustumCulled={false} {...handlers}>
        <meshStandardMaterial color={C.roof} roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={panels} args={[undefined, undefined, Math.max(1, pvIdx.length)]} frustumCulled={false}>
        <boxGeometry args={[4.4, 0.14, 9.6]} /><meshStandardMaterial color={C.panel} roughness={0.35} metalness={0.3} />
      </instancedMesh>

      <instancedMesh ref={lines} args={[undefined, undefined, Math.max(1, layout.segments.length)]} frustumCulled={false}>
        <boxGeometry args={[1, 0.5, 0.5]} /><meshBasicMaterial color={C.line} />
      </instancedMesh>
      <instancedMesh ref={drops} args={[undefined, undefined, Math.max(1, n)]} frustumCulled={false}>
        <boxGeometry args={[1, 0.28, 0.28]} /><meshBasicMaterial color="#6f93d9" />
      </instancedMesh>
      <instancedMesh ref={poles} args={[undefined, undefined, Math.max(1, layout.poles.length)]} frustumCulled={false}>
        <cylinderGeometry args={[0.4, 0.5, 6.2, 8]} /><meshStandardMaterial color={C.pole} roughness={0.8} />
      </instancedMesh>

      <mesh position={[layout.trafo[0], 3, layout.trafo[1]]}><boxGeometry args={[6, 6, 6]} /><meshStandardMaterial color={C.trafo} roughness={0.5} /></mesh>
      {showLabels && (
        <Html position={[layout.trafo[0], 11, layout.trafo[1]]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
          <span className="whitespace-nowrap rounded bg-brand px-2 py-1 text-[11px] font-semibold text-white shadow">MV/LV transformer</span>
        </Html>
      )}

      <Flow routes={routes} power={power} y={6.2} reduced={reduced} />

      {sel && (
        <mesh position={[sel.pos[0], 1.2, sel.pos[1]]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[14, 15.2, 48]} /><meshBasicMaterial color={C.line} /></mesh>
      )}
      {detailH && (
        <group position={[detailH.pos[0], 0, detailH.pos[1]]}>
          <HomeModel pv={pv[detailH.house] || detailH.has_pv} battery={detailH.has_battery} ground={false} />
        </group>
      )}

      {showLabels && layout.houses.map((h) => (
        <Html key={h.house} position={[h.pos[0], 13, h.pos[1]]} center zIndexRange={hovered === h.house ? [60, 50] : [40, 0]} style={{ pointerEvents: "none" }}>
          <button type="button" onClick={() => onPick(h.house)} onMouseEnter={() => onHover(h.house)} onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(h.house)} onBlur={() => onHover(null)}
            aria-label={`${h.house.replace("_", " ")}: open details`}
            className="pointer-events-auto relative flex items-center gap-1.5 whitespace-nowrap rounded-md border border-line bg-white px-2 py-1 text-[11.5px] font-semibold text-ink shadow-card hover:border-brand">
            <span aria-hidden className={`h-2 w-2 rounded-full ${status[h.house] === "red" ? "bg-danger" : status[h.house] === "amber" ? "bg-warn-bar" : "bg-slate-400"}`} />
            {houseShort(h.house)}
            {hovered === h.house && <span role="tooltip" className="absolute left-1/2 top-full z-10 mt-2 w-56 -translate-x-1/2 rounded-lg border border-line bg-white p-3 text-left text-[12px] font-normal shadow-pop">{tip(h.house)}</span>}
          </button>
        </Html>
      ))}
    </group>
  );
}
