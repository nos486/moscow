// Contents of the details sheet for a stop and for a whole day.
import history from './history.json';
import { photo } from './photo.js';
import trip from './trip.json';
import { clock, digits, duration, el, KINDS } from './text.js';

const LINES = Object.fromEntries(trip.lines.map((l) => [l.id, l]));
const ROUTE_TYPE = { metro: 'mt', walk: 'pd', car: 'auto' };
const RED_SQUARE = trip.days.flatMap((d) => d.stops).find((s) => s.key === 'redsq').at;
const MODE = { metro: 'مترو', walk: 'پیاده', car: 'ماشین' };

const yandexPlace = (ru) => 'https://yandex.com/maps/?text=' + encodeURIComponent('Москва, ' + ru);
const yandexRoute = (from, to) => `https://yandex.com/maps/?rtext=${from.at}~${to.at}&rtt=${ROUTE_TYPE[to.leg.mode]}`;
const yandexFromHere = (to) => `https://yandex.com/maps/?rtext=~${to.at}&rtt=${ROUTE_TYPE[to.leg.mode]}`;
const isHotel = (stop) => stop.key === 'hotel';
const routeName = (stop) => (isHotel(stop) ? 'مترو دینامو' : stop.name);
const link = (href, text, main) => el('a', { href, target: '_blank', rel: 'noopener', class: main ? 'main' : 'second' }, text);
const russian = (text) => el('bdi', { lang: 'ru', dir: 'ltr' }, text);

function facts(rows) {
  return el(
    'dl',
    {},
    rows.filter(([, value]) => value).map(([label, value]) => el('div', {}, [el('dt', {}, label), el('dd', {}, value)])),
  );
}

// Straight-line distance, good enough to tell "around the corner" from "across the city".
function fromRedSquare([lat, lon]) {
  const [y, x] = RED_SQUARE;
  const km = Math.hypot((lat - y) * 111.2, (lon - x) * 111.2 * Math.cos((y * Math.PI) / 180));
  if (km < 0.4) return '';
  return `فاصله‌ی مستقیم تا میدان سرخ حدود ${digits(km < 10 ? Math.round(km * 2) / 2 : Math.round(km))} کیلومتره.`;
}

function past(story) {
  if (!story.history) return [];
  return [
    el('section', { class: 'story' }, [
      el('h3', {}, story.about ? `تاریخچه‌ی ${story.about}` : 'تاریخچه'),
      story.built ? el('p', { class: 'built' }, `ساخت: ${story.built}`) : '',
      ...story.history.map((text) => el('p', {}, text)),
    ]),
    el('section', { class: 'story' }, [
      el('h3', {}, 'جالبه بدونی'),
      el(
        'ul',
        {},
        story.curious.map((text) => el('li', {}, text)),
      ),
      story.wiki
        ? el(
            'a',
            { class: 'more', href: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(story.wiki), target: '_blank', rel: 'noopener' },
            'بیشتر توی ویکی‌پدیا (انگلیسی)',
          )
        : '',
    ]),
  ];
}

function copyName(ru) {
  const button = el('button', { class: 'second' }, 'کپی اسم روسی');
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(ru);
      button.textContent = 'کپی شد';
    } catch {
      button.textContent = 'کپی نشد، روی اسم نگه دار';
    }
  };
  return button;
}

function journey(previous, stop) {
  const { leg } = stop;
  const rides = leg.rides.map((r) =>
    el('li', { style: `--line:${LINES[r.line].color}` }, [
      `${LINES[r.line].name}، ${digits(r.stations)} ایستگاه`,
      el('span', {}, [russian(r.from), ' تا ', russian(r.to)]),
    ]),
  );
  return el('section', {}, [
    el('h3', {}, `از ${routeName(previous)} تا ${isHotel(stop) ? routeName(stop) : 'اینجا'}`),
    el('p', {}, `${MODE[leg.mode]}، حدود ${duration(leg.minutes)}، ${digits(leg.km)} کیلومتر`),
    rides.length ? el('ol', { class: 'rides' }, rides) : '',
    el('div', { class: 'links' }, [
      link(yandexRoute(previous, stop), 'نقشه‌ی این مسیر'),
      isHotel(previous) ? link(yandexFromHere(stop), 'مسیر از جایی که هستم') : '',
    ]),
    isHotel(previous) || isHotel(stop)
      ? el('p', { class: 'hint' }, [
          'به جای هتل، مترو دینامو توی مسیره. اگر یاندکس نوشت ',
          russian('Аэропорт'),
          '، منظورش محله‌ی دور همین ایستگاهه، نه فرودگاه.',
        ])
      : '',
  ]);
}

export function stopDetails(day, index) {
  const stop = day.stops[index];
  const story = history[stop.key];
  return [
    story.history ? photo(stop, story) : '',
    facts([
      ['ساعت', clock(stop)],
      ['مدت', stop.to && duration(stop.to - stop.from)],
      ['هزینه برای هر نفر', stop.price],
      ['نوع', KINDS[stop.kind].name],
    ]),
    stop.note ? el('p', { class: 'note' }, stop.note) : '',
    el('section', {}, [
      el('h3', {}, 'کجاست'),
      el('p', {}, `${story.where} ${fromRedSquare(stop.at)}`),
      el('p', { class: 'ru' }, russian(stop.ru)),
      el('div', { class: 'links' }, [
        link(yandexPlace(stop.ru), 'نقشه‌ی یاندکس', true),
        stop.site ? link(stop.site, 'سایت رسمی') : '',
        copyName(stop.ru),
      ]),
    ]),
    stop.leg ? journey(day.stops[index - 1], stop) : '',
    ...past(story),
  ];
}

export function dayDetails(day) {
  return [
    el('p', { class: 'date' }, `${day.date}، ${day.gregorian}`),
    el('p', { class: 'note' }, day.tip),
    ...day.extras.map((x) =>
      el('section', {}, [
        el('h3', {}, `جای اضافه: ${x.name}`),
        el('p', {}, x.note),
        el('p', { class: 'ru' }, russian(x.ru)),
        el('div', { class: 'links' }, link(yandexPlace(x.ru), 'نقشه‌ی یاندکس')),
      ]),
    ),
  ];
}
