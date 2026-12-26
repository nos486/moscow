export const KINDS = {
  see: { name: 'دیدنی', color: '#ff8290' },
  walk: { name: 'قدم زدن', color: '#5fd0c0' },
  food: { name: 'غذا', color: '#ffab4f' },
  shop: { name: 'خرید', color: '#c69bf5' },
  show: { name: 'چراغونی و جشن', color: '#ffd84a' },
  move: { name: 'رفت‌وآمد', color: '#d9c3c8' },
};

export const digits = (x) =>
  String(x)
    .replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])
    .replace('.', '٫');

const pad = (n) => String(n).padStart(2, '0');
const hour = (minute) => digits(`${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`);

export const clock = (stop) => stop.when ?? (stop.to ? `${hour(stop.from)} تا ${hour(stop.to)}` : hour(stop.from));

export function duration(minutes) {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return [h && `${digits(h)} ساعت`, m && `${digits(m)} دقیقه`].filter(Boolean).join(' و ');
}

// Hotel and airport carry no number; the rest count up through the day.
export function stopNumbers(day) {
  let n = 0;
  return day.stops.map((s) => (s.kind === 'move' ? null : ++n));
}

export function el(tag, attributes = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attributes)) {
    if (k.startsWith('on')) node[k] = v;
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  node.append(...[children].flat());
  return node;
}
