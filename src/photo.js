// A real photo of each place, looked up on Wikimedia when its details open, with the photographer and licence.
import { el } from './text.js';

const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const WIKIPEDIA = 'https://en.wikipedia.org/w/api.php';
const INFO = {
  prop: 'imageinfo',
  iiprop: 'url|mime|extmetadata',
  iiurlwidth: 960,
  iiextmetadatafilter: 'Artist|LicenseShortName',
};

async function ask(api, query) {
  const url = `${api}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, origin: '*', ...query })}`;
  const reply = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!reply.ok) throw new Error(`Wikimedia ${reply.status}`);
  return (await reply.json()).query?.pages ?? [];
}

const plain = (html = '') => new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();

function read(page) {
  const info = page?.imageinfo?.[0];
  if (info?.mime !== 'image/jpeg') return null; // logos, maps and coats of arms are PNG or SVG
  const meta = info.extmetadata ?? {};
  return {
    src: info.thumburl,
    page: info.descriptionurl,
    credit: [plain(meta.Artist?.value).slice(0, 80), plain(meta.LicenseShortName?.value)].filter(Boolean).join('، '),
  };
}

async function chosenFiles({ files }) {
  if (!files) return null;
  const titles = files.map((f) => 'File:' + f);
  const pages = await ask(COMMONS, { titles: titles.join('|'), ...INFO });
  return titles.map((t) => read(pages.find((p) => p.title === t))).find(Boolean);
}

async function articlePhoto({ wiki, noArticlePhoto }) {
  if (!wiki || noArticlePhoto) return null;
  const [article] = await ask(WIKIPEDIA, { titles: wiki, redirects: 1, prop: 'pageimages', piprop: 'name' });
  if (!article?.pageimage) return null;
  const [page] = await ask(WIKIPEDIA, { titles: 'File:' + article.pageimage, ...INFO });
  return read(page);
}

// Where the article has no fitting photo: ones taken on the spot whose file name also names the place.
async function photoNearby({ near }, at) {
  if (!near) return null;
  const spot = { generator: 'geosearch', ggscoord: at.join('|'), ggsradius: 300, ggslimit: 50, ggsnamespace: 6 };
  const pages = await ask(COMMONS, { ...spot, ...INFO });
  const name = new RegExp(near, 'i');
  return pages
    .filter((p) => name.test(p.title))
    .map(read)
    .find(Boolean);
}

async function search(stop, story) {
  let failed = null;
  for (const source of [chosenFiles, photoNearby, articlePhoto]) {
    try {
      const found = await source(story, stop.at);
      if (found) return found;
    } catch (error) {
      failed = error;
    }
  }
  if (failed) throw failed;
  return null;
}

const found = new Map();

function lookUp(stop, story) {
  if (!found.has(stop.key)) {
    const result = search(stop, story);
    result.catch(() => found.delete(stop.key)); // offline now, so try again the next time it opens
    found.set(stop.key, result);
  }
  return found.get(stop.key);
}

export function photo(stop, story) {
  const name = story.photo ?? story.about ?? stop.name;
  const image = el('img', { alt: name, loading: 'lazy' });
  const credit = el('a', { target: '_blank', rel: 'noopener' }, 'عکس داره میاد…');
  const figure = el('figure', { class: 'photo' }, [image, el('figcaption', {}, [name, credit])]);
  image.onerror = () => figure.remove();
  lookUp(stop, story).then(
    (result) => {
      if (!result) return figure.remove();
      image.src = result.src;
      credit.href = result.page;
      credit.replaceChildren('عکس: ', el('bdi', {}, result.credit || 'Wikimedia Commons'));
    },
    () => figure.remove(),
  );
  return figure;
}
