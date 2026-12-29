// Contents of the details sheet for a stop and for a whole day.
import guides from './guide.json';
import history from './history.json';
import { photo } from './photo.js';
import { chaptersOf } from './story.js';
import trip, { originOf } from './plan.js';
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

// How to spend the time there: where to get off, where to start, what to see in which order, where to sit down.
function visit(stop) {
  const guide = guides[stop.guide ?? stop.key];
  if (!guide) return '';
  const place = (ru) => (ru ? el('a', { class: 'spot', href: yandexPlace(ru), target: '_blank', rel: 'noopener' }, russian(ru)) : '');
  const part = (title, ...content) => [el('h4', {}, title), ...content];
  const text = (title, value) => (value ? part(title, el('p', {}, value)) : []);
  const items = (tag, rows) =>
    el(
      tag,
      {},
      rows.map(([line, ru]) => el('li', {}, [line, place(ru)])),
    );
  return el('section', { class: 'guide' }, [
    el('h3', {}, 'چطوری ببینمش'),
    el('p', { class: 'what' }, guide.what),
    ...(guide.metro
      ? part(
          'مترو',
          ...guide.metro.map(([station, how]) => el('p', { class: 'station' }, [el('b', {}, russian(station)), el('span', {}, how)])),
        )
      : []),
    ...text('از کجا شروع کنم', guide.start),
    ...part('به ترتیب', items('ol', guide.steps)),
    ...text('داخلش برو', guide.inside),
    ...text('فقط از بیرون', guide.outside),
    ...(guide.food ? part('کافه و غذا', items('ul', guide.food)) : []),
    ...text('حواست باشه', guide.tip),
  ]);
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

// `skipped` is the optional stop in between, for whoever did go there.
function journey(previous, stop, skipped) {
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
      skipped ? link(yandexRoute(skipped, stop), `مسیر از ${skipped.name}`) : '',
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

// The place's part in the history of the country, each leading to its chapter.
function ties(stop, openChapter) {
  const found = chaptersOf(stop.key);
  if (!found.length) return '';
  return el('section', {}, [
    el('h3', {}, 'ربطش به تاریخ روسیه'),
    el(
      'ul',
      { class: 'ties' },
      found.map((c) =>
        el('li', {}, [el('button', { onclick: () => openChapter(c.index) }, `${c.title} (${c.years})`), el('span', {}, c.why)]),
      ),
    ),
  ]);
}

export function stopDetails(day, index, openChapter) {
  const stop = day.stops[index];
  const story = history[stop.key];
  const origin = originOf(day.stops, index);
  return [
    story.history ? photo(stop, story) : '',
    facts([
      ['ساعت', clock(stop)],
      ['مدت', stop.to && duration(stop.to - stop.from)],
      ['هزینه برای هر نفر', stop.price],
      ['نوع', KINDS[stop.kind].name + (stop.optional ? '، اختیاری' : '')],
    ]),
    stop.note ? el('p', { class: 'note' }, stop.note) : '',
    visit(stop),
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
    stop.leg ? journey(day.stops[origin], stop, origin < index - 1 ? day.stops[index - 1] : null) : '',
    ties(stop, openChapter),
    ...past(story),
  ];
}

function optionCard(option, chosen, pick) {
  const list = (title, items) => [
    el('h4', {}, title),
    el(
      'ul',
      {},
      items.map((text) => el('li', {}, text)),
    ),
  ];
  const places = option.stops.filter((s) => s.kind !== 'move');
  return el('section', { class: chosen ? 'option chosen' : 'option' }, [
    el('h3', {}, option.name),
    option.suggested ? el('p', { class: 'built' }, 'پیشنهاد من') : '',
    ...list('خوبی‌هاش', option.good),
    ...list('حواست باشه', option.mind),
    el('h4', {}, 'هزینه برای هر نفر'),
    el('p', {}, option.cost),
    ...list(
      'برنامه‌ش',
      places.map((s) => `${clock(s).split(' ')[0]} ${s.name}${s.optional ? ' (اختیاری)' : ''}`),
    ),
    el(
      'button',
      { class: chosen ? 'second' : 'main', disabled: chosen, onclick: () => pick(option.id) },
      chosen ? 'انتخاب شده' : 'همین رو می‌خوام',
    ),
  ]);
}

export function dayDetails(day, pick) {
  return [
    el('p', { class: 'date' }, `${day.date}، ${day.gregorian}`),
    el('p', { class: 'note' }, day.tip),
    day.options
      ? el('section', {}, [
          el('h3', {}, 'از ۱۴:۱۵ به بعد، کدوم؟'),
          el('p', {}, 'هوا خوب بود اولی رو برو، برف و سرمای شدید بود دومی. هر وقت خواستی عوضش کن.'),
          el(
            'div',
            { class: 'options' },
            day.options.map((o) => optionCard(o, o === day.option, pick)),
          ),
        ])
      : '',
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
