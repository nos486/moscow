// The trip itself. A day may end in one of several options; its `stops` always hold the option that is chosen now.
import trip from './trip.json';

const STORE = 'moscow-options';
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(STORE)) ?? {};
  } catch {
    return {};
  }
})();

for (const day of trip.days) {
  if (!day.options) continue;
  day.shared = day.stops;
  choose(day, saved[day.iso]);
}

export function choose(day, id) {
  day.option = day.options.find((o) => o.id === id) ?? day.options[0];
  day.stops = [...day.shared, ...day.option.stops];
}

export function remember(day) {
  try {
    localStorage.setItem(STORE, JSON.stringify({ ...saved, [day.iso]: day.option.id }));
  } catch {
    // private mode: the choice lasts until the page closes
  }
}

// Where the way to a stop starts. Optional stops may be skipped, so the main plan never leads on from one.
export function originOf(stops, index) {
  let i = index - 1;
  if (!stops[index].optional) while (stops[i]?.optional) i--;
  return i;
}

// Every version of every day, chosen or not.
export const versions = trip.days.flatMap((day) => (day.options ?? [null]).map((o) => (o ? [...day.shared, ...o.stops] : day.stops)));

export default trip;
