"use client";
import { Html, Line } from "@react-three/drei";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import * as THREE from "three";
import { CITIES, project } from "@/lib/geo";
import { C } from "./palette";

type Geo = { features: { geometry: { type: string; coordinates: number[][][][] | number[][][] } }[] };
const DEPTH = 0.6;

async function loadGeo(): Promise<Geo> {
  const r = await fetch("/platform/tunisia.geojson");
  if (!r.ok) throw new Error(`the outline of Tunisia did not load (${r.status})`);
  return r.json();
}

/** The country, extruded a little, with its outline and the cities. The outline is a small public-domain file. */
export default function CountryMap({ labels }: { labels: boolean }) {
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
    return { geometry, lines };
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
