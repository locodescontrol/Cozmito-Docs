(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const app = window.cozmito;
  const { signals, row, save } = app;
  const pins =
    "0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 35 36 37 38 39 40 41 42 43 44 45 46 47 48".split(
      " ",
    );
  const reserved = new Map();
  connectionRows("45-gpio-reservados-y-precauciones").forEach(
    ([list, text]) => {
      list.split(/,\s*/).forEach((pin) => reserved.set(pin, text));
    },
  );
  const inputs = signals.map(({ name, pin }, i) => {
    const select = document.createElement("select");
    select.setAttribute("aria-label", name);
    for (const num of pins) select.add(new Option("GPIO " + num, num));
    select.onchange = () => {
      if (select.value === pin) delete app.book.pins[i];
      else app.book.pins[i] = select.value;
      save("Distribución de prueba actualizada");
    };
    row($("signal-list"), name, "Referencia · GPIO " + pin, select);
    return select;
  });
  function audit() {
    const alerts = new Set(),
      notices = new Set(),
      used = new Map();
    inputs.forEach((el, i) => {
      const num = app.book.pins[i] || signals[i].pin;
      el.value = num;
      if (!used.has(num)) used.set(num, []);
      used.get(num).push(signals[i].name);
    });
    inputs.forEach((el, i) => {
      const num = el.value;
      const conflict = used.get(num)?.length > 1;
      if (!num) alerts.add("Asignación no válida en " + signals[i].name);
      if (conflict)
        alerts.add("GPIO " + num + " repetido en " + used.get(num).join(" y "));
      if (reserved.has(num)) {
        const note =
          num === "41"
            ? "TTP223 en el diseño original. Comparte función con JTAG."
            : reserved.get(num);
        notices.add("GPIO " + num + " · " + note);
      }
      el.classList.toggle("invalid-pin", conflict || !num);
    });
    const box = $("pin-alert");
    box.classList.toggle("warning", alerts.size > 0);
    box.textContent = alerts.size
      ? [...alerts].join("\n")
      : "Sin asignaciones duplicadas.";
    if (notices.size) {
      const small = document.createElement("small");
      small.textContent = [...notices].join("\n");
      box.append(small);
    }
  }
  $("pins-default").onclick = () => {
    app.book.pins = {};
    save("GPIO de referencia restaurados");
  };
  document.addEventListener("cozmito-data", audit);
  audit();

  const moods = [
    "Reposo",
    "Feliz",
    "Curiosidad",
    "Sorpresa",
    "Tristeza",
    "Enfado",
    "Sueño",
    "Entusiasmo",
    "Risa",
    "Sí",
    "No",
    "Impaciencia",
    "Decepción",
    "Llanto",
    "Bostezo",
    "Despedida",
    "Pensando",
    "Explorando",
    "Atención",
    "Error",
    "Saludo",
    "Confusión",
    "Preocupación",
    "Orgullo",
  ];
  const sim = $("sim-model");
  const robot = document.querySelector(".hero .robot").cloneNode(true);
  sim.append(robot);
  const expression = app.face(robot.querySelector(".visor"));
  moods.forEach((name, i) => $("sim-face").add(new Option(name, i)));
  connectionRows("523-biblioteca-de-sonidos").forEach(([, name], i) => {
    const id = String(i + 1).padStart(2, "0");
    $("sim-sound").add(new Option(id + " · " + name, id));
  });
  $("sim-face").value = "20";
  $("sim-sound").value = "02";
  const submitMood = () => expression(Number($("sim-face").value));
  $("sim-face").onchange = submitMood;
  submitMood();
  let audio;
  function stopSim() {
    if (audio) audio.pause();
    audio = null;
    sim.removeAttribute("data-motion");
    $("sim-info").textContent =
      "Vista previa local. No se envían órdenes al robot.";
  }
  $("play-sim").onclick = () => {
    stopSim();
    $("stop").click();
    submitMood();
    void sim.offsetWidth;
    sim.dataset.motion = $("sim-action").value;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      $("sim-info").textContent =
        "Movimiento reducido por la configuración del dispositivo.";
    if ($("sim-sound").value) {
      const current = new Audio(
        "recursos/sonidos/" + $("sim-sound").value + ".wav",
      );
      audio = current;
      audio.volume = 0.45;
      audio.play().catch(() => {
        if (audio === current)
          $("sim-info").textContent = "No se pudo reproducir la muestra local.";
      });
    }
  };
  $("stop-sim").onclick = stopSim;
  document.addEventListener("cozmito-tool", (e) => {
    if (e.detail !== "simulador") stopSim();
  });

  function signatures(source) {
    // Aísla bloques de función de Arduino/C++ ignorando llaves en comentarios y cadenas.
    const raw = source.replace(/\r/g, "");
    const mask = raw.replace(
      /R"(\w*)\([\s\S]*?\)\1"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
      (m) => m.replace(/[^\n]/g, " "),
    );
    const functions = new Map();
    const pattern =
      /^[ \t]*(?:(?:[\w:]+(?:<[^;\n{}]+>)?[*&]?)\s+)+[*&]?([\w:]+)\s*\([^;{}]*?\)\s*(?:const\s*)?\{/gm;
    for (const m of mask.matchAll(pattern)) {
      if (/^(?:if|while|switch|for|catch)$/.test(m[1])) continue;
      let i = m.index + m[0].length,
        depth = 1;
      while (i < mask.length && depth) {
        if (mask[i] === "{") depth++;
        if (mask[i] === "}") depth--;
        i++;
      }
      if (!depth)
        functions.set(
          m[1],
          (functions.get(m[1]) || "") + raw.slice(m.index, i).trim(),
        );
    }
    return Object.fromEntries(functions);
  }
  const descriptions = [
    "Cinco gestos, parada de seguridad y pantalla sin etiqueta de emoción.",
    "Tres gestos, 24 expresiones y profundidad en los ojos.",
    "Movimiento natural de la mirada y transiciones de los párpados.",
    "Integración inicial de motores, pantalla, audio, tacto y Wi-Fi.",
    "Aviso de error I2S único y ajustes del control de volumen.",
    "Gestión de escrituras parciales I2S y límites de frecuencia y volumen.",
    "Corrección de compilación para el IDE de Arduino.",
    "Prueba de tracción de cuatro motores con control inalámbrico.",
  ];
  const versions = [...$("firmware-version").options];
  for (const el of [$("from-version"), $("to-version")])
    versions.forEach((v) => el.add(new Option(v.text, v.value)));
  $("from-version").selectedIndex = 1;
  function diff(container, a, b) {
    const keys = Object.keys;
    if (!keys(a).length || !keys(b).length) {
      row(
        container,
        "Sin funciones reconocidas",
        "Usa código Arduino o C++ con definiciones de funciones.",
      );
      return;
    }
    const added = keys(b).filter((x) => !Object.hasOwn(a, x));
    const removed = keys(a).filter((x) => !Object.hasOwn(b, x));
    const changed = keys(a).filter((x) => Object.hasOwn(b, x) && b[x] !== a[x]);
    for (const [type, list] of [
      ["Añadidas", added],
      ["Modificadas", changed],
      ["Eliminadas", removed],
    ])
      row(
        container,
        type + " · " + list.length,
        list.length ? list.sort().join(", ") : "Ninguna",
      );
    row(
      container,
      "Sin cambios · " + (keys(a).length - removed.length - changed.length),
      "Comparación de funciones reconocidas. Los comentarios internos y el formato también pueden contar como cambios.",
    );
  }
  function compare() {
    const from = $("from-version"),
      to = $("to-version"),
      box = $("versions");
    box.replaceChildren();
    for (const select of [from, to])
      row(
        box,
        select.selectedOptions[0].text,
        descriptions[select.selectedIndex],
      );
    const a = window.versionesCozmito[from.value],
      b = window.versionesCozmito[to.value];
    const url = $("compare-url");
    url.hidden = from.value === to.value;
    url.href =
      "https://github.com/locodescontrol/Cozmito/compare/" +
      from.value +
      ".." +
      to.value;
    if (url.hidden) row(box, "Has seleccionado la misma versión", "");
    else if (!a || !b)
      row(
        box,
        "Revisión sin índice",
        "Usa los archivos locales para comparar.",
      );
    else if (
      from.selectedOptions[0].text.split(" · ")[0] !==
      to.selectedOptions[0].text.split(" · ")[0]
    )
      row(
        box,
        "Programas diferentes",
        "Selecciona dos versiones del mismo programa para comparar sus funciones.",
      );
    else diff(box, a, b);
  }
  $("from-version").onchange = $("to-version").onchange = compare;
  compare();
  let comparisonId = 0;
  $("file-a").onchange = $("file-b").onchange = async () => {
    const job = ++comparisonId;
    const a = $("file-a").files[0],
      b = $("file-b").files[0],
      box = $("code-diff");
    box.replaceChildren();
    if (!a || !b) return;
    if (Math.max(a.size, b.size) > 512 * 1024) {
      box.textContent = "El límite es 512 KB por archivo.";
      return;
    }
    try {
      const [x, y] = await Promise.all([a.text(), b.text()]);
      if (job === comparisonId) diff(box, signatures(x), signatures(y));
    } catch {
      box.textContent = "No se pudo leer el código.";
    }
  };
})();
