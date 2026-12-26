// Where everything stands. The city is drawn to scale around Red Square and squeezed
// logarithmically further out, so the airport and the centre fit in one scene.
import trip from './trip.json';

const CENTER = [55.7536, 37.6206];
const STRETCH = 1.5; // enlarges the crowded centre
const CORE = 70; // radius kept to scale
const SQUEEZE = 26;
const PLACE_GAP = 43;
const RIVER_GAP = 21;

export function project([lat, lon]) {
  const x = (lon - CENTER[1]) * 6265 * STRETCH;
  const z = -(lat - CENTER[0]) * 11120 * STRETCH;
  const r = Math.hypot(x, z);
  if (r <= CORE) return [x, z];
  const k = (CORE + SQUEEZE * Math.log(1 + (r - CORE) / SQUEEZE)) / r;
  return [x * k, z * k];
}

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

// One spot per landmark; crowded neighbours are pushed apart and kept off the river.
export const places = (() => {
  const found = new Map();
  for (const day of trip.days) for (const s of day.stops) if (!found.has(s.key)) found.set(s.key, project(s.at));
  const spots = [...found.values()];
  for (let round = 0; round < 400; round++) {
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const [a, b] = [spots[i], spots[j]];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const l = Math.hypot(dx, dz) || 0.1;
        if (l >= PLACE_GAP) continue;
        const push = (PLACE_GAP - l) / 2 / l;
        a[0] -= dx * push;
        a[1] -= dz * push;
        b[0] += dx * push;
        b[1] += dz * push;
      }
      const s = spots[i];
      const { distance, point } = nearestOnPath(s[0], s[1], river);
      if (distance < RIVER_GAP) {
        const k = (RIVER_GAP - distance) / (distance || 0.1);
        s[0] += (s[0] - point[0]) * k;
        s[1] += (s[1] - point[1]) * k;
      }
    }
  }
  return found;
})();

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
