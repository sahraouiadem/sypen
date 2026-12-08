// Tunisia drawn from public/tunisia.geojson (Natural Earth 1:50m, public domain, simplified; see public/tunisia.SOURCE.txt).
// Map units: ~10 per degree of latitude; the camera works in these.
export const K = 10, COS = 0.83;
export const project = (lon: number, lat: number): [number, number] => [(lon - 9.5) * K * COS, (lat - 34) * K];

// Real places (geography, not data): where the labels stand.
export const CITIES: { name: string; lon: number; lat: number }[] = [
  { name: "Tunis", lon: 10.18, lat: 36.81 }, { name: "Bizerte", lon: 9.87, lat: 37.27 }, { name: "Sousse", lon: 10.64, lat: 35.83 },
  { name: "Kairouan", lon: 10.1, lat: 35.68 }, { name: "Sfax", lon: 10.76, lat: 34.74 }, { name: "Gabes", lon: 10.1, lat: 33.88 },
  { name: "Djerba", lon: 10.86, lat: 33.81 }, { name: "Gafsa", lon: 8.78, lat: 34.43 }, { name: "Kasserine", lon: 8.83, lat: 35.17 },
  { name: "Tozeur", lon: 8.13, lat: 33.92 },
];
export const TUNIS = project(10.18, 36.81);
export const CENTRE = project(9.5, 33.9);
