const root = document.documentElement;
const theme = document.querySelector('.theme');
const appearance = matchMedia('(prefers-color-scheme: dark)');

function syncTheme() {
  const dark = root.dataset.theme === 'dark';
  theme.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  document.querySelector('meta[name="theme-color"]').content = dark ? '#10151d' : '#ffffff';
}

theme.hidden = false;
theme.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch {}
  syncTheme();
});
appearance.addEventListener('change', () => {
  try { if (localStorage.getItem('theme')) return; } catch {}
  root.dataset.theme = appearance.matches ? 'dark' : 'light';
  syncTheme();
});
syncTheme();
document.querySelector('[data-year]').textContent = new Date().getFullYear();

const copy = document.querySelector('.copy');
const email = document.querySelector('#contact a');
const label = copy.querySelector('span');
let resetCopy;
copy.hidden = false;
copy.addEventListener('click', async () => {
  clearTimeout(resetCopy);
  try {
    await navigator.clipboard.writeText(email.textContent);
    label.textContent = 'Copied';
  } catch {
    // Keep the address selected for manual copying if clipboard access is blocked.
    const selection = getSelection();
    selection.selectAllChildren(email);
    let copied = false;
    try { copied = document.execCommand('copy'); } catch {}
    if (copied) selection.removeAllRanges();
    label.textContent = copied ? 'Copied' : 'Address selected';
  }
  resetCopy = setTimeout(() => { label.textContent = 'Copy address'; }, 1800);
});

const main = document.querySelector('main');
const header = document.querySelector('header');
const tabs = [...document.querySelectorAll('nav a')];
const sections = [...main.querySelectorAll('section')];
const home = document.querySelector('#home');
const drawing = document.querySelector('.drawing');
const editor = document.querySelector('.editor');
const toggle = editor.querySelector('.reader');
const follow = document.querySelector('.follow');
const lines = [...editor.querySelector('.lines').children];
const linked = [...main.querySelectorAll('[data-key]')];
const mobile = matchMedia('(max-width: 660px)');
const sectionKeys = { home: 'headline', services: 'services', team: 'person', contact: 'email' };
const services = [...document.querySelectorAll('article')];

let expanded = false;
let current = 'web';
let homeKey = 'web';
let pinned = hashDestination();
let hover = null;
let focus = null;
let flash = '';
let flashTimer;
let previousLine;
let previousHot;

function hashDestination() {
  const id = location.hash.slice(1);
  return document.getElementById(id)?.matches('section, article') ? id : '';
}

// Each key connects a source line, its rendered content and (for services) a layer.
function paint() {
  const item = hover || focus;
  const key = item?.dataset.key || flash || current;
  const activeLine = lines.includes(item) ? item : lines.find(line => line.dataset.key === key);
  const hot = !!(item || flash);
  if (activeLine === previousLine && hot === previousHot) return;
  previousHot = hot;
  for (const el of linked) {
    const matches = el.dataset.key === key;
    const source = el.closest('.lines');
    el.classList.toggle('active', matches && (source ? el === activeLine : !!el.closest('.drawing')));
    el.classList.toggle('hot', matches && hot && !source);
  }

  if (activeLine === previousLine) return;
  previousLine = activeLine;
  const number = lines.indexOf(activeLine) + 1;
  editor.querySelector('.location').textContent = 'Ln ' + number;
  follow.querySelector('.number').textContent = number;
  follow.querySelector('code').replaceChildren(...Array.from(activeLine.childNodes, node => node.cloneNode(true)));
}

function syncScroll() {
  const top = header.offsetHeight;
  const probe = top + (innerHeight - top) * .29;
  const split = expanded && !mobile.matches;
  follow.hidden = split || editor.getBoundingClientRect().bottom >= top;
  let section = 'home';
  for (const el of sections) {
    if (el.getBoundingClientRect().top <= probe) section = el.id;
  }
  if (scrollY + innerHeight >= root.scrollHeight - 2) section = 'contact';
  if (pinned) section = document.getElementById(pinned).closest('section').id;

  current = sectionKeys[section];
  if (section === 'home') current = homeKey;
  if (section === 'services') {
    for (const service of services) {
      if (service.getBoundingClientRect().top <= probe) current = service.id;
    }
    if (pinned) current = pinned;
  }
  for (const tab of tabs) {
    const active = tab.hash === '#' + section;
    if (active !== tab.hasAttribute('aria-current')) {
      if (active) tab.setAttribute('aria-current', 'location');
      else tab.removeAttribute('aria-current');
    }
  }
  paint();
}

let frame;
function queueSync() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = null;
    syncScroll();
  });
}
window.addEventListener('scroll', queueSync, { passive: true });
window.addEventListener('resize', queueSync);

function clearSelection() {
  clearTimeout(flashTimer);
  flash = pinned = '';
  hover = focus = null;
}
function releaseNavigation() {
  if (!pinned && !flash) return;
  clearSelection();
  queueSync();
}
// Keep the requested tab active when two destinations share the bottom scroll limit.
window.addEventListener('wheel', releaseNavigation, { passive: true });
window.addEventListener('touchmove', releaseNavigation, { passive: true });
window.addEventListener('pointerdown', event => {
  if (event.target === root) releaseNavigation();
});
window.addEventListener('popstate', () => {
  // A native anchor click can dispatch popstate as well as Back and Forward.
  const id = hashDestination();
  if (id === pinned) return;
  clearSelection();
  pinned = id;
  queueSync();
});

function highlight(key) {
  flash = key;
  flashTimer = setTimeout(() => {
    flash = '';
    paint();
  }, 1500);
}

for (const item of linked) {
  item.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || hover === item) return;
    if (!expanded && follow.hidden && !item.matches('article, .drawing *, .lines a')) return;
    hover = item;
    paint();
  });
  item.addEventListener('pointerleave', () => {
    if (hover === item) {
      hover = null;
      paint();
    }
  });
  item.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) {
      focus = item;
      paint();
    }
  });
  item.addEventListener('focusout', () => {
    focus = null;
    paint();
  });
}

// On a phone, bring the matching source into view on the first tap.
// Once the diagram is at the top, links go straight to their services.
function previewLayer(key) {
  if (!mobile.matches) return false;
  const toDrawing = drawing.getBoundingClientRect().top - header.offsetHeight;
  if (toDrawing <= 50 || editor.getBoundingClientRect().bottom <= innerHeight) return false;
  clearSelection();
  homeKey = key;
  highlight(key);
  const line = lines.find(line => line.dataset.key === key);
  const toLine = line.getBoundingClientRect().bottom - innerHeight + 8;
  window.scrollBy({ top: Math.max(toDrawing - 4, toLine) });
  syncScroll();
  return true;
}

// The labels also provide keyboard access to the SVG layers.
for (const slab of drawing.querySelectorAll('.slab')) {
  slab.addEventListener('click', () => {
    const key = slab.dataset.key;
    if (!previewLayer(key)) drawing.querySelector('a[href="#' + key + '"]').click();
  });
}
for (const link of document.querySelectorAll('a[href^="#"]:not(.skip)')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const id = link.hash.slice(1);
    if (event.detail && drawing.contains(link) && previewLayer(id)) {
      event.preventDefault();
      return;
    }
    clearSelection();
    pinned = id;
    if (id === 'home') homeKey = link.dataset.key || (expanded ? 'headline' : 'web');
    if (link.dataset.key) highlight(link.dataset.key);
    syncScroll();
  });
}

function layout() {
  main.classList.toggle('expanded', expanded);
  if (expanded && !mobile.matches) main.prepend(editor);
  else home.append(editor);
  toggle.setAttribute('aria-expanded', String(expanded));
  toggle.querySelector('span').textContent = expanded ? 'Collapse' : 'Full source';
  syncScroll();
}

function setSource(open) {
  const destination = current;
  const inContent = !follow.hidden || home.getBoundingClientRect().bottom <= header.offsetHeight + 50;
  clearSelection();
  expanded = open;
  homeKey = expanded ? 'headline' : 'web';
  if (mobile.matches && expanded && inContent) homeKey = destination;
  layout();
  if (mobile.matches) {
    (expanded ? editor : drawing).scrollIntoView();
  } else if (inContent) {
    const target = lines.find(line => line.dataset.key === destination);
    pinned = target.hash.slice(1);
    document.getElementById(pinned).scrollIntoView({ behavior: 'instant' });
  } else {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  syncScroll();
  const control = !mobile.matches && !follow.hidden ? follow.querySelector('.reader') : toggle;
  control.focus({ preventScroll: true });
}

toggle.hidden = false;
toggle.addEventListener('click', () => setSource(!expanded));
follow.querySelector('.reader').addEventListener('click', () => setSource(true));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && expanded) setSource(false);
  if (['ArrowUp', 'ArrowDown', 'PageDown', 'PageUp', ' ', 'Home', 'End', 'Tab'].includes(event.key)) {
    releaseNavigation();
  }
});
mobile.addEventListener('change', () => {
  clearSelection();
  layout();
});
window.addEventListener('load', syncScroll);
syncScroll();
