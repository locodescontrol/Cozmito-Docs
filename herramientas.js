(() => {
  const $ = (selector) => document.querySelector(selector);
  function inventory() {
    const root = $(".stock");
    const pendingOnly = $("#pendientes");
    const items = connectionRows("21-componentes-principales").map(
      ([name, model, amount]) => {
        const row = $(".stock tbody").insertRow();
        row.insertCell().textContent = name;
        row.cells[0].title = model;
        row.insertCell().textContent = amount;
        const count = document.createElement("input");
        count.type = "number";
        count.inputMode = "numeric";
        count.min = 0;
        count.step = 1;
        count.placeholder = "0";
        count.setAttribute("aria-label", "Cantidad disponible · " + name);
        row.insertCell().append(count);
        const pending = row.insertCell();
        return { name, count, pending, amount: Number(amount) };
      },
    );
    function calculate(editing) {
      let needed = 0;
      for (const { count, pending, amount } of items) {
        const have = Math.max(0, Math.floor(Number(count.value)));
        const left = Math.max(0, amount - have);
        pending.textContent = left || "Listo";
        pending.classList.toggle("done", !left);
        pending.parentElement.hidden =
          pendingOnly.checked && !left && count !== editing;
        needed += left;
      }

      $(".stock output").textContent =
        needed === 0
          ? "Inventario completo"
          : needed === 1
            ? "Falta 1 unidad"
            : "Faltan " + needed + " unidades";
    }
    root.addEventListener("input", (event) => {
      if (event.target.type !== "number" || event.target.validity.badInput)
        return;
      calculate(event.target);
      save("Inventario actualizado");
    });
    root.addEventListener("change", (e) => {
      if (e.target.type === "number" && e.target.value !== "") {
        e.target.value = Math.max(0, Math.floor(Number(e.target.value)));
      }
      calculate();
      save("Inventario actualizado");
    });
    return { items, pendingOnly, calculate };
  }

  function progress() {
    const root = $(".progress-grid");
    const all = [];
    const refresh = [];
    const groups = document.querySelectorAll("#tareas-pendientes ~ ul");
    groups.forEach((list, i) => {
      const link = document.createElement("a");
      list.id = "tareas-" + i;
      link.href = "#" + list.id;
      link.innerHTML = "<strong></strong><progress></progress><span></span>";
      link.querySelector("strong").textContent = [
        "Hardware",
        "Modelo 3D",
        "Firmware",
      ][i];
      root.append(link);
      const bar = link.querySelector("progress");
      bar.setAttribute(
        "aria-label",
        list.previousElementSibling.textContent.trim(),
      );
      const tasks = [...list.querySelectorAll("li.task")].map((li) => {
        const key = li.textContent.trim().replace(/\s+/g, " ");
        const check = document.createElement("input");
        check.type = "checkbox";
        check.checked = li.classList.contains("task-complete");
        all.push({ id: li.dataset.task, label: key, check });
        check.setAttribute("aria-label", key);
        li.querySelector(".task-box").replaceWith(check);
        check.onchange = () => {
          update();
          save(check.checked ? "Tarea completada" : "Tarea reabierta");
        };
        return check;
      });
      function update() {
        const n = tasks.filter((el) => el.checked).length;
        bar.max = tasks.length;
        bar.value = n;
        link.querySelector("span").textContent =
          Math.round((100 * n) / tasks.length) +
          " % · " +
          n +
          " de " +
          tasks.length +
          " tareas";
      }
      refresh.push(update);
    });
    return { all, update: () => refresh.forEach((fn) => fn()) };
  }

  // La misma estructura sirve para el guardado local y las copias descargables.
  const storageKey = "cozmito.datos.v1";
  const emptyBook = () => ({
    tests: [],
    log: [],
    pins: {},
    activity: "",
  });
  let book = emptyBook();
  let savedAt = "";
  function validBook(b) {
    const text = (s, max = 4000) => typeof s === "string" && s.length <= max;
    const dict = (x) => x && typeof x === "object" && !Array.isArray(x);
    const records = (rows) =>
      Array.isArray(rows) &&
      rows.every(
        (r) =>
          dict(r) &&
          text(r.text) &&
          text(r.date, 32) &&
          Number.isFinite(Date.parse(r.date)),
      );
    return (
      dict(b) &&
      text(b.activity, 200) &&
      dict(b.pins) &&
      Object.values(b.pins).every((s) => text(s, 2) && /^\d+$/.test(s)) &&
      records(b.tests) &&
      b.tests.every(
        (r) =>
          Number.isInteger(r.part) &&
          !!stock.items[r.part] &&
          ["Funciona", "Con fallo", "Pendiente"].includes(r.state) &&
          text(r.version, 100),
      ) &&
      records(b.log) &&
      b.log.every((r) => text(r.kind, 40) && text(r.photo, 120))
    );
  }
  function notify(data) {
    savedAt = data.savedAt;
    document.dispatchEvent(new CustomEvent("cozmito-data"));
  }
  function snapshot() {
    return {
      format: storageKey,
      book,
      savedAt: new Date().toISOString(),
      pendingOnly: stock.pendingOnly.checked,
      inventory: Object.fromEntries(
        stock.items.map(({ name, count }) => [name, { count: count.value }]),
      ),
      tasks: Object.fromEntries(
        tasks.all.map(({ id, check }) => [id, check.checked]),
      ),
      assembly: Object.fromEntries(
        assembly.checkboxes.map((el) => [el.value, el.checked]),
      ),
    };
  }

  function readLegacy() {
    const inventory = localStorage.getItem("cozmito.inventario");
    const progress = localStorage.getItem("cozmito.tareas");
    const steps = localStorage.getItem("cozmito.montaje");
    if (inventory === null && progress === null && steps === null) return null;
    const data = snapshot();
    const items = JSON.parse(inventory) || {};
    const checks = JSON.parse(progress) || {};
    const completed = (steps || "").split(",");
    for (const { name } of stock.items) {
      if (items[name]) data.inventory[name] = items[name];
    }
    for (const { id, label } of tasks.all) {
      data.tasks[id] = checks[label] ?? data.tasks[id];
    }
    for (const el of assembly.checkboxes) {
      data.assembly[el.value] = completed.includes(el.value);
    }
    return data;
  }

  function valid(data) {
    // Comprobar una copia sin tocar los campos visibles hasta que se acepte.
    const probe = document.createElement("input");
    probe.type = "number";
    probe.min = "0";
    function validCount(s) {
      if (typeof s !== "string") return false;
      if (s === "") return true;
      probe.step = "1";
      probe.value = s;
      return probe.value !== "" && probe.validity.valid;
    }
    return (
      data?.format === storageKey &&
      (data.book === undefined || validBook(data.book)) &&
      typeof data.savedAt === "string" &&
      Number.isFinite(Date.parse(data.savedAt)) &&
      typeof data.pendingOnly === "boolean" &&
      stock.items.every(({ name }) => {
        const item = data.inventory?.[name];
        return validCount(item?.count);
      }) &&
      tasks.all.every(({ id }) => typeof data.tasks?.[id] === "boolean") &&
      assembly.checkboxes.every(
        (el) => typeof data.assembly?.[el.value] === "boolean",
      )
    );
  }

  function apply(data) {
    book = data.book ?? emptyBook();
    stock.pendingOnly.checked = data.pendingOnly;
    for (const { name, count } of stock.items) {
      count.value = data.inventory[name].count;
    }
    for (const { id, check } of tasks.all) check.checked = data.tasks[id];
    for (const el of assembly.checkboxes) el.checked = data.assembly[el.value];
    stock.calculate();
    tasks.update();
    assembly.updateProgress();
    notify(data);
  }

  function status(message, error = false) {
    for (const el of document.querySelectorAll("[data-save-status]")) {
      el.textContent = message;
      el.classList.toggle("save-error", error);
    }
  }

  function showSaved(data) {
    const time = new Date(data.savedAt).toLocaleString("es-CL", {
      dateStyle: "short",
      timeStyle: "short",
      hour12: false,
    });
    status("Guardado en este navegador · " + time);
  }

  function save(activity) {
    if (activity) book.activity = activity;
    const data = snapshot();
    if (!valid(data) || $(".stock input:invalid")) {
      status("Revisa los datos antes de guardar los cambios.", true);
      return;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
      showSaved(data);
      notify(data);
      document.dispatchEvent(new CustomEvent("cozmito-saved"));
      return true;
    } catch {
      document.dispatchEvent(new CustomEvent("cozmito-data"));
      status(
        "No se pudo guardar en este navegador. Descarga una copia antes de salir.",
        true,
      );
    }
  }

  function backupTools(anchor) {
    const panel = $("#backup-tools").content.firstElementChild.cloneNode(true);
    anchor.after(panel);
    const file = panel.querySelector("input");
    const result = panel.querySelector("[data-result]");
    panel.querySelector("[data-export]").onclick = () => {
      const data = snapshot();
      if (!valid(data) || $(".stock input:invalid")) {
        result.textContent =
          "Revisa los campos del inventario antes de descargar la copia.";
        return;
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download =
        "cozmito-" + data.savedAt.slice(0, 19).replaceAll(":", "-") + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      result.textContent =
        "Copia preparada. Conserva el archivo JSON para restaurar tus datos.";
    };
    panel.querySelector("[data-import]").onclick = () => {
      result.textContent = "";
      file.click();
    };
    file.onchange = async () => {
      const selected = file.files[0];
      file.value = "";
      if (!selected) return;
      let data;
      try {
        if (selected.size > 8 * 1024 * 1024) throw Error();
        data = JSON.parse(await selected.text());
        if (!valid(data)) throw Error();
      } catch {
        result.textContent =
          "Copia incompatible o dañada. Se conservaron los datos actuales.";
        return;
      }
      const date = new Date(data.savedAt).toLocaleString("es-CL");
      if (
        !confirm(
          "¿Reemplazar el inventario, las tareas, el montaje y los registros actuales con la copia del " +
            date +
            "?",
        )
      )
        return;
      apply(data);
      result.textContent = save("Copia restaurada")
        ? "Copia restaurada."
        : "Restaurada solo en esta pestaña.";
    };
  }

  function setupSaving() {
    backupTools($(".stock"));
    backupTools($(".progress-grid"));
    backupTools($("#tareas-pendientes"));
    assembly.list.addEventListener("change", () => {
      assembly.updateProgress();
      save("Montaje actualizado");
    });
    apply(snapshot());
    savedAt = "";
    try {
      const raw = localStorage.getItem(storageKey);
      const data = raw === null ? readLegacy() : JSON.parse(raw);
      if (!data) {
        status("Guardado automático en este navegador");
      } else if (valid(data)) {
        apply(data);
        if (raw === null) save();
        else showSaved(data);
      } else {
        status(
          "Datos incompatibles. Restaura una copia antes de editar.",
          true,
        );
      }
    } catch {
      status(
        "No se pudieron leer los datos guardados. Puedes usar una copia de seguridad.",
        true,
      );
    }
    window.addEventListener("storage", (event) => {
      if (event.key !== storageKey || !event.newValue) return;
      try {
        const data = JSON.parse(event.newValue);
        if (valid(data)) {
          apply(data);
          showSaved(data);
        }
      } catch {
        status("No se pudieron leer los cambios de la otra pestaña.", true);
      }
    });
  }

  // Parámetros de la tabla EXPR en COZMITO_MAIN.ino.
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  function face(container, paint) {
    const surface = document.createElement("canvas");
    surface.width = 560;
    surface.height = 256;
    if (!paint) container.replaceChildren(surface);
    const ctx = surface.getContext("2d");
    const current = perfilesCozmito[0].slice();
    let visible = false,
      id = 0,
      start = 0,
      frame = 0,
      prev = 0,
      blink = 0;
    function draw(now) {
      frame = 0;
      if (!visible || document.hidden) return;
      if (paint && !reduce.matches && now - prev < 65) {
        schedule();
        return;
      }
      const target = perfilesCozmito[id];
      const still = reduce.matches;
      const alpha = still ? 1 : 1 - Math.exp(-Math.min(100, now - prev) / 85);
      prev = now;
      for (let j = 0; j < current.length; j++)
        current[j] += (target[j] - current[j]) * alpha;
      const [
        w,
        h,
        l,
        r,
        outer,
        inner,
        lift,
        red,
        green,
        blue,
        gx,
        gy,
        y,
        lo,
        hi,
        slow,
        rest,
        rad,
      ] = current;
      if (!blink || now > blink + 240 * slow)
        blink = now + lo + Math.random() * (hi - lo);
      const close =
        still || now < blink
          ? 0
          : Math.sin((Math.PI * (now - blink)) / (240 * slow)) ** 2;
      const t = still ? 0 : (now - start) / 1000;
      const x = gx * Math.tanh(Math.sin(t * rest * 2) * 2);
      const up = y + gy * Math.sin(t * 2) + Math.sin(t * 3) * 1.2;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, 280, 128);
      for (let side of [-1, 1]) {
        const height = Math.max(4, h * (side < 0 ? l : r) * (1 - 0.93 * close));
        ctx.save();
        ctx.translate(140 + side * 64 + x * 0.63, 64 + up);
        ctx.scale(-side, 1);
        ctx.beginPath();
        ctx.roundRect(
          -w / 2,
          -height / 2,
          w,
          height,
          Math.min(height * rad, w / 2),
        );
        ctx.clip();
        ctx.beginPath();
        ctx.moveTo(-w / 2, height * (outer - 0.5));
        ctx.lineTo(w / 2, height * (inner - 0.5));
        ctx.lineTo(w / 2, height * 0.5);
        ctx.quadraticCurveTo(
          0,
          height * (0.5 - lift * 1.8),
          -w / 2,
          height * 0.5,
        );
        ctx.closePath();
        ctx.clip();
        const fill = ctx.createLinearGradient(0, -height / 2, 0, height / 2);
        fill.addColorStop(0, "rgb(" + red + "," + green + "," + blue + ")");
        fill.addColorStop(1, "#71e0ff");
        ctx.fillStyle = fill;
        ctx.fillRect(-w / 2, -height / 2, w, height);
        const px = -side * x * 0.6,
          py = gy * Math.sin(t * 2) * 0.6;
        function circle(a, b, radius, color) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(a, b, radius, 0, 2 * Math.PI);
          ctx.fill();
        }
        if (lift < 0.52 && id !== 6) {
          circle(px, py, 23, "#2783df");
          circle(px, py, 15, "#0d3f8d");
          circle(px + side * 7, py - 9, 6, "#e8fcff");
        }
        ctx.restore();
      }
      if (paint) paint(surface);
      if (!still) frame = requestAnimationFrame(draw);
    }
    function schedule() {
      if (!frame && visible) frame = requestAnimationFrame(draw);
    }
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      schedule();
    }).observe(container);
    reduce.addEventListener("change", schedule);
    document.addEventListener("visibilitychange", schedule);
    return (mood) => {
      id = mood;
      blink = 0;
      start = performance.now();
      schedule();
    };
  }
  function expressions() {
    const set = face($(".hero .visor"));
    let id = 0,
      timer,
      screen;
    document.addEventListener(
      "cozmito-screen",
      ({ detail }) => {
        screen = face(detail.canvas, detail.paint);
        screen(id);
      },
      { once: true },
    );
    function rotate() {
      clearTimeout(timer);
      if (reduce.matches || document.hidden) return;
      id = (id + 1 + Math.floor(Math.random() * 23)) % 24;
      set(id);
      screen?.(id);
      timer = setTimeout(rotate, 4000 + 3000 * Math.random());
    }
    rotate();
    function react(mood) {
      clearTimeout(timer);
      id = mood;
      set(id);
      screen?.(id);
      timer = setTimeout(rotate, 4800);
    }
    document.addEventListener("cozmito-mood", ({ detail }) => react(detail));
    reduce.addEventListener("change", rotate);
    document.addEventListener("visibilitychange", rotate);
    const preview = face($(".player .visor"));
    const status = $(".player strong"),
      stop = $("#stop");
    const moods = [
      3, 20, 1, 7, 8, 2, 21, 9, 9, 10, 5, 11, 4, 12, 13, 6, 14, 3, 21, 15, 16,
      17, 18, 19,
    ];
    let playing, selected;
    function finish() {
      if (playing) playing.pause();
      playing = null;
      stop.disabled = true;
      if (selected) selected.setAttribute("aria-pressed", "false");
    }
    stop.onclick = () => {
      finish();
      preview(0);
      status.textContent = "Elige un sonido";
    };
    const faces = connectionRows("511-asociación-de-sonidos-y-expresiones");
    connectionRows("523-biblioteca-de-sonidos").forEach(
      ([number, name, description], idx) => {
        const button = document.createElement("button");
        const id = String(idx + 1).padStart(2, "0");
        button.title = description;
        button.setAttribute("aria-pressed", "false");
        button.innerHTML = "<span>" + id + "</span> ";
        button.append(name);
        button.onclick = () => {
          if (playing && selected === button) return stop.click();
          finish();
          const audio = new Audio("recursos/sonidos/" + id + ".wav");
          playing = audio;
          selected = button;
          audio.volume = 0.52;
          stop.disabled = false;
          button.setAttribute("aria-pressed", "true");
          preview(moods[idx]);
          react(moods[idx]);
          status.textContent = name + " · " + faces[idx].at(-1);
          audio.onended = () => {
            if (playing === audio) finish();
          };
          audio.play().catch(() => {
            if (playing !== audio) return;
            finish();
            status.textContent = "No se pudo reproducir la muestra";
          });
        };
        $(".tracks").append(button);
      },
    );
  }
  const stock = inventory();
  const tasks = progress();
  const assembly = setupAssemblyChecklist();
  setupSaving();
  window.cozmito = {
    stock,
    tasks,
    assembly,
    snapshot,
    valid,
    apply,
    save,
    face,
    get book() {
      return book;
    },
    get savedAt() {
      return savedAt;
    },
  };
  expressions();
})();
