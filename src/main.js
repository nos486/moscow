import '@fontsource-variable/vazirmatn/wght.css';
import './style.css';
import trip, { choose, remember } from './plan.js';
import { dayDetails, stopDetails } from './details.js';
import { clock, digits, el, KINDS, stopNumbers } from './text.js';
import { MoscowScene } from './scene.js';
import { chapters, storyPage } from './story.js';

const $ = (id) => document.getElementById(id);
const ui = Object.fromEntries(
  ['scene', 'labels', 'days', 'panel', 'when', 'name', 'open', 'choice', 'stops', 'sheet', 'cover', 'story'].map((id) => [id, $(id)]),
);
const header = document.querySelector('header');
const wide = matchMedia('(min-width: 900px), (max-height: 480px)'); // details sit beside the scene, not below it

const state = { day: 0, stop: null, sheet: false, story: null }; // story: null when closed, 0 from the top, or a chapter counted from 1
let scene = null;
let ready = false;
let shownOption = null;

/* ---------- address: #/day/stop/info, both counted from 1; a day with options adds its letter, as in #/3b; #/history/chapter is the history ---------- */

const address = ({ day, stop, sheet, story }) =>
  '#/' +
  (story !== null
    ? ['history', story || null]
    : [day + 1 + (trip.days[day].option?.id ?? ''), stop === null ? (sheet ? 0 : null) : stop + 1, sheet ? 'info' : null]
  )
    .filter((x) => x !== null)
    .join('/');

function readAddress() {
  const [day, stop, info] = location.hash.replace(/^#\/?/, '').split('/');
  if (day === 'history') return { sheet: false, story: chapters[stop - 1] ? Number(stop) : 0 };
  const [, number, option] = day.match(/^(\d+)([a-z]?)$/) ?? [];
  const d = trip.days[number - 1] ? number - 1 : 0;
  if (option && trip.days[d].options) choose(trip.days[d], option);
  return { day: d, stop: trip.days[d].stops[stop - 1] ? stop - 1 : null, sheet: info === 'info', story: null };
}

function firstVisitDay() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(new Date());
  return Math.max(
    0,
    trip.days.findIndex((d) => d.iso === today),
  );
}

// `next` holds only what changes; `stay` leaves the camera where it is. Opening the sheet adds a history step, so the phone's back button closes it.
function go(next, { fromHistory = false, stay = false } = {}) {
  const before = { ...state, option: shownOption };
  Object.assign(state, next);
  shownOption = trip.days[state.day].option;
  const redrawn = state.day !== before.day || shownOption !== before.option;
  const opened = (state.sheet && !before.sheet) || (state.story !== null && before.story === null);
  if (!fromHistory) {
    if (opened) history.pushState({ sheet: state.sheet, story: state.story !== null }, '', address(state));
    else history.replaceState(history.state, '', address(state));
  }
  drawUi();
  drawStory(before.story);
  if (!ready) return;
  scene.setFree(freeSpace());
  if (redrawn) scene.setDay(state.day);
  if (stay) return;
  if (redrawn || state.stop !== before.stop) state.stop === null ? scene.showDay() : scene.showStop(state.stop);
  else if (state.sheet !== before.sheet) scene.reframe();
}

// What was already visited that day stays open; a place that only the other option has does not.
function pickOption(id) {
  const day = trip.days[state.day];
  choose(day, id);
  remember(day);
  go({ stop: state.stop !== null && state.stop < day.shared.length ? state.stop : null });
}

// Also the way back after wandering off over the map.
function showWholeDay() {
  if (state.stop === null) scene?.showDay();
  else go({ stop: null });
}

function closeSheet() {
  if (!state.sheet) return;
  if (history.state?.sheet) history.back();
  else go({ sheet: false });
}

// Leaving the details keeps the place that was being read, even after stepping on from the first one.
addEventListener('popstate', () => {
  const next = readAddress();
  if (state.sheet && next.story === null) go({ sheet: false });
  else go(next, { fromHistory: true });
});

/* ---------- the history of Russia ---------- */

let readTo = 0; // where the reader was, for coming back from a place

const openChapter = (index) => go({ sheet: false, story: index + 1 });

function closeStory() {
  if (history.state?.story) history.back();
  else go({ story: null });
}

function drawStory(before) {
  if (state.story === null) {
    if (ui.story.open) ui.story.close();
    return;
  }
  if (!ui.story.children.length) {
    const openPlace = (key) => {
      state.story = null;
      openLandmark(key);
    };
    ui.story.append(...storyPage({ openPlace, openChapter, close: closeStory }));
    ui.story.querySelector('.body').onscroll = (e) => ui.story.open && (readTo = e.target.scrollTop);
  }
  const body = ui.story.querySelector('.body');
  const back = readTo;
  if (!ui.story.open) ui.story.showModal();
  const heading = state.story ? ui.story.querySelector(`#story-${chapters[state.story - 1].id} h3`) : null;
  if (before !== null || !heading) body.scrollTop = back;
  if (heading && before !== state.story) heading.scrollIntoView({ block: 'start' });
  (heading ?? $('story-title')).focus({ preventScroll: true });
}

/* ---------- panels ---------- */

function drawDays() {
  ui.days.replaceChildren(
    ...trip.days.map((d, i) => {
      const [weekday, number] = d.date.split(' ');
      return el('button', { onclick: () => go({ day: i, stop: null, sheet: false }), 'aria-label': `${d.date}، ${d.title}` }, [
        el('b', {}, number),
        el('span', {}, weekday),
      ]);
    }),
  );
}

function badge(stop, number) {
  return el(
    'i',
    { class: stop.optional ? 'badge maybe' : 'badge', style: `--kind:${KINDS[stop.kind].color}`, 'aria-hidden': 'true' },
    number ? digits(number) : '',
  );
}

function drawUi() {
  const day = trip.days[state.day];
  const numbers = stopNumbers(day);
  const stop = day.stops[state.stop];
  [...ui.days.children].forEach((b, i) => (i === state.day ? b.setAttribute('aria-current', 'date') : b.removeAttribute('aria-current')));

  ui.when.textContent = stop ? clock(stop) : `${day.date}، ${day.gregorian}`;
  ui.name.textContent = stop ? stop.name : day.title;
  ui.open.textContent = stop ? 'مشخصات و تاریخچه' : day.options ? 'مقایسه‌ی دو گزینه' : 'نکته‌های روز';
  drawChoice(day);

  const version = state.day + (day.option?.id ?? '');
  if (ui.stops.dataset.day !== version) {
    ui.stops.dataset.day = version;
    ui.stops.replaceChildren(
      el('button', { onclick: showWholeDay }, 'کل روز'),
      ...day.stops.map((s, i) =>
        el('button', { onclick: () => go({ stop: i }) }, [badge(s, numbers[i]), s.name, s.optional ? el('small', {}, 'اختیاری') : '']),
      ),
    );
    ui.stops.scrollTo({ left: 0 });
    drawLabels(day, numbers);
  }
  [...ui.stops.children].forEach((b, i) => {
    const current = i === (state.stop === null ? 0 : state.stop + 1);
    b.setAttribute('aria-pressed', current);
    if (current) b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  });

  drawSheet(day, numbers);
}

function drawChoice(day) {
  ui.choice.hidden = !day.options;
  ui.choice.replaceChildren(
    ...(day.options ?? []).map((o) =>
      el('button', { 'aria-pressed': String(o === day.option), onclick: () => o !== day.option && pickOption(o.id) }, [
        o.name,
        o.suggested ? el('small', {}, 'پیشنهاد من') : '',
      ]),
    ),
  );
}

function drawSheet(day, numbers) {
  const wasOpen = ui.sheet.open;
  ui.panel.inert = state.sheet && !wide.matches;
  if (!state.sheet) {
    if (wasOpen) {
      ui.sheet.close();
      ui.open.focus({ preventScroll: true });
    }
    return;
  }
  const { stop } = state;
  const last = day.stops.length - 1;
  const steps = el('div', { class: 'steps' }, [
    el('button', { disabled: stop === null, onclick: () => go({ stop: stop === 0 ? null : stop - 1 }) }, stop === 0 ? 'کل روز' : 'قبلی'),
    el(
      'button',
      { disabled: stop === last, onclick: () => go({ stop: stop === null ? 0 : stop + 1 }) },
      stop === null ? 'اولین جا' : 'بعدی',
    ),
  ]);
  const body = stop === null ? dayDetails(day, pickOption) : stopDetails(day, stop, openChapter);
  const title = el('h2', { id: 'sheet-title', tabindex: '-1' }, stop === null ? day.title : day.stops[stop].name);
  const close = el('button', { class: 'close', 'aria-label': 'بستن', onclick: closeSheet }, '×');
  ui.sheet.replaceChildren(
    el('div', { class: 'top' }, [stop === null ? '' : badge(day.stops[stop], numbers[stop]), title, close]),
    el('div', { class: 'body' }, body),
    steps,
  );
  if (!wasOpen) ui.sheet.show();
  title.focus({ preventScroll: true });
}

/* ---------- labels over the map ---------- */

let labels = [];
const ruler = el('div', { class: 'ruler', 'aria-hidden': 'true' });

function drawLabels(day, numbers) {
  const seen = new Set();
  labels = [];
  day.stops.forEach((s, i) => {
    if (seen.has(s.key)) return;
    seen.add(s.key);
    const stem = el('u');
    const name = el('span', {}, s.key === 'hotel' ? 'هتل' : s.key === 'airport' ? 'فرودگاه' : s.name);
    const node = el('button', { 'aria-label': s.name, onclick: () => go({ stop: i, sheet: true }) }, [stem, badge(s, numbers[i]), name]);
    labels.push({ key: s.key, node, name, stem });
  });
  ui.labels.replaceChildren(ruler, ...labels.map((l) => l.node));
}

// Neighbours a street apart share a few pixels on the map: their numbers fan out, each tied to its true spot by a stem.
function spread(points) {
  const GAP = 31;
  for (let round = 0; round < 30; round++) {
    let moved = false;
    for (let i = 0; i < points.length; i++)
      for (let j = i + 1; j < points.length; j++) {
        const [a, b] = [points[i], points[j]];
        let [dx, dy] = [b.x - a.x, b.y - a.y];
        let far = Math.hypot(dx, dy);
        if (far >= GAP) continue;
        if (far < 0.5) [dx, dy, far] = [Math.cos(j * 2.4), Math.sin(j * 2.4), 1];
        const push = (GAP - Math.min(far, GAP - 0.5)) / 2 / far;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
        moved = true;
      }
    if (!moved) return;
  }
}

function drawRuler(space) {
  const km = [10, 5, 2, 1, 0.5, 0.2, 0.1].find((n) => n * scene.kilometre < 110) ?? 0.1;
  const text = km < 1 ? `${digits(km * 1000)} متر` : `${digits(km)} کیلومتر`;
  if (ruler.textContent !== text) ruler.textContent = text;
  ruler.style.width = `${(km * scene.kilometre).toFixed(1)}px`;
  ruler.style.left = `${space.left + 16}px`;
  ruler.style.bottom = `${space.bottom + 4}px`;
}

// Every stop keeps its number; a name shows only where it covers neither a number nor another name.
function placeLabels() {
  const shown = scene.isOverview;
  ui.labels.hidden = !shown;
  if (!shown) return;
  const space = scene.free;
  drawRuler(space);
  const taken = [];
  const free = (r) => taken.every((q) => r.x1 < q.x0 || r.x0 > q.x1 || r.y1 < q.y0 || r.y0 > q.y1);
  for (const l of labels) {
    l.true = scene.labelPoint(l.key);
    l.point = { ...l.true };
    if (l.key !== 'airport') continue;
    const half = (l.width || 200) / 2 + 8;
    l.point.x = Math.min(innerWidth - space.right - half, Math.max(space.left + half, l.point.x));
    l.point.y = Math.min(innerHeight - space.bottom - 20, Math.max(space.top + 36, l.point.y));
    l.away = Math.hypot(l.point.x - l.true.x, l.point.y - l.true.y) > 1;
    const text = l.away ? 'فرودگاه، ۲۸ کیلومتر اون‌طرف‌تر' : 'فرودگاه';
    if (l.name.textContent !== text) {
      l.name.textContent = text;
      l.width = l.name.offsetWidth;
    }
  }
  spread(labels.map((l) => l.point));
  for (const l of labels) {
    const [dx, dy] = [l.true.x - l.point.x, l.true.y - l.point.y];
    l.node.style.transform = `translate(${l.point.x.toFixed(1)}px, ${l.point.y.toFixed(1)}px)`;
    l.node.hidden = !l.point.visible;
    l.stem.style.width = l.away ? 0 : `${Math.hypot(dx, dy).toFixed(1)}px`;
    l.stem.style.rotate = `${Math.atan2(dy, dx).toFixed(3)}rad`;
    taken.push({ x0: l.point.x - 15, x1: l.point.x + 15, y0: l.point.y - 15, y1: l.point.y + 15 });
  }
  for (const l of labels) {
    const { x, y } = l.point;
    l.width ||= l.name.offsetWidth;
    const box = { x0: x - l.width / 2, x1: x + l.width / 2, y0: y - 42, y1: y - 17 };
    const fits = box.x0 > 4 && box.x1 < innerWidth - 4 && free(box);
    if (fits) taken.push(box);
    l.name.style.visibility = fits ? '' : 'hidden';
  }
}

// Labels let touches through, so a drag or a pinch may start on them; a tap finds its label here.
function labelAt(x, y) {
  if (ui.labels.hidden) return null;
  const onName = (l) => {
    const box = l.name.getBoundingClientRect();
    return l.name.style.visibility !== 'hidden' && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  };
  const shown = labels.filter((l) => !l.node.hidden);
  const far = (l) => Math.hypot(l.point.x - x, l.point.y - y);
  const badge = shown.filter((l) => far(l) <= 22).sort((a, b) => far(a) - far(b))[0];
  return (badge ?? shown.find(onName))?.key ?? null;
}

/* ---------- 3D ---------- */

function freeSpace() {
  const space = { left: 0, right: 0, top: header.offsetHeight, bottom: ui.panel.offsetHeight };
  if (!state.sheet) return space;
  if (wide.matches) space.left = ui.sheet.offsetWidth;
  else space.bottom = ui.sheet.offsetHeight;
  return space;
}

function openLandmark(key, sheet = true) {
  const here = trip.days[state.day].stops.findIndex((s) => s.key === key);
  if (here >= 0) return go({ stop: state.stop !== null && trip.days[state.day].stops[state.stop].key === key ? state.stop : here, sheet });
  const has = (stops) => stops.some((s) => s.key === key);
  const order = [trip.days[state.day], ...trip.days];
  const day = order.find((d) => has(d.stops)) ?? order.find((d) => d.options?.some((o) => has(o.stops)));
  if (!has(day.stops)) choose(day, day.options.find((o) => has(o.stops)).id);
  go({ day: trip.days.indexOf(day), stop: day.stops.findIndex((s) => s.key === key), sheet });
}

function listenToTouch() {
  const fingers = new Map();
  let moved = 0;
  let multi = false;
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  ui.scene.addEventListener('pointerdown', (e) => {
    ui.scene.setPointerCapture(e.pointerId);
    if (!fingers.size) [moved, multi] = [0, false];
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size > 1) multi = true;
  });
  ui.scene.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
    if (fingers.size === 2) {
      const before = spread();
      Object.assign(f, { x: e.clientX, y: e.clientY });
      const after = spread();
      if (before.d && after.d) scene.zoom(before.d / after.d, after.x, after.y);
      scene.isFree ? scene.pan(after.x - before.x, after.y - before.y) : scene.rotate(after.x - before.x, after.y - before.y);
      return;
    }
    moved += Math.hypot(dx, dy);
    Object.assign(f, { x: e.clientX, y: e.clientY });
    if (moved < 6 || fingers.size > 2) return;
    scene.isFree && e.buttons !== 2 ? scene.pan(dx, dy) : scene.rotate(dx, dy);
  });
  const lift = (e) => {
    if (!fingers.delete(e.pointerId) || e.type === 'pointercancel' || multi || moved >= 6) return;
    const key = labelAt(e.clientX, e.clientY) ?? scene.pick(e.clientX, e.clientY);
    if (key) openLandmark(key);
    else closeSheet();
  };
  ui.scene.addEventListener('pointerup', lift);
  ui.scene.addEventListener('pointercancel', lift);
  ui.scene.addEventListener('contextmenu', (e) => e.preventDefault());
  ui.scene.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      scene.zoom(Math.exp(e.deltaY * 0.001), e.clientX, e.clientY);
    },
    { passive: false },
  );
}

function start3d() {
  scene.setFree(freeSpace());
  scene.setDay(state.day);
  state.stop === null ? scene.showDay(true) : scene.showStop(state.stop, true);
  ready = true;
  scene.onHold = (key) => openLandmark(key, state.sheet);
  scene.onRelease = () => go({ stop: null, sheet: false }, { stay: true });
  listenToTouch();
  new ResizeObserver(() => {
    scene.resize();
    scene.setFree(freeSpace());
    scene.reframe(true);
  }).observe(ui.scene);
  const frame = (ms) => {
    if (state.story === null) {
      scene.render(ms / 1000);
      placeLabels();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame((ms) => {
    frame(ms);
    ui.cover.classList.add('gone');
  });
}

/* ---------- begin ---------- */

Object.assign(state, { day: firstVisitDay() }, location.hash ? readAddress() : {});
shownOption = trip.days[state.day].option;
drawDays();
drawUi();
drawStory(null);
ui.open.onclick = () => go({ sheet: true });
$('open-story').onclick = () => go({ sheet: false, story: 0 });
ui.story.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeStory();
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSheet();
});
wide.addEventListener('change', () => drawUi());

document.fonts.ready.then(async () => {
  await new Promise((r) => setTimeout(r, 30)); // let the cover paint before the heavy work
  try {
    scene = new MoscowScene(ui.scene);
  } catch (error) {
    console.error(error);
    document.body.classList.add('flat');
    ui.cover.replaceChildren(el('p', {}, 'این مرورگر سه‌بعدی رو نشون نمی‌ده. برنامه و لینک‌ها پایین صفحه کار می‌کنن.'));
    return;
  }
  scene.build([...new Set(trip.days[state.day].stops.map((s) => s.key))], start3d);
});
