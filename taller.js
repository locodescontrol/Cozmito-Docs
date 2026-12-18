(() => {
  "use strict";
  const app = window.cozmito;
  const { stock, tasks, assembly, save } = app;
  const $ = (id) => document.getElementById(id);
  const all = (selector) => [...document.querySelectorAll(selector)];
  const clean = (el) => el.textContent.replace(/\s+/g, " ").trim();
  function element(tag, text, cls) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  function button(text, action) {
    const b = element("button", text);
    b.type = "button";
    b.onclick = action;
    return b;
  }
  function row(root, title, text, action) {
    const item = element("div");
    const col = element("div");
    col.append(element("strong", title));
    if (text) col.append(element("small", text));
    item.append(col);
    if (action) item.append(action);
    root.append(item);
    return col;
  }
  const modal = $("workshop");
  const tabs = all("#tool-body > section");
  const pages = new Map();
  const quickPicker = document.createElement("select");
  quickPicker.id = "tool-picker";
  quickPicker.setAttribute("aria-label", "Herramienta del taller");
  quickPicker.onchange = () => open(quickPicker.value);
  $("tools-nav").before(quickPicker);
  const icons = {
    montaje: "M3 6h3m4 0h11M3 12h3m4 0h11M3 18h3m4 0h11",
    fichas: "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10",
    pruebas: "M4 3h16v18H4zM8 11l3 3 5-5",
    diagnostico: "M2 12h5l3-8 4 16 3-8h5",
    bitacora: "M5 3h14v18H5zM3 8h4M3 16h4m4-8h5m-5 5h5",
    simulador: "M4 6h16v13H4zM12 6V3M9 11v3m6-3v3M1 10v5m22-5v5",
    gpio: "M5 5h14v14H5zM8 2v3m8-3v3M8 19v3m8-3v3M2 8h3m-3 8h3M19 8h3m-3 8h3M9 9h6v6H9z",
    versiones: "M4 7h16l-4-4m4 14H4l4 4",
    pdf: "M5 3h10l4 4v14H5zM12 8v8m-3-3 3 3 3-3",
    sync: "M20 11a8 8 0 0 0-14-4L4 9m0-5v5h5m-5 4a8 8 0 0 0 14 4l2-2m0 5v-5h-5",
  };
  let active;
  for (const tab of tabs) {
    const name = tab.dataset.page;
    const b = button(tab.dataset.title, () => open(name));
    b.insertAdjacentHTML(
      "afterbegin",
      '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
        icons[name] +
        '"/></svg>',
    );
    const group = {
      montaje: "Proyecto",
      simulador: "Laboratorio",
      pdf: "Datos",
    }[name];
    if (group) $("tools-nav").append(element("small", group));
    quickPicker.add(new Option(tab.dataset.title, name));
    $("tools-nav").append(b);
    pages.set(name, { tab, b });
  }
  function open(name) {
    if (name !== "versiones") $("function-match").hidden = true;
    const { tab, b } = pages.get(name);
    for (const item of pages.values()) {
      item.tab.hidden = item.tab !== tab;
      item.b.setAttribute("aria-pressed", String(item.b === b));
    }
    active = name;
    quickPicker.value = name;
    $("tool-title").textContent = tab.dataset.title;
    if (!modal.open) modal.showModal();
    renderPage();
    $("tool-body").scrollTop = 0;
    $("tool-title").focus({ preventScroll: true });
    if (b.offsetParent)
      b.scrollIntoView({ block: "nearest", inline: "nearest" });
    document.dispatchEvent(new CustomEvent("cozmito-tool", { detail: name }));
  }
  document.addEventListener("click", (e) => {
    const entry = e.target.closest("[data-open]");
    if (entry) open(entry.dataset.open);
    if (e.target.closest("#workshop a[href^='#']")) modal.close();
  });
  $("dismiss").onclick = () => modal.close();
  modal.onclose = () => {
    if (modal.open) return;
    $("function-match").hidden = true;
    active = null;
    document.dispatchEvent(new CustomEvent("cozmito-tool"));
  };
  function go(id) {
    if (modal.open) modal.close();
    location.hash = id;
    $(id).scrollIntoView();
  }
  function cad(id, title) {
    modal.close();
    window.showCAD(id, title);
  }

  // La ficha reutiliza el modelo, la cantidad y los GPIO de las tablas técnicas.
  const motor = "conexiones-de-control-esp32-s3-a-los-drivers";
  const tft = "42-pantalla-tft-st7789v2";
  const amp = "conexiones-entre-la-hw-678-y-el-max98357a";
  const touch = "44-sensor-táctil-ttp223";
  const topics = [motor, tft, amp, touch];
  const connections = topics.map((topic, i) =>
    connectionRows(topic).map((r) =>
      i === 0
        ? [r[0].split(" ").slice(0, 4).join(" ") + " · " + r[1], r[2]]
        : [r[0], r[1]],
    ),
  );
  const signals = connections.flatMap((rows, i) =>
    rows.flatMap(([label, value]) => {
      const pin = value.match(/GPIO\s+(\d+)/)?.[1];
      return pin
        ? [
            {
              name: ["Drivers", "TFT", "Audio", "Táctil"][i] + " · " + label,
              pin,
            },
          ]
        : [];
    }),
  );
  const parts = [
    [9, "pinout", "interior", signals.map((x) => [x.name, "GPIO " + x.pin])],
    [2, tft, "frente", connections[1]],
    [
      4,
      "distribución-de-los-motores",
      "lateral",
      connectionRows("distribución-de-los-motores").map(
        ([m, side, driver, channel, ports]) => [
          m + " · " + side,
          driver + " · " + channel + " · " + ports,
        ],
      ),
    ],
    [
      5,
      "22-motores-y-drivers",
      "lateral",
      [["Acoplamiento", "Ejes de los cuatro motores N20"]],
    ],
    [3, motor, "interior", connections[0]],
    [0, amp, "interior", connections[2]],
    [
      1,
      "43-audio-max98357a",
      "trasera",
      [["Salida de audio", "MAX98357A · SPK+ y SPK−"]],
    ],
    [
      7,
      "31-batería-principal",
      "interior",
      [["Pack 2S", "Consultar protección y distribución de alimentación"]],
    ],
    [
      null,
      "33-consideraciones-de-seguridad",
      "interior",
      [["Protección", "BMS del pack 2S · pendiente de confirmar"]],
    ],
    [
      6,
      "32-distribución-prevista",
      "interior",
      [["Alimentación", "Rama regulada de 5 V"]],
    ],
    [null, touch, "frente", connections[3]],
  ];
  const models = connectionRows("21-componentes-principales");
  const items = stock.items;
  const count = (i) => Number(items[i].count.value);
  const qty = (i) => count(i) + " de " + items[i].amount + " disponibles";
  function openPart(i) {
    $("component").selectedIndex = i;
    open("fichas");
  }
  function testPart(i) {
    $("test-part").selectedIndex = i;
    open("pruebas");
  }
  items.forEach(({ name, count }, i) => {
    for (const id of ["component", "test-part"]) $(id).add(new Option(name, i));
    const cell = count.closest("tr").cells[0];
    cell.replaceChildren(button(name, () => openPart(i)));
    const original = $(
      "21-componentes-principales",
    ).nextElementSibling.querySelector("tbody").rows[i].cells[0];
    original.replaceChildren(button(name, () => openPart(i)));
    original.classList.add("part-link");
  });
  function partView() {
    const i = $("component").selectedIndex;
    const [piece, link, image, rows] = parts[i];
    $("part-title").textContent = items[i].name;
    $("part-desc").textContent = models[i][1];
    $("part-count").textContent =
      qty(i) + (piece == null ? " · Sin pieza independiente en el modelo" : "");
    $("part-image").src =
      "recursos/" + (piece == null ? image : "pieza-" + piece) + ".png";
    $("part-image").alt =
      piece == null
        ? "Vista de referencia de Cozmito"
        : items[i].name + " en el modelo 3D";
    $("part-cad").hidden = piece == null;
    $("part-cad").onclick = () => cad(piece, items[i].name);
    $("part-guide").href = "#" + link;
    $("part-check").onclick = () => testPart(i);
    $("part-signals").replaceChildren();
    rows.forEach(([a, b]) => row($("part-signals"), a, b));
  }
  $("component").onchange = partView;
  const steps = [
    ["Verificar la placa", [0], "pinout", 9, "interior"],
    [
      "Validar la protección del pack",
      [7, 8],
      "33-consideraciones-de-seguridad",
      7,
      "interior",
    ],
    [
      "Comprobar la regulación",
      [9],
      "36-comprobación-inicial-de-alimentación",
      6,
      "interior",
    ],
    [
      "Verificar la corriente",
      [2, 4],
      "415-compatibilidad-eléctrica-y-límites-de-corriente",
      4,
      "lateral",
    ],
    [
      "Revisar la tracción",
      [2, 3, 4],
      "sentido-de-giro-y-puesta-en-marcha",
      3,
      "lateral",
    ],
    ["Comprobar la pantalla", [1], tft, 2, "frente"],
    ["Probar el audio", [5, 6], amp, 0, "trasera"],
    ["Verificar el tacto", [10], touch, null, "frente"],
    ["Integrar el firmware", [0], "firmware", 9, "conjunto"],
    [
      "Revisar la conexión inalámbrica",
      [0],
      "53-control-inalámbrico",
      9,
      "trasera",
    ],
    [
      "Validar el conjunto",
      items.map((_, i) => i),
      "verificaciones-mecánicas-pendientes",
      "all",
      "conjunto",
    ],
  ];
  const nextIndex = () => assembly.checkboxes.findIndex((el) => !el.checked);
  let step = Math.max(0, nextIndex());
  const complete = () => assembly.checkboxes.filter((el) => el.checked).length;
  function stepView() {
    const [name, list, topic, piece, image] = steps[step];
    $("step-id").textContent =
      "Paso " +
      (step + 1) +
      " de " +
      steps.length +
      " · " +
      complete() +
      " completados";
    $("step-progress").max = steps.length;
    $("step-progress").value = complete();
    $("step-title").textContent = name;
    const thumbnail =
      Number.isInteger(piece) && step < 8 ? "pieza-" + piece : image;
    $("step-image").src = "recursos/" + thumbnail + ".png";
    $("step-image").alt = "Referencia 3D · " + name;
    const check = assembly.checkboxes[step];
    $("step-text").textContent = clean(check.parentElement);
    $("step-done").checked = check.checked;
    $("step-guide").href = "#" + topic;
    $("step-cad").hidden = piece === null;
    $("step-cad").onclick = () => cad(piece, name);
    $("materials").replaceChildren();
    list.forEach((i) =>
      row(
        $("materials"),
        items[i].name,
        qty(i),
        button("Ver ficha", () => openPart(i)),
      ),
    );
    $("step-back").disabled = step === 0;
    $("step-next").textContent =
      step === steps.length - 1 ? "Ver resumen" : "Siguiente →";
  }
  $("step-done").onchange = () => assembly.checkboxes[step].click();
  $("step-next").onclick = () => {
    if (step === steps.length - 1) return go("taller");
    step++;
    stepView();
    $("tool-body").scrollTop = 0;
  };
  $("step-back").onclick = () => {
    if (step > 0) step--;
    stepView();
    $("tool-body").scrollTop = 0;
  };
  const latest = (i) => app.book.tests.find((t) => t.part === i);
  function dashboard() {
    const n = tasks.all.filter((t) => t.check.checked).length;
    const pct = Math.round(
      ((n + complete()) * 100) / (steps.length + tasks.all.length),
    );
    const missing = items.reduce(
      (sum, item, i) => sum + Math.max(0, item.amount - count(i)),
      0,
    );
    const failed = items
      .map((_, i) => i)
      .filter((i) => latest(i)?.state === "Con fallo");
    $("ratio").textContent = pct + "%";
    $("ratio").style.setProperty("--arc", pct + "%");
    $("assembled").textContent = complete() + " / " + steps.length;
    $("need").textContent = missing;
    $("todo").textContent = tasks.all.length - n;
    $("issues").textContent = failed.length;
    $("activity").textContent = app.savedAt
      ? (app.book.activity || "Último guardado") +
        " · " +
        new Date(app.savedAt).toLocaleString("es-CL", {
          dateStyle: "short",
          timeStyle: "short",
        })
      : "Aún no hay actividad registrada";
    const i = nextIndex();
    let title, cta, fn;
    if (failed.length) {
      title = items[failed[0]].name + " · Revisar el último fallo";
      cta = "Ver pruebas";
      fn = () => testPart(failed[0]);
    } else if (i >= 0) {
      const absent = steps[i][1].find((j) => count(j) < items[j].amount);
      const prefix = "Paso " + (i + 1) + " · ";
      if (absent !== undefined) {
        title = prefix + items[absent].name + " · " + qty(absent);
        cta = "Actualizar cantidades";
        fn = () => {
          go("inventario");
          items[absent].count.focus();
        };
      } else {
        title = prefix + steps[i][0];
        cta = "Continuar montaje";
        fn = () => {
          step = i;
          open("montaje");
        };
      }
    } else if (n < tasks.all.length) {
      title = tasks.all.find((t) => !t.check.checked).label;
      cta = "Revisar tareas";
      fn = () => go("tareas-pendientes");
    } else {
      title = "Montaje y tareas completados";
      cta = "Verificar resultados";
      fn = () => open("pruebas");
    }
    $("next-title").textContent = title;
    $("next-link").textContent = cta + " →";
    $("next-link").onclick = fn;
  }

  const reaction = $("coz-reaction");
  const mood = app.face(reaction.querySelector(".visor"));
  let timeout;
  function celebrate(id, message) {
    document.dispatchEvent(new CustomEvent("cozmito-mood", { detail: id }));
    (modal.open ? modal : document.body).append(reaction);
    reaction.hidden = false;
    reaction.querySelector("strong").textContent = message;
    mood(id);
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      reaction.hidden = true;
    }, 2800);
  }
  document.addEventListener("change", (e) => {
    if (
      e.target.matches(
        ".task input:not(:checked), .assembly-list input:not(:checked)",
      )
    )
      reaction.hidden = true;
    if (e.target.matches(".task input:checked"))
      celebrate(1, "¡Una tarea más!");
    if (e.target.matches(".assembly-list input:checked")) {
      const done = complete() === steps.length;
      celebrate(
        done ? 23 : 7,
        done ? "¡Montaje terminado!" : "¡Paso completado!",
      );
    }
    if (
      e.target.matches(".stock input[type=number]") &&
      Number(e.target.value) > 0
    )
      celebrate(8, "¡Componentes registrados!");
  });
  const errors = [
    [
      "La pantalla se queda en negro",
      "Pantalla o inicialización",
      "Compara el controlador, la resolución y las señales SPI con la ficha. Revisa las notas de BLK y reset pendientes de validación.",
      tft,
      1,
    ],
    [
      "No se oye el audio",
      "Reproducción o módulo I2S",
      "Distingue la muestra web del sonido del robot. Consulta los mensajes del firmware, el volumen y las señales DIN, BCLK y LRC del módulo.",
      amp,
      5,
    ],
    [
      "Un motor no responde",
      "Asignación de canal o señal",
      "Identifica el motor M1–M4 y contrasta su canal, PWM y STBY con la tabla. Si la corriente admisible no está confirmada, deja la prueba pendiente.",
      "41-motores-y-tb6612fng",
      2,
    ],
    [
      "El sensor no reconoce gestos",
      "Versión o tiempo del gesto",
      "Compara la duración del gesto con los tiempos de la versión instalada. Consulta la nota sobre GPIO 41.",
      "512-control-táctil-con-ttp223",
      10,
    ],
    [
      "No aparece la interfaz Wi-Fi",
      "Conexión o dirección del robot",
      "Comprueba la versión del programa y busca la dirección IP en la pantalla del robot. Revisa la sección de acceso a la interfaz.",
      "532-inicio-y-acceso-a-la-interfaz",
      0,
    ],
  ];
  errors.forEach(([name], i) => $("symptom").add(new Option(name, i)));
  $("symptom").onchange = () => {
    const [, why, desc, topic, i] = errors[$("symptom").selectedIndex];
    $("cause").textContent = why;
    $("diagnosis").textContent = desc;
    $("diagnosis-link").href = "#" + topic;
    $("diagnosis-test").onclick = () => testPart(i);
  };
  $("symptom").onchange();
  const stamp = (s) =>
    new Date(s).toLocaleString("es-CL", {
      dateStyle: "short",
      timeStyle: "short",
    });
  for (const opt of $("firmware-version").options)
    $("test-version").add(new Option(opt.text, opt.text));
  $("test-form").onsubmit = (e) => {
    e.preventDefault();
    const part = $("test-part").selectedIndex;
    app.book.tests.unshift({
      part,
      version: $("test-version").value,
      state: $("test-state").value,
      date: new Date().toISOString(),
      text: $("test-text").value.trim(),
    });
    $("test-text").value = "";
    save("Prueba de " + items[part].name.toLowerCase());
  };
  function removeRecord(key, record) {
    return button("Quitar", () => {
      if (!confirm("¿Quitar este registro del historial?")) return;
      app.book[key] = app.book[key].filter((v) => v !== record);
      save("Registro eliminado");
    });
  }
  function testsView() {
    const root = $("test-summary"),
      history = $("test-history");
    root.replaceChildren();
    history.replaceChildren();
    items.forEach(({ name }, i) => {
      const result = latest(i);
      const b = button(result?.state || "Pendiente", () => {
        $("test-part").selectedIndex = i;
        $("test-part").focus();
      });
      b.dataset.outcome = result?.state || "Pendiente";
      row(root, name, result ? stamp(result.date) : "Sin pruebas", b);
    });
    if (!app.book.tests.length)
      history.textContent = "Aquí aparecerán tus resultados.";
    for (const r of app.book.tests)
      row(
        history,
        items[r.part].name + " · " + r.state,
        [stamp(r.date), r.version, r.text].filter(Boolean).join(" · "),
        removeRecord("tests", r),
      );
  }

  // Las entradas solo guardan referencias al álbum local, nunca sus imágenes.
  const today = new Date();
  $("log-day").value = new Date(+today - today.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  const photoId = (img) => img.dataset.photoId;
  function logView() {
    const picker = $("log-photo"),
      prev = picker.value,
      history = $("log-history");
    picker.replaceChildren(new Option("Sin fotografía", ""));
    const photos = all("#montaje-fotos img[data-photo-id]");
    photos.forEach((img) => picker.add(new Option(img.alt, photoId(img))));
    if (photos.some((img) => photoId(img) === prev)) picker.value = prev;
    history.replaceChildren();
    if (!app.book.log.length) history.textContent = "Todavía no hay entradas.";
    for (const entry of [...app.book.log].sort((a, b) =>
      b.date.localeCompare(a.date),
    )) {
      const block = row(
        history,
        entry.date.split("-").reverse().join("/") + " · " + entry.kind,
        entry.text,
        removeRecord("log", entry),
      );
      if (entry.photo) {
        const photo = photos.find((img) => photoId(img) === entry.photo);
        if (photo) block.append(photo.cloneNode());
        else
          block.append(
            element("small", "Foto disponible en el álbum de origen."),
          );
      }
    }
  }
  new MutationObserver(() => {
    if (active === "bitacora") logView();
  }).observe($("montaje-fotos"), { childList: true });
  $("log-form").onsubmit = (e) => {
    e.preventDefault();
    const text = $("log-text").value.trim();
    if (!text) return $("log-text").focus();
    app.book.log.unshift({
      date: $("log-day").value,
      kind: $("log-kind").value,
      text,
      photo: $("log-photo").value,
    });
    $("log-text").value = "";
    $("log-photo").selectedIndex = 0;
    save("Nueva entrada en la bitácora");
  };

  const titles = new Map();
  for (const h of all(
    ".chapter > :is(h2,h3,h4)[id], #mapa-interactivo, #pinout, .revision[id]",
  )) {
    const name = h.matches("details")
      ? clean(h.querySelector("summary"))
      : clean(h).replace(/^\d{2}\s*(?=[A-ZÁ-Ú])/, "");
    titles.set(h.id, name);
  }
  function updateResume() {
    try {
      const key = localStorage.getItem("cozmito.lectura");
      if (!key || !$(key)) return;
      $("resume").textContent =
        "Continuar · " + (titles.get(key) || "Historial del proyecto");
      $("resume").href = "#" + key;
      $("resume").hidden = false;
    } catch {}
  }
  updateResume();
  window.addEventListener(
    "scroll",
    () => {
      if (window.scrollY < 450) updateResume();
    },
    { passive: true },
  );
  const chapters = all(".documentation > .chapter");
  const pdf = chapters.map((chapter) => {
    const line = element("label", null, "check-line");
    const check = element("input");
    check.type = "checkbox";
    check.checked = true;
    const h = chapter.querySelector("h2");
    line.append(check, titles.get(h.id));
    $("pdf-chapters").append(line);
    check.onchange = () => {
      const n = pdf.filter((c) => c.checked).length;
      $("all-chapters").checked = n === pdf.length;
      $("all-chapters").indeterminate = n > 0 && n < pdf.length;
      $("print-doc").disabled = !n;
    };
    return check;
  });
  $("all-chapters").onchange = (e) => {
    pdf.forEach((c) => (c.checked = e.target.checked));
    $("print-doc").disabled = !e.target.checked;
  };
  $("print-doc").onclick = () => {
    chapters.forEach((chapter, i) =>
      chapter.classList.toggle("skip-print", !pdf[i].checked),
    );
    modal.close();
    window.print();
  };
  window.addEventListener("afterprint", () =>
    chapters.forEach((c) => c.classList.remove("skip-print")),
  );
  function renderPage() {
    if (active === "montaje") stepView();
    if (active === "fichas") partView();
    if (active === "pruebas") testsView();
    if (active === "bitacora") logView();
  }
  function update() {
    dashboard();
    renderPage();
  }
  Object.assign(app, { signals, row, button });
  document.addEventListener("cozmito-data", update);
  update();
})();
