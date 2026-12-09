"use client";
import { Html, Line } from "@react-three/drei";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { CITIES, FEEDER_GOV, govAreas, project, type Gov, type Pt } from "@/lib/geo";
import { C } from "./palette";
import Settlements from "./Settlements";

type Geo = { features: { geometry: { type: string; coordinates: number[][][][] | number[][][] } }[] };
const DEPTH = 0.6;

async function loadGeo(): Promise<Geo> {
  const r = await fetch("/platform/tunisia.geojson");
  if (!r.ok) throw new Error(`the outline of Tunisia did not load (${r.status})`);
  return r.json();
}

export type CellProps = {
  interactive: boolean; hover: Gov | null; focus: Gov | null;
  onHover: (g: Gov | null, at?: { x: number; y: number }) => void; onPick: (g: Gov) => void;
};

/** The 24 governorates as approximate areas (nearest seat, cut to the outline): hoverable at country level, one click picks. */
function Cells({ rings, interactive, hover, focus, onHover, onPick }: CellProps & { rings: Pt[][] }) {
  const cells = useMemo(() => govAreas(rings).map((a) => ({
    gov: a.gov,
    geo: new THREE.ShapeGeometry(a.polys.map((p) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))))),
    lines: a.polys.map((p) => [...p, p[0]].map(([x, y]) => new THREE.Vector3(x, DEPTH + 0.015, -y))),
  })), [rings]);
  useEffect(() => () => cells.forEach((c) => c.geo.dispose()), [cells]);
  return (
    <group>
      {cells.map(({ gov, geo, lines }) => {
        const on = hover?.name === gov.name, sel = focus?.name === gov.name, live = gov.name === FEEDER_GOV.name;
        return (
          <group key={gov.name}>
            <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, DEPTH + 0.012, 0]}
              raycast={interactive ? undefined : () => null}
              onPointerMove={(e) => { e.stopPropagation(); onHover(gov, { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY }); }}
              onPointerOut={() => onHover(null)} onClick={(e) => { e.stopPropagation(); onPick(gov); }}>
              <meshBasicMaterial color={live ? C.line : on || sel ? "#f5a524" : C.line} transparent depthWrite={false} opacity={on ? 0.34 : sel ? 0.26 : live ? 0.1 : 0} />
            </mesh>
            {lines.map((pts, i) => <Line key={i} points={pts} color={on || sel ? "#0b2547" : "#9fb2cc"} lineWidth={on || sel ? 1.6 : 0.7} />)}
          </group>
        );
      })}
    </group>
  );
}

/** The country, extruded a little, with its outline and the cities. The outline is a small public-domain file. */
/** `towns`: the houses and buildings drawn over the whole country (frontend only), shown at country level. */
export default function CountryMap({ labels, cells, towns = false }: { labels: boolean; cells?: CellProps; towns?: boolean }) {
  const q = useQuery({ queryKey: ["tunisia"], queryFn: loadGeo, staleTime: Infinity, retry: 1 });
  const parts = useMemo(() => {
    const g = q.data;
    if (!g) return null;
    const geom = g.features[0].geometry;
    const polys = (geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates) as number[][][][];
    const shapes = polys.map((rings) => {
      const sh = new THREE.Shape(rings[0].map(([lo, la]) => new THREE.Vector2(...project(lo, la))));
      for (const hole of rings.slice(1)) sh.holes.push(new THREE.Path(hole.map(([lo, la]) => new THREE.Vector2(...project(lo, la)))));
      return sh;
    });
    const geometry = new THREE.ExtrudeGeometry(shapes, { depth: DEPTH, bevelEnabled: false });
    const lines = polys.map((rings) => rings[0].map(([lo, la]) => { const [x, y] = project(lo, la); return new THREE.Vector3(x, DEPTH + 0.02, -y); }));
    const rings = polys.map((r) => r[0].map(([lo, la]) => project(lo, la) as Pt));
    return { geometry, lines, rings };
  }, [q.data]);

  if (!parts) return null;
  return (
    <group>
      {/* shape y is north: rotating -90 deg about x makes north -z and the extrusion height */}
      <mesh geometry={parts.geometry} rotation={[-Math.PI / 2, 0, 0]}>
        <meshStandardMaterial attach="material-0" color={C.land} roughness={1} />
        <meshStandardMaterial attach="material-1" color={C.landSide} roughness={1} />
      </mesh>
      {/* a screen-width outline would cross the houses once zoomed in: drawn only at country / region level */}
      {labels && parts.lines.map((pts, i) => <Line key={i} points={pts} color={C.outline} lineWidth={1.6} />)}
      {labels && cells && <Cells rings={parts.rings} {...cells} />}
      {towns && <Settlements rings={parts.rings} />}
      {CITIES.map((c) => {
        const [x, y] = project(c.lon, c.lat);
        return (
          <group key={c.name} position={[x, DEPTH + 0.03, -y]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.28, 16]} /><meshBasicMaterial color="#8da2be" /></mesh>
            {labels && <Html center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
              <span className="block -translate-y-3.5 select-none whitespace-nowrap text-[11px] font-medium text-slate-500">{c.name}</span>
            </Html>}
          </group>
        );
      })}
    </group>
  );
}
