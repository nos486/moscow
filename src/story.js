// The history of Russia: a page of its own, whose chapters lead to the places of the trip and back.
import { photo } from './photo.js';
import { versions } from './plan.js';
import russia from './russia.json';
import { el } from './text.js';

const places = new Map([...versions.flat()].reverse().map((s) => [s.key, s.name]));
export const chapters = russia.chapters;

// The chapters a place belongs to, with what ties them together.
export const chaptersOf = (key) =>
  chapters.flatMap((c, index) => c.here.filter(([k]) => k === key).map(([, why]) => ({ index, title: c.title, years: c.years, why })));

function chapter(c, openPlace) {
  return el('section', { class: 'chapter', id: `story-${c.id}` }, [
    el('p', { class: 'years' }, c.years),
    el('h3', { tabindex: '-1' }, c.title),
    photo({ key: `story-${c.id}`, name: c.photo }, c),
    ...c.text.map((text) => el('p', {}, text)),
    el('h4', {}, 'کجا می‌بینیش'),
    el(
      'ul',
      { class: 'ties' },
      c.here.map(([key, why]) => el('li', {}, [el('button', { onclick: () => openPlace(key) }, places.get(key)), el('span', {}, why)])),
    ),
  ]);
}

// `openChapter` takes the number of a chapter, `openPlace` the key of a place.
export function storyPage({ openPlace, openChapter, close }) {
  const jump = (id, content) => el('button', { onclick: () => openChapter(chapters.findIndex((c) => c.id === id)) }, content);
  return [
    el('div', { class: 'top' }, [
      el('h2', { id: 'story-title', tabindex: '-1' }, 'تاریخی که باید بدونی'),
      el('button', { class: 'close', 'aria-label': 'بستن', onclick: close }, '×'),
    ]),
    el('div', { class: 'body' }, [
      el('div', { class: 'read' }, [
        ...russia.intro.map((text) => el('p', {}, text)),
        el(
          'ul',
          { class: 'three' },
          russia.three.map(([name, why, id]) => el('li', {}, jump(id, [el('b', {}, name), el('span', {}, why)]))),
        ),
        el('details', {}, [
          el('summary', {}, 'خط زمان، از اول تا آخر'),
          el(
            'ol',
            { class: 'timeline' },
            russia.timeline.map(([year, event]) => el('li', {}, [el('b', {}, year), el('span', {}, event)])),
          ),
        ]),
        el('details', {}, [
          el('summary', {}, 'فهرست فصل‌ها'),
          el(
            'ul',
            { class: 'contents' },
            chapters.map((c) => el('li', {}, jump(c.id, [el('b', {}, c.title), el('span', {}, c.years)]))),
          ),
        ]),
        ...chapters.map((c) => chapter(c, openPlace)),
        el('p', { class: 'hint' }, russia.sources),
      ]),
    ]),
  ];
}
