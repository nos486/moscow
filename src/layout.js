// Where everything stands: real coordinates at one scale, nothing moved or squeezed.
import trip from './trip.json';

const CENTER = [55.7536, 37.6206]; // Red Square
export const METRES = 5; // in one unit of the scene

export const project = ([lat, lon]) => [((lon - CENTER[1]) * 62650) / METRES, ((CENTER[0] - lat) * 111250) / METRES];

function nearestOnSegment(x, z, a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const f = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return [a[0] + dx * f, a[1] + dz * f];
}

function nearestOnPath(x, z, path) {
  let best = null;
  let distance = Infinity;
  for (let i = 1; i < path.length; i++) {
    const p = nearestOnSegment(x, z, path[i - 1], path[i]);
    const d = Math.hypot(x - p[0], z - p[1]);
    if (d < distance) [distance, best] = [d, p];
  }
  return { distance, point: best };
}

export const distanceToPath = (x, z, path) => nearestOnPath(x, z, path).distance;

export const river = trip.river.map(project);

export const lines = trip.lines.map((l) => ({ ...l, points: (l.loop ? [...l.path, l.path[0]] : l.path).map(project) }));

export const canal = trip.canal.map(project);

export const places = new Map(trip.days.flatMap((day) => day.stops.map((s) => [s.key, project(s.at)])));

// Ground path of the trip leg that ends at `stop`: walking bits plus metro rides on their lines.
export function legSegments(previous, stop) {
  const color = Object.fromEntries(trip.lines.map((l) => [l.id, l.color]));
  const segments = [];
  let here = places.get(previous.key);
  for (const ride of stop.leg?.rides ?? []) {
    const path = ride.path.map(project);
    segments.push({ points: [here, path[0]], color: null });
    segments.push({ points: path, color: color[ride.line] });
    here = path.at(-1);
  }
  segments.push({ points: [here, places.get(stop.key)], color: null });
  return segments;
}
