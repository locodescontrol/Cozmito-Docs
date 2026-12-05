setupPinMap();
setupAssemblyChecklist();
setupExpressions();

const article = document.querySelector('.documentation');
const headings = [...article.querySelectorAll('.chapter > :is(h2, h3, h4), #mapa-interactivo')];
const indexLinks = [...document.querySelectorAll('.index a')];
const mobileIndex = document.querySelector('.mobile-index');

let selectedId;
function selectHeading(id) {
  const heading = document.getElementById(id);
  if (!heading || selectedId === id) return;

  selectedId = id;
  const chapterId = heading.closest('.chapter').getAttribute('aria-labelledby');
  for (const link of indexLinks) {
    if (link.getAttribute('href') === `#${id}`) {
      link.setAttribute('aria-current', 'location');
    } else {
      link.removeAttribute('aria-current');
    }
  }
  for (const item of document.querySelectorAll('.nav-section')) {
    item.classList.toggle('active', item.firstElementChild.getAttribute('href') === `#${chapterId}`);
  }
  for (const item of document.querySelectorAll('.nav-subsection')) {
    item.classList.toggle('active', Boolean(item.querySelector('[aria-current]')));
  }
}

let scrollUpdatePending = false;
function updateIndex() {
  const header = document.querySelector('.topbar');
  const readingLine = header.getBoundingClientRect().bottom + 48;
  const heading = headings.findLast(item => item.getBoundingClientRect().top <= readingLine);
  selectHeading((heading ?? headings[0]).id);
  scrollUpdatePending = false;
}

function scheduleIndexUpdate() {
  if (scrollUpdatePending) return;
  scrollUpdatePending = true;
  requestAnimationFrame(updateIndex);
}

document.addEventListener('scroll', scheduleIndexUpdate, { passive: true });
window.addEventListener('resize', scheduleIndexUpdate);
window.addEventListener('hashchange', scheduleIndexUpdate);
mobileIndex.addEventListener('click', event => {
  if (event.target.closest('a')) mobileIndex.open = false;
});
updateIndex();

const dialog = document.querySelector('.search-dialog');
const openButton = document.querySelector('.search-open');
const searchInput = document.querySelector('#search-input');
const results = document.querySelector('.search-results');
const searchStatus = document.querySelector('.search-status');

function normalize(text) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

const searchIndex = headings.map(heading => {
  const title = heading.textContent.trim().replace(/^\d{2}(?=[\p{L}])/u, '');
  const blocks = [];
  let next = heading.nextElementSibling;
  while (next && !next.matches('h3, h4')) {
    const elements = next.matches('.table-wrap') ? [...next.querySelectorAll('tr')] : [next];
    for (const element of elements) {
      const text = element.textContent.replace(/\s+/g, ' ').trim();
      blocks.push({ text, normalized: normalize(text) });
    }
    next = next.nextElementSibling;
  }
  return { id: heading.id, title, name: normalize(title), blocks };
});

function showResults() {
  const query = normalize(searchInput.value.trim());
  results.replaceChildren();
  if (!query) {
    searchStatus.textContent = 'Escribe un término para encontrar la sección correspondiente.';
    return;
  }

  const words = query.split(/\s+/);
  const matches = searchIndex.flatMap(entry => {
    const content = [entry.name, ...entry.blocks.map(block => block.normalized)].join(' ');
    if (!words.every(word => content.includes(word))) return [];

    const block = entry.blocks.find(item => item.normalized.includes(query))
      ?? entry.blocks.find(item => words.some(word => item.normalized.includes(word)));
    const matchPosition = block ? Math.max(0, block.normalized.indexOf(words[0])) : 0;
    const start = Math.max(0, matchPosition - 35);
    const excerpt = block?.text.slice(start, start + 130) ?? '';
    const snippet = `${start ? '…' : ''}${excerpt}${block && start + 130 < block.text.length ? '…' : ''}`;
    const rank = (entry.name.includes(query) ? 2 : 0) + (block?.normalized.includes(query) ? 1 : 0);
    return [{ ...entry, snippet, rank }];
  }).sort((first, second) => second.rank - first.rank);

  searchStatus.textContent = matches.length === 0 ? 'No se encontraron coincidencias.'
    : matches.length === 1 ? '1 sección encontrada.' : `${matches.length} secciones encontradas.`;

  for (const match of matches) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = `#${match.id}`;
    link.textContent = match.title;
    if (match.snippet) {
      const snippet = document.createElement('span');
      snippet.textContent = match.snippet;
      link.append(snippet);
    }
    item.append(link);
    results.append(item);
  }
}

function openSearch() {
  if (dialog.open) return;
  dialog.showModal();
  searchInput.select();
  showResults();
}

if (typeof dialog.showModal === 'function') {
  openButton.hidden = false;
  openButton.addEventListener('click', openSearch);
  document.querySelector('.search-close').addEventListener('click', () => dialog.close());
  searchInput.addEventListener('input', showResults);
  searchInput.addEventListener('keydown', event => {
    const firstResult = results.querySelector('a');
    if (event.key === 'ArrowDown' && firstResult) {
      event.preventDefault();
      firstResult.focus();
    }
  });
  results.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;

    event.preventDefault();
    dialog.close();
    mobileIndex.open = false;
    const id = decodeURIComponent(link.hash.slice(1));
    const heading = document.getElementById(id);
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    window.location.hash = id;
    heading.scrollIntoView();
    selectHeading(id);
  });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openSearch();
    }
  });
}

function connectionRows(topic) {
  const table = document.querySelector(`#${CSS.escape(topic)} ~ .table-wrap table`);
  return [...table.tBodies[0].rows].map(row => [...row.cells].map(cell => cell.textContent.trim()));
}

function setupPinMap() {
  const map = document.querySelector('.pin-map');
  const buttons = [...map.querySelectorAll('button[data-topic]')];
  const title = map.querySelector('#componente-seleccionado');
  const values = map.querySelector('.pin-map-values');
  const link = map.querySelector('.pin-map-link');
  const motors = connectionRows('distribución-de-los-motores');
  const power = connectionRows('alimentación-de-los-dos-tb6612fng')
    .filter(([pin]) => ['VM', 'VCC', 'GND'].includes(pin));

  function showComponent(button) {
    const { topic, motor } = button.dataset;
    const rows = connectionRows(topic);
    let pins = rows;
    if (motor) {
      const [, , driver, channel, terminals] = motors.find(([id]) => id === motor);
      const signals = rows.filter(([label]) => label.includes(` ${motor} `))
        .map(([, pin, gpio]) => [pin, gpio]);
      const [, , standby] = rows.find(([, pin]) => pin === 'STBY');
      pins = [
        ['Driver', `${driver} · Canal ${channel}`],
        ['Bornes del motor', terminals],
        ...signals,
        ['STBY compartido', standby],
        ...power,
      ];
    }

    for (const item of buttons) {
      item.setAttribute('aria-pressed', String(item === button));
    }
    title.textContent = button.getAttribute('aria-label') ?? button.textContent.trim();
    values.replaceChildren(...pins.map(([pin, connection]) => {
      const row = document.createElement('div');
      const term = document.createElement('dt');
      const definition = document.createElement('dd');
      term.textContent = pin;
      definition.textContent = connection;
      row.append(term, definition);
      return row;
    }));
    link.href = `#${topic}`;
  }

  map.addEventListener('click', event => {
    const button = event.target.closest('button[data-topic]');
    if (button) showComponent(button);
  });
  showComponent(buttons[0]);
  map.hidden = false;
}

function setupAssemblyChecklist() {
  const list = document.querySelector('.assembly-list');
  const panel = document.querySelector('.assembly-progress');
  const counter = panel.querySelector('[role="status"]');
  const progress = panel.querySelector('progress');
  const storageMessage = panel.querySelector('.assembly-storage-message');
  const storageKey = 'cozmito.montaje';
  let savedSteps = [];
  try {
    savedSteps = (localStorage.getItem(storageKey) ?? '').split(',');
  } catch {
    storageMessage.hidden = false;
  }

  const checkboxes = [...list.querySelectorAll('[data-step]')].map(step => {
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    const text = document.createElement('span');
    checkbox.type = 'checkbox';
    checkbox.value = step.dataset.step;
    checkbox.checked = savedSteps.includes(checkbox.value);
    text.append(...step.childNodes);
    label.append(checkbox, text);
    step.append(label);
    return checkbox;
  });

  function updateProgress() {
    const complete = checkboxes.filter(checkbox => checkbox.checked);
    progress.value = complete.length;
    counter.textContent = `${complete.length} de ${checkboxes.length} pasos completados`;
    return complete;
  }

  list.addEventListener('change', () => {
    const complete = updateProgress();
    try {
      localStorage.setItem(storageKey, complete.map(checkbox => checkbox.value).join(','));
      storageMessage.hidden = true;
    } catch {
      storageMessage.hidden = false;
    }
  });
  progress.max = checkboxes.length;
  updateProgress();
  panel.hidden = false;
}

function setupExpressions() {
  const robot = document.querySelector('.hero-art .robot');
  const expressions = ['curiosidad', 'felicidad', 'tristeza', 'sorpresa', 'enfado', 'sueno'];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timer;

  function changeExpression() {
    const options = expressions.filter(expression => expression !== robot.dataset.expression);
    robot.dataset.expression = options[Math.floor(Math.random() * options.length)];
  }

  function scheduleExpression() {
    clearTimeout(timer);
    if (document.hidden || reducedMotion.matches) return;

    const delay = 4000 + Math.random() * 3000;
    timer = setTimeout(() => {
      changeExpression();
      scheduleExpression();
    }, delay);
  }

  if (!reducedMotion.matches) changeExpression();
  document.addEventListener('visibilitychange', scheduleExpression);
  reducedMotion.addEventListener('change', scheduleExpression);
  scheduleExpression();
}
