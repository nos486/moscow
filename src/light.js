// Sky and light by minute of the day (Moscow, around New Year: sunset is near 16:00).
import { Color } from 'three';

// minute, sky top, horizon, sun, sun strength, ambient from above, from below, ambient strength, night
const KEYS = [
  [0, '#0b1030', '#2a2f6b', '#8fa6ff', 0.75, '#6f80d8', '#3a3a7a', 1.25, 1],
  [440, '#0d1335', '#33397a', '#8fa6ff', 0.75, '#7484d8', '#3a3a7a', 1.25, 1],
  [510, '#23356f', '#e08a86', '#ffb0a0', 1.0, '#93a4e8', '#6a5a90', 1.5, 0.8],
  [555, '#4f79bd', '#ffc3a0', '#ffc79a', 2.0, '#b9c8f5', '#a08fb0', 1.6, 0.35],
  [625, '#5b9bdc', '#e6eefb', '#fff0d8', 2.5, '#d4e2ff', '#a9b2d0', 1.55, 0],
  [840, '#5b9bdc', '#eaf0fb', '#ffeccc', 2.6, '#d4e2ff', '#a9b2d0', 1.5, 0],
  [915, '#5c86c9', '#ffd9ae', '#ffcf92', 2.5, '#c3d0f5', '#a79ab8', 1.45, 0.15],
  [960, '#4a5fae', '#ff9f7c', '#ff9c6a', 2.0, '#a3aee8', '#7d6a9c', 1.4, 0.5],
  [1005, '#27357f', '#d06a90', '#c98ad0', 1.1, '#8593e0', '#54488a', 1.35, 0.85],
  [1050, '#111a4a', '#4a4590', '#93a4ff', 0.8, '#7484dc', '#3d3b80', 1.3, 1],
  [1600, '#0b1030', '#2a2f6b', '#8fa6ff', 0.75, '#6f80d8', '#3a3a7a', 1.25, 1],
].map((row) => row.map((v) => (typeof v === 'string' ? new Color(v) : v)));

export function lightAt(minute) {
  let i = 1;
  while (i < KEYS.length - 1 && KEYS[i][0] < minute) i++;
  const [a, b] = [KEYS[i - 1], KEYS[i]];
  const u = Math.min(1, Math.max(0, (minute - a[0]) / (b[0] - a[0])));
  const [, top, horizon, sun, sunStrength, ambient, ground, ambientStrength, night] = a.map((v, k) =>
    v.isColor ? v.clone().lerp(b[k], u) : v + (b[k] - v) * u,
  );
  return { top, horizon, sun, sunStrength, ambient, ground, ambientStrength, night };
}
