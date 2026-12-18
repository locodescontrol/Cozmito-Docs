const circuits = setupPinMap();

const article = document.querySelector(".documentation");
const revisions = [...article.querySelectorAll("details.revision")];
// Las notas del capítulo 09 son la fuente de las versiones visibles.
function updateVersions() {
  const groups = { Web: [], Proyecto: [] };
  for (const card of revisions) {
    const type = card.querySelector(".revision-tag")?.textContent.trim();
    const version = card.querySelector(".revision-number")?.textContent.trim();
    if (!Object.hasOwn(groups, type) || !/^v?\d+(?:\.\d+)*$/i.test(version))
      continue;
    const number = version.replace(/^v/i, "");
    const expected =
      (type === "Web" ? "web-v" : "revision-v") + number.replaceAll(".", "-");
    if (!card.id || /^(?:web|revision)-v[\d-]+$/.test(card.id))
      card.id = expected;
    groups[type].push({ card, number, label: "V" + number });
  }
  for (const [type, notes] of Object.entries(groups)) {
    notes.sort((a, b) =>
      b.number.localeCompare(a.number, "es", { numeric: true }),
    );
    const current = notes[0];
    if (!current) continue;
    for (const el of document.querySelectorAll(
      '[data-version="' + type + '"]',
    )) {
      el.textContent = current.label;
      if (el.matches("a")) {
        el.href = "#" + current.card.id;
        el.setAttribute(
          "aria-label",
          type + " " + current.label + ", nota de actualización",
        );
      }
    }
    if (type === "Web")
      document.title = "Cozmito · Documentación web " + current.label;
  }
  for (const link of document.querySelectorAll(
    '.index a[href="#historial-proyecto"]',
  )) {
    const item = link.parentElement;
    item.parentElement
      .querySelectorAll('a[href^="#web-"]')
      .forEach((a) => a.parentElement.remove());
    for (const note of groups.Web) {
      const row = item.cloneNode(true);
      row.firstElementChild.textContent = "Web " + note.label;
      row.firstElementChild.href = "#" + note.card.id;
      item.before(row);
    }
    if (groups.Proyecto.length) {
      link.textContent = "Proyecto " + groups.Proyecto[0].label;
      link.href = "#" + groups.Proyecto[0].card.id;
      link.dataset.list = "historial-proyecto";
    }
  }
}
updateVersions();
const headings = [
  ...article.querySelectorAll(
    ".chapter > :is(h2, h3, h4), #mapa-interactivo, #diagrama, #pinout, .revision[id^='web-'], #historial-proyecto",
  ),
];
const indexLinks = [...document.querySelectorAll(".index a")];
const mobileIndex = document.querySelector(".mobile-index");

let selectedId;
function selectHeading(id) {
  const heading = document.getElementById(id);
  if (!heading || selectedId === id) return;

  selectedId = id;
  const chapterId = heading.closest(".chapter").getAttribute("aria-labelledby");
  for (const link of indexLinks) {
    if (link.getAttribute("href") === `#${id}` || link.dataset.list === id) {
      link.setAttribute("aria-current", "location");
    } else {
      link.removeAttribute("aria-current");
    }
  }
  for (const item of document.querySelectorAll(".nav-section")) {
    item.classList.toggle(
      "active",
      item.firstElementChild.getAttribute("href") === `#${chapterId}`,
    );
  }
  for (const item of document.querySelectorAll(".nav-subsection")) {
    item.classList.toggle(
      "active",
      Boolean(item.querySelector("[aria-current]")),
    );
  }
}

let scrollUpdatePending = false;
function updateIndex() {
  const header = document.querySelector(".topbar");
  const readingLine = header.getBoundingClientRect().bottom + 48;
  const heading = headings.findLast(
    (item) => item.getBoundingClientRect().top <= readingLine,
  );
  selectHeading((heading ?? headings[0]).id);
  if (heading) {
    try {
      if (localStorage.getItem("cozmito.lectura") !== heading.id)
        localStorage.setItem("cozmito.lectura", heading.id);
    } catch {}
  }
  scrollUpdatePending = false;
}

function scheduleIndexUpdate() {
  if (scrollUpdatePending) return;
  scrollUpdatePending = true;
  requestAnimationFrame(updateIndex);
}

function revealRevision(hash) {
  const card = revisions.find((item) => "#" + item.id === hash);
  if (card) card.open = true;
}
revealRevision(location.hash);
window.addEventListener("hashchange", () => revealRevision(location.hash));
document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (link) revealRevision(link.hash);
});

// Incluir todos los cambios al imprimir y restaurar la selección al terminar.
let folded = [];
window.addEventListener("beforeprint", () => {
  folded = revisions.filter((card) => !card.open);
  for (const card of folded) card.open = true;
});
window.addEventListener("afterprint", () => {
  for (const card of folded) card.open = false;
  folded = [];
});

document.addEventListener("scroll", scheduleIndexUpdate, { passive: true });
window.addEventListener("resize", scheduleIndexUpdate);
window.addEventListener("hashchange", scheduleIndexUpdate);
mobileIndex.addEventListener("click", (event) => {
  if (event.target.closest("a")) mobileIndex.open = false;
});
updateIndex();

const dialog = document.querySelector(".search-dialog");
const openButton = document.querySelector(".search-open");
const searchInput = document.querySelector("#search-input");
const results = document.querySelector(".search-results");
const searchStatus = document.querySelector(".search-status");

function normalize(text) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

const searchIndex = headings
  .filter((heading) => !heading.matches(".revision, .revision-list"))
  .map((heading) => {
    const title = heading.textContent
      .trim()
      .replace(/^\d{2}\s*(?=[\p{L}])/u, "")
      .replace(/\s+/g, " ");
    const blocks = [];
    let next = heading.nextElementSibling;
    while (next && !next.matches("h3, h4, .revision-list")) {
      if (next.matches(".shortcuts, template, .wiring, .pinout")) {
        next = next.nextElementSibling;
        continue;
      }
      const elements = next.matches(".table-wrap")
        ? [...next.querySelectorAll("tr")]
        : [next];
      for (const element of elements) {
        const text = element.textContent.replace(/\s+/g, " ").trim();
        blocks.push({ text, normalized: normalize(text) });
      }
      next = next.nextElementSibling;
    }
    return { id: heading.id, title, name: normalize(title), blocks };
  });
for (const card of revisions) {
  const title = card
    .querySelector("summary")
    .textContent.trim()
    .replace(/\s+/g, " ");
  const blocks = [...card.querySelectorAll(".revision-body :is(p, li)")].map(
    (item) => {
      const text = item.textContent.trim().replace(/\s+/g, " ");
      return { text, normalized: normalize(text) };
    },
  );
  searchIndex.push({ id: card.id, title, name: normalize(title), blocks });
}
for (const tab of document.querySelectorAll("#tool-body > [data-page]")) {
  const title = tab.dataset.title;
  searchIndex.push({
    id: "taller",
    tool: tab.dataset.page,
    title,
    name: normalize(title),
    blocks: [{ text: "Mi taller", normalized: "mi taller" }],
  });
}

const filters = document.getElementById("search-filters");
const categories = ["Todo", "Guía", "Componentes", "GPIO", "Sonidos", "Código", "Taller"];
let category = "Todo";
let indexed = false;
for (const name of categories) {
  const chip = document.createElement("button");
  chip.type = "button";
  chip.textContent = name;
  chip.onclick = () => {
    category = name;
    showResults();
    searchInput.focus();
  };
  filters.append(chip);
}

function buildSearch() {
  for (const entry of searchIndex) entry.kind = entry.tool ? "Taller" : "Guía";
  function add(kind, title, text, id, action, tool) {
    text = text.replace(/\s+/g, " ").trim();
    searchIndex.push({ kind, title, id, action, tool, name: normalize(title),
      blocks: [{ text, normalized: normalize(text) }] });
  }
  connectionRows("21-componentes-principales").forEach(([name, model], i) => {
    add("Componentes", name, model, "inventario", () => {
      document.getElementById("component").selectedIndex = i;
    }, "fichas");
  });
  for (const route of circuits) {
    add("GPIO", "GPIO " + route.pin + " · " + route.signal,
      route.name + " " + route.detail, "diagrama", route.select);
  }
  const faces = connectionRows("511-asociación-de-sonidos-y-expresiones");
  connectionRows("523-biblioteca-de-sonidos").forEach(([, name, text], i) => {
    add("Sonidos", name, "Sonido " + String(i + 1).padStart(2,"0") + " · " +
      faces[i].at(-1) + " · " + text, "sonoteca", () => {
        const track = document.querySelectorAll(".tracks button")[i];
        track.focus({ preventScroll: true });
        track.scrollIntoView({ block: "nearest" });
        if (track.getAttribute("aria-pressed") !== "true") track.click();
      });
  });
  const functions = new Map();
  for (const opt of document.getElementById("firmware-version").options) {
    for (const fn of Object.keys(window.versionesCozmito?.[opt.value] || {})) {
      if (!functions.has(fn)) functions.set(fn, []);
      functions.get(fn).push(opt);
    }
  }
  for (const [fn, versions] of functions) {
    const list = versions.map(v => v.text).join(" · ");
    const files = [...new Set(versions.map(v => v.dataset.file))].join(" ");
    add("Código", fn + "()", list + " · " + files, "firmware", () => {
      const detail = document.getElementById("function-match");
      detail.hidden = false;
      const label = document.createElement("strong");
      label.textContent = fn + "()";
      detail.replaceChildren(label, document.createTextNode(" · Función presente en"));
      for (const version of versions) {
        const line = document.createElement("div");
        line.textContent = version.text + " · " + version.dataset.file;
        detail.append(line);
      }
    }, "versiones");
  }
  for (const entry of searchIndex) {
    entry.key = searchKey(entry.name);
    entry.body = entry.blocks.map(b => searchKey(b.normalized)).join(" ");
  }
  indexed = true;
}

function searchKey(value) {
  return value.replace(/\bgpio[\s_-]*(\d+)/g, "gpio $1").replace(/\(\)$/, "");
}

function showResults() {
  if (!indexed) buildSearch();
  const query = searchKey(normalize(searchInput.value.trim()));
  const words = query.split(/\s+/).filter(Boolean);
  const gpio = query.match(/\bgpio (\d+)\b/)?.[1];
  for (const chip of filters.children)
    chip.setAttribute("aria-pressed", String(chip.textContent === category));
  results.replaceChildren();
  if (!words.length && category === "Todo") {
    searchStatus.textContent = "Elige una categoría o escribe para buscar en toda la web.";
    return;
  }
  const matches = [];
  for (const entry of searchIndex) {
    if (category !== "Todo" && category !== entry.kind) continue;
    const content = entry.key + " " + entry.body + " " + normalize(entry.kind);
    if (gpio && !new RegExp("\\bgpio " + gpio + "\\b").test(content)) continue;
    if (!words.every(w => content.includes(w))) continue;
    const rank = !query ? 0 :
      (entry.key === query ? 100 : entry.key.startsWith(query) ? 55 :
        entry.key.includes(query) ? 35 : 0) +
      (entry.body.includes(query) ? 8 : 0) +
      (entry.kind === "Guía" ? 0 : 4) +
      (entry.kind === "GPIO" && gpio ? 25 : 0);
    matches.push({entry,rank});
  }
  matches.sort((a,b) => b.rank - a.rank);
  searchStatus.textContent = matches.length === 0 ? "Sin coincidencias. Prueba otra palabra o categoría." :
    matches.length + (matches.length === 1 ? " resultado" : " resultados") + " · ↑ ↓ para elegir · Intro para abrir";
  const fragment = document.createDocumentFragment();
  for (const {entry} of matches) {
    const block = entry.blocks.find(b => query && b.normalized.includes(query)) ||
      entry.blocks.find(b => words.some(w => b.normalized.includes(w))) || entry.blocks[0];
    const start = Math.max(0, (block?.normalized.indexOf(query) || 0) - 35);
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = "#" + entry.id;
    const badge = document.createElement("small");
    badge.textContent = entry.kind === "Sonidos" ? "▶ Sonido" : entry.kind;
    link.append(badge, entry.title);
    if (entry.tool) {
      link.dataset.open = entry.tool;
      link.setAttribute("aria-haspopup","dialog");
    }
    if (entry.action) link.activateResult = entry.action;
    if (block?.text) {
      const snippet = document.createElement("span");
      snippet.textContent = (start ? "…" : "") + block.text.slice(start,start+125) +
        (block.text.length > start+125 ? "…" : "");
      link.append(snippet);
    }
    item.append(link);
    fragment.append(item);
  }
  results.append(fragment);
  results.scrollTop = 0;
}

results.addEventListener("keydown", event => {
  if (!["ArrowUp","ArrowDown"].includes(event.key)) return;
  const item = event.target.closest("li");
  if (!item) return;
  event.preventDefault();
  const next = event.key === "ArrowDown" ? item.nextElementSibling : item.previousElementSibling;
  (next?.querySelector("a") || searchInput).focus();
});

function openSearch() {
  if (dialog.open) return;
  category = "Todo";
  dialog.showModal();
  searchInput.select();
  showResults();
}

if (typeof dialog.showModal === "function") {
  openButton.hidden = false;
  openButton.addEventListener("click", openSearch);
  document
    .querySelector(".search-close")
    .addEventListener("click", () => dialog.close());
  searchInput.addEventListener("input", showResults);
  searchInput.addEventListener("keydown", (event) => {
    const firstResult = results.querySelector("a");
    if (event.key === "Enter" && firstResult && !event.isComposing) {
      event.preventDefault();
      firstResult.click();
    } else if (event.key === "ArrowDown" && firstResult) {
      event.preventDefault();
      firstResult.focus();
    }
  });
  results.addEventListener("click", (event) => {
    const link = event.target.closest("a");
    if (!link) return;

    event.preventDefault();
    dialog.close();
    mobileIndex.open = false;
    // Al cancelar la búsqueda se conserva la vista anterior. Al elegir un
    // resultado, despejar solo las vistas que ocultarían el destino.
    document.querySelector("#foto[open]")?.close();
    document.querySelector('.cad.expanded [data-action="expand"]')?.click();
    if (link.dataset.open === "versiones")
      document.getElementById("function-match").hidden = true;
    // El controlador de data-open en taller.js recibe este mismo clic.
    if (link.dataset.open) {
      link.activateResult?.();
      return;
    }
    document.querySelector("#workshop[open]")?.close();
    const id = decodeURIComponent(link.hash.slice(1));
    const heading = document.getElementById(id);
    revealRevision(link.hash);
    const target = heading.querySelector(":scope > summary") ?? heading;
    if (target === heading) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    window.location.hash = id;
    heading.scrollIntoView();
    link.activateResult?.();
    selectHeading(heading.closest("#historial-proyecto")?.id ?? id);
  });
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openSearch();
    }
  });
}

function setupFocusMode() {
  const toggle = document.getElementById("focus-mode");
  toggle.hidden = false;
  function change(on, keepPosition = true) {
    const top = document.querySelector(".topbar").getBoundingClientRect().bottom;
    const anchor = keepPosition && [...article.querySelectorAll(
      "h2,h3,h4,p,tr,li,summary,.cad,.wiring,pre"
    )].find(el => el.getBoundingClientRect().bottom > top);
    const before = anchor && anchor.getBoundingClientRect().top;
    document.body.classList.toggle("reading-mode", on);
    mobileIndex.open = false;
    toggle.setAttribute("aria-pressed", String(on));
    toggle.title = on ? "Salir del modo concentración (Esc)" : "Modo concentración (Alt + L)";
    toggle.setAttribute("aria-label", on ? "Salir del modo concentración" : "Modo concentración");
    if (anchor && before < window.innerHeight) {
      window.scrollBy({top: anchor.getBoundingClientRect().top - before, behavior:"instant"});
    }
    try { localStorage.setItem("cozmito.concentracion", on ? "1" : "0"); } catch {}
    scheduleIndexUpdate();
  }
  toggle.onclick = () => change(!document.body.classList.contains("reading-mode"));
  document.addEventListener("keydown", e => {
    if (e.repeat || e.defaultPrevented || document.querySelector("dialog[open],.cad.expanded")) return;
    if (e.altKey && !e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      toggle.click();
    } else if (e.key === "Escape" && document.body.classList.contains("reading-mode")) {
      change(false);
    }
  }, true);
  try {
    if (localStorage.getItem("cozmito.concentracion") === "1" && location.hash !== "#taller")
      change(true, false);
  } catch {}
  window.addEventListener("hashchange", () => {
    if (location.hash === "#taller" && document.body.classList.contains("reading-mode")) {
      change(false, false);
      document.getElementById("taller").scrollIntoView();
    }
  });
}
setupFocusMode();

function connectionRows(topic) {
  const table = document.querySelector(
    `#${CSS.escape(topic)} ~ .table-wrap table`,
  );
  return [...table.tBodies[0].rows].map((row) =>
    [...row.cells].map((cell) => cell.textContent.trim()),
  );
}

function setupPinMap() {
  const map = document.querySelector(".pin-map");
  const buttons = [...map.querySelectorAll("button[data-topic]")];
  const title = map.querySelector("#componente-seleccionado");
  const values = map.querySelector(".pin-map-values");
  const link = map.querySelector(".pin-map-link");
  const motors = connectionRows("distribución-de-los-motores");
  const power = connectionRows("alimentación-de-los-dos-tb6612fng").filter(
    ([pin]) => ["VM", "VCC", "GND"].includes(pin),
  );

  const board = document.createElement("div");
  board.className = "pinout tool";
  board.innerHTML = `
    <div class="board-copy">
      <strong>DevKitC-1 · Vista frontal</strong>
      <p>Elige un componente o toca un GPIO para consultar su conexión.</p>
      <select aria-label="Componente del pinout"></select>
      <div class="gpio-grid" aria-live="polite"></div>
      <small>Vista frontal de referencia de la
        <a href="https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.0.html">DevKitC-1 v1.0 de Espressif</a>.
        Comprueba las etiquetas de tu HW-678 antes del montaje. La posición de los pines puede variar.
      </small>
    </div>
    <div class="esp-board" role="group" aria-label="ESP32-S3, antena arriba y USB abajo">
      <div class="rail j1"></div>
      <div class="pcb" aria-hidden="true">
        <div class="aerial"></div><div class="shield">ESP32<br>S3</div>
        <div class="traces"></div><div class="ports"></div>
      </div>
      <div class="rail j3"></div>
    </div>`;
  map.append(board);
  const grid = board.querySelector(".gpio-grid");
  const picker = board.querySelector("select");
  buttons.forEach((button, i) =>
    picker.add(new Option(button.getAttribute("aria-label"), i)),
  );
  const wirePicker = map.querySelector("#wire-part");
  for (const option of picker.options) wirePicker.add(option.cloneNode(true));
  for (const el of [picker, wirePicker])
    el.onchange = () => showComponent(buttons[el.selectedIndex]);
  const gpioButtons = new Map();
  function pinsFor(button) {
    const { topic, motor } = button.dataset;
    const rows = connectionRows(topic);
    return rows
      .filter(
        ([name, signal]) =>
          !motor || name.includes(" " + motor + " ") || signal === "STBY",
      )
      .map((row) => row[motor ? 2 : 1].match(/GPIO\s+(\d+)/)?.[1])
      .filter(Boolean);
  }
  const allPins = buttons.flatMap((button) =>
    pinsFor(button).map((pin) => [pin, button]),
  );
  // J1 y J3 en orden desde la antena hasta los conectores USB.
  const headers = {
    j1: "3V3 3V3 RST 4 5 6 7 15 16 17 18 8 3 46 9 10 11 12 13 14 5V G",
    j3: "G TX RX 1 2 42 41 40 39 38 37 36 35 0 45 48 47 21 20 19 G G",
  };
  for (const [rail, names] of Object.entries(headers)) {
    const column = board.querySelector("." + rail);
    for (const pin of names.split(" ")) {
      const component = allPins.find(([n]) => n === pin)?.[1];
      if (!component) {
        const idle = document.createElement("span");
        idle.textContent = pin;
        column.append(idle);
        continue;
      }
      const key = document.createElement("button");
      key.textContent = pin;
      key.title =
        "GPIO " +
        pin +
        " · " +
        (pin === "1"
          ? "STBY compartido"
          : component.getAttribute("aria-label"));
      key.setAttribute("aria-label", key.title);
      key.onclick = () =>
        showComponent(
          pin === "1" && buttons[picker.selectedIndex]?.dataset.motor
            ? buttons[picker.selectedIndex]
            : component, pin,
        );
      column.append(key);
      gpioButtons.set(pin, key);
    }
  }
  const lines = map.querySelector("#wire-lines");
  const info = map.querySelector("#wire-info");
  const routes = [];
  const colors = ["#38cfbf", "#88aafc", "#efa94e", "#ca91ef"];
  function showComponent(button, selectedPin) {
    const active = pinsFor(button);
    picker.selectedIndex = buttons.indexOf(button);
    wirePicker.selectedIndex = picker.selectedIndex;
    for (const [pin, key] of gpioButtons)
      key.setAttribute("aria-pressed", String(active.includes(pin)));
    const { topic, motor } = button.dataset;
    const rows = connectionRows(topic);
    let pins = rows;
    if (motor) {
      const [, , driver, channel, terminals] = motors.find(
        ([id]) => id === motor,
      );
      const signals = rows
        .filter(([label]) => label.includes(` ${motor} `))
        .map(([, pin, gpio]) => [pin, gpio]);
      const [, , standby] = rows.find(([, pin]) => pin === "STBY");
      pins = [
        ["Driver", `${driver} · Canal ${channel}`],
        ["Bornes del motor", terminals],
        ...signals,
        ["STBY compartido", standby],
        ...power,
      ];
    }

    for (const item of buttons) {
      item.setAttribute("aria-pressed", String(item === button));
    }
    title.textContent =
      button.getAttribute("aria-label") ?? button.textContent.trim();
    grid.replaceChildren();
    lines.replaceChildren();
    map.querySelector("#wire-table").href = "#" + topic;
    const destination = motor ? pins[0][1].split(" · ")[0] : title.textContent;
    map.querySelector("#wire-label").textContent = destination;
    let chosen;
    for (const [signal, connection] of pins) {
      const pin = connection.match(/GPIO\s+(\d+)/)?.[1];
      if (!pin) continue;
      const item = document.createElement("div");
      const number = document.createElement("b");
      number.textContent = "GPIO " + pin;
      item.append(number, signal);
      grid.append(item);
      const wire = document.createElement("button");
      wire.type = "button";
      wire.className = "wire";
      wire.style.setProperty("--wire", colors[lines.childElementCount % colors.length]);
      wire.innerHTML = '<b></b><svg aria-hidden="true" viewBox="0 0 160 28" preserveAspectRatio="none"><path d="M0 19H55C77 19 77 9 99 9H160"/></svg><b></b>';
      wire.firstElementChild.textContent = number.textContent;
      wire.lastElementChild.textContent = signal;
      wire.setAttribute("aria-label", number.textContent + " · " + signal);
      wire.onclick = () => {
        for (const key of lines.children)
          key.setAttribute("aria-pressed", String(key === wire));
        for (const [id, key] of gpioButtons)
          key.classList.toggle("wire-selected", id === pin);
        const detail = motor
          ? rows.find((row) => row[2] === connection)?.[3]
          : rows.find((row) => row[0] === signal)?.[2];
        info.textContent = number.textContent + " ↔ " + signal + " · " +
          (pin === "1" ? "STBY común a ambos drivers" :
            [motor ? pins[0][1] : destination, detail].filter(Boolean).join(" · "));
      };
      lines.append(wire);
      if (pin === selectedPin) chosen = wire;
    }
    values.replaceChildren(
      ...pins.map(([pin, connection]) => {
        const row = document.createElement("div");
        const term = document.createElement("dt");
        const definition = document.createElement("dd");
        term.textContent = pin;
        definition.textContent = connection;
        row.append(term, definition);
        return row;
      }),
    );
    link.href = `#${topic}`;
    (chosen || lines.firstElementChild)?.click();
  }

  map.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-topic]");
    if (button) showComponent(button);
  });
  for (const button of buttons) {
    const { motor, topic } = button.dataset;
    for (const row of connectionRows(topic)) {
      const pin = row[motor ? 2 : 1].match(/GPIO\s+(\d+)/)?.[1];
      if (!pin || !pinsFor(button).includes(pin)) continue;
      routes.push({
        pin, signal: row[motor ? 1 : 0], name: button.getAttribute("aria-label"),
        detail: row[motor ? 3 : 2] || "",
        select: () => showComponent(button, pin),
      });
    }
  }
  showComponent(buttons[0]);
  map.hidden = false;
  return routes;
}

function setupAssemblyChecklist() {
  const list = document.querySelector(".assembly-list");
  const panel = document.querySelector(".assembly-progress");
  const counter = panel.querySelector('[role="status"]');
  const progress = panel.querySelector("progress");

  const checkboxes = [...list.querySelectorAll("[data-step]")].map((step) => {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    const text = document.createElement("span");
    checkbox.type = "checkbox";
    checkbox.value = step.dataset.step;
    text.append(...step.childNodes);
    label.append(checkbox, text);
    step.append(label);
    return checkbox;
  });

  function updateProgress() {
    const complete = checkboxes.filter((checkbox) => checkbox.checked);
    progress.value = complete.length;
    counter.textContent = `${complete.length} de ${checkboxes.length} pasos completados`;
  }

  progress.max = checkboxes.length;
  panel.hidden = false;
  return { list, checkboxes, updateProgress };
}
