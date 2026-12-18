(() => {
  const panel = document.querySelector(".cad");
  const canvas = panel.querySelector("canvas");
  const select = panel.querySelector("select");
  const status = panel.querySelector("#loading");
  const label = panel.querySelector("#part-name");
  const spread = panel.querySelector("#separacion");
  let requestedPart = null,
    isolate;
  window.showCAD = (id, title) => {
    requestedPart = id;
    if (isolate) isolate(String(id));
    else if (id === "all") {
      preset = views[0];
      preview("conjunto", "Conjunto");
    } else preview("pieza-" + id, title);
    location.hash = "visor-3d";
    document.getElementById("visor-3d").scrollIntoView();
  };
  const action = (name) => panel.querySelector('[data-action="' + name + '"]');
  const views = [
    ["conjunto", "Conjunto", 0.71, 0.38],
    ["frente", "Frente", 0, 0.03],
    ["lateral", "Lateral", -Math.PI / 2, 0.15],
    ["interior", "Interior", 0.53, 0.81],
    ["trasera", "Parte trasera", 2.48, 0.35],
  ];
  let preset = views[0],
    applyView,
    resize;
  function preview(image, title) {
    canvas.style.backgroundImage = "url(recursos/" + image + ".png)";
    label.textContent = title;
    canvas.setAttribute("aria-label", "Vista de Cozmito · " + title);
  }
  const canvasInstructions = canvas.getAttribute("aria-label");
  panel
    .querySelectorAll("button, select, input")
    .forEach((el) => (el.disabled = true));
  for (const view of views) {
    const button = document.createElement("button");
    button.innerHTML =
      '<img loading="lazy" alt="" src="recursos/' +
      view[0] +
      '.png">' +
      view[1];
    button.onclick = () => {
      requestedPart = null;
      preset = view;
      if (applyView) applyView(view);
      else preview(view[0], view[1]);
      document.getElementById("visor-3d").scrollIntoView();
      canvas.focus({ preventScroll: true });
    };
    document.querySelector(".gallery").append(button);
  }

  function loadScript(name) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "recursos/" + name + ".js";
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }

  async function start() {
    await Promise.all([loadScript("three.min"), loadScript("cozmito")]);
    const { groups, mesh } = window.cozmitoCAD;
    delete window.cozmitoCAD;
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(mesh)
      : Uint8Array.from(atob(mesh), (c) => c.charCodeAt(0));
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    const data = await new Response(stream).arrayBuffer();
    let offset = 0;
    function read(type, count) {
      const array = new type(data, offset, count);
      offset += array.byteLength;
      return array;
    }
    const T = window.THREE;
    const renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    });
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 800);
    camera.up.set(0, 0, 1);
    const center = new T.Vector3();
    const material = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.53,
      metalness: 0.12,
      side: T.DoubleSide,
    });
    const pieces = groups.map(({ name, chunks }, id) => {
      const group = new T.Group();
      group.name = name;
      group.userData.id = id;
      for (const [length, count] of chunks) {
        const geometry = new T.BufferGeometry();
        const pos = Float32Array.from(read(Int16Array, length), (v) => v / 400);
        geometry.setAttribute("position", new T.BufferAttribute(pos, 3));
        geometry.setAttribute(
          "normal",
          new T.BufferAttribute(read(Int8Array, length), 3, true),
        );
        const colors = read(Uint8Array, length);
        const lookup = Array.from({ length: 256 }, (_, i) =>
          Math.round(255 * (i / 255) ** 2.2),
        );
        for (let i = 0; i < length; i++) colors[i] = lookup[colors[i]];
        geometry.setAttribute("color", new T.BufferAttribute(colors, 3, true));
        geometry.setIndex(new T.BufferAttribute(read(Uint16Array, count), 1));
        group.add(new T.Mesh(geometry, material));
      }
      select.add(new Option(name, id));
      scene.add(group);
      return group;
    });
    // La pantalla está en el plano frontal del componente Display del STEP.
    const lcd = new T.Mesh(
      new T.PlaneGeometry(33, 15.1),
      new T.MeshBasicMaterial({ transparent: true }),
    );
    lcd.position.set(0.0625, -49.86, 6.5);
    lcd.rotation.x = Math.PI / 2;
    lcd.visible = false;
    pieces[2].add(lcd);
    function paint(surface) {
      if (!lcd.material.map) {
        const texture = new T.CanvasTexture(surface);
        texture.colorSpace = T.SRGBColorSpace;
        lcd.material.map = texture;
        lcd.material.needsUpdate = true;
        lcd.visible = true;
      }
      if (pieces[2].visible && Math.cos(angle) > 0) {
        lcd.material.map.needsUpdate = true;
        request();
      }
    }
    scene.add(new T.HemisphereLight(0xffffff, 0x97aedb, 1.45));
    function light(x, y, z, strength, color) {
      const lamp = new T.DirectionalLight(color, strength);
      lamp.position.set(x, y, z);
      scene.add(lamp);
    }
    light(-2, -4, 5, 2.15, 0xfff8ee);
    light(3, 3, 4, 1.65, 0xb8dcff);
    light(4, -2, 0, 0.55, 0xd0e8ff);
    let angle,
      elevation,
      scale,
      size,
      inside = false,
      spinning = false,
      visible = true;
    let contextLost = false,
      pending = 0,
      previous = 0;
    function render(time) {
      pending = 0;
      if (!visible || document.hidden || contextLost) return;
      if (spinning) angle += Math.min(50, time - previous) * 0.00042;
      previous = time;
      const r = 360 * Math.cos(elevation);
      camera.position
        .set(
          r * Math.sin(angle),
          -r * Math.cos(angle),
          360 * Math.sin(elevation),
        )
        .add(center);
      camera.lookAt(center);
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      const h = (size / (2 * scale)) * Math.max(1, 1.15 / aspect);
      Object.assign(camera, {
        left: -h * aspect,
        right: h * aspect,
        top: h,
        bottom: -h,
      });
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      if (!panel.classList.contains("ready") && !renderer.getContext().isContextLost()) {
        panel.classList.add("ready");
        status.hidden = true;
      }
      if (spinning) request();
    }
    function request() {
      if (!pending) pending = requestAnimationFrame(render);
    }
    resize = () => {
      const ratio = Math.min(devicePixelRatio, 1.8);
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height || contextLost) return;
      if (canvas.width !== Math.floor(width * ratio) ||
          canvas.height !== Math.floor(height * ratio))
        renderer.setDrawingBufferSize(width, height, ratio);
      request();
    };
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      contextLost = true;
      spin(false);
      panel.classList.remove("ready");
      status.textContent = "Vista estática mientras se recupera el visor 3D";
      status.hidden = false;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      contextLost = false;
      resize();
    });
    function spin(value) {
      spinning = value;
      if (value) clearAngleLabel();
      action("spin").setAttribute("aria-pressed", String(value));
      action("spin").textContent = value ? "Pausar giro" : "Giro automático";
      request();
    }
    function clearAngleLabel() {
      if (!inside && select.value === "all" && Number(spread.value) === 0)
        label.textContent = "Conjunto";
    }
    // Ejes del ensamblaje STEP, con Z vertical y la pantalla hacia -Y.
    const offsets = [
      [94, -32, -51],
      [64, 26, 37],
      [0, -64, 43],
      [72, 5, 6],
      [0, 0, -63],
      [0, 0, -24],
      [-85, 17, 46],
      [0, 10, 40],
      [-20, 0, -23],
      [-75, 0, 7],
      [0, 0, 0],
      [0, -117, 16],
      [0, 0, 105],
    ];
    const wheels = pieces[5].children.map((m) => {
      const position = m.geometry.attributes.position;
      return { position, initial: position.array.slice(), mesh: m };
    });
    function show(id, cut = false, gap = 0) {
      select.value = id;
      inside = cut;
      spread.value = Math.round(gap * 100);
      panel.querySelector("#porcentaje-cad").textContent = spread.value + "%";
      for (const { position, initial, mesh } of wheels) {
        for (let i = 0; i < initial.length; i += 3)
          position.array[i] = initial[i] + Math.sign(initial[i]) * gap * 60;
        position.needsUpdate = true;
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
      }
      const box = new T.Box3();
      pieces.forEach((p, i) => {
        p.position.fromArray(offsets[i]).multiplyScalar(gap);
        p.visible = id === "all" ? !inside || i < 10 : i === Number(id);
        if (p.visible) box.expandByObject(p);
      });
      box.getCenter(center);
      size =
        id === "all"
          ? 149 + gap * 182
          : box.getSize(new T.Vector3()).length() * 1.12;
      label.textContent = gap
        ? "Vista explosionada"
        : inside
          ? "Interior"
          : select.selectedOptions[0].text;
      action("open").textContent =
        inside || id !== "all" ? "Ver conjunto" : "Ver interior";
      action("open").setAttribute("aria-pressed", String(inside));
      scale = 1;
      request();
    }
    isolate = (id) => {
      spin(false);
      angle = id === "1" ? 1.95 : 0.62;
      elevation = ["0", "3", "4", "6", "8", "9"].includes(id) ? 1.05 : 0.38;
      show(id);
    };
    spread.oninput = () => show("all", false, Number(spread.value) / 100);
    applyView = (view) => {
      angle = view[2];
      elevation = view[3];
      spin(false);
      show("all", view[0] === "interior");
      label.textContent = view[1];
    };
    function rotate(dx, dy) {
      spin(false);
      clearAngleLabel();
      angle -= dx;
      elevation = Math.max(-1.569, Math.min(1.569, elevation + dy));
      request();
    }
    function zoom(factor) {
      scale = Math.min(5, Math.max(0.55, scale * factor));
      request();
    }
    select.onchange = () => isolate(select.value);
    action("reset").onclick = () => applyView(views[0]);
    action("open").onclick = () =>
      show("all", select.value === "all" && !inside);
    action("spin").onclick = () => spin(!spinning);
    action("in").onclick = () => zoom(1.2);
    action("out").onclick = () => zoom(1 / 1.2);
    function expand(on) {
      panel.classList.toggle("expanded", on);
      document.body.classList.toggle("cad-open", on);
      action("expand").textContent = on ? "Cerrar" : "Ampliar";
      resize();
    }
    action("expand").onclick = () =>
      expand(!panel.classList.contains("expanded"));
    document.addEventListener("keydown", (event) => {
      if (
        event.key === "Escape" &&
        panel.classList.contains("expanded") &&
        !document.querySelector("dialog[open]")
      )
        expand(false);
    });
    const keys = {
      ArrowLeft: () => rotate(0.15, 0),
      ArrowRight: () => rotate(-0.15, 0),
      ArrowUp: () => rotate(0, 0.15),
      ArrowDown: () => rotate(0, -0.15),
      "+": () => zoom(1.2),
      "-": () => zoom(1 / 1.2),
      Home: () => applyView(views[0]),
    };
    canvas.onkeydown = (e) => {
      if (!Object.hasOwn(keys, e.key) || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      keys[e.key]();
    };
    canvas.addEventListener(
      "wheel",
      (e) => {
        if (
          e.ctrlKey ||
          e.metaKey ||
          (scale <= 0.55 && e.deltaY > 0) ||
          (scale >= 5 && e.deltaY < 0)
        )
          return;
        e.preventDefault();
        zoom(Math.exp(-Math.sign(e.deltaY) * 0.12));
      },
      { passive: false },
    );
    const touches = new Map();
    let press;
    const distance = () => {
      const [a, b] = touches.values();
      return Math.max(
        1,
        Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      );
    };
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, e);
      press = touches.size === 1 ? e : null;
      spin(false);
    };
    canvas.onpointermove = (e) => {
      const old = touches.get(e.pointerId);
      if (!old) return;
      const gap = touches.size === 2 && distance();
      touches.set(e.pointerId, e);
      if (gap) zoom(distance() / gap);
      else
        rotate(
          (e.clientX - old.clientX) * 0.009,
          (e.clientY - old.clientY) * 0.009,
        );
      if (
        press &&
        Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) > 4
      )
        press = null;
    };
    canvas.onpointerup = (e) => {
      touches.delete(e.pointerId);
      if (!press) return;
      press = null;
      if (select.value !== "all") return show("all");
      const rect = canvas.getBoundingClientRect();
      const ray = new T.Raycaster();
      ray.setFromCamera(
        {
          x: (2 * (e.clientX - rect.left)) / rect.width - 1,
          y: 1 - (2 * (e.clientY - rect.top)) / rect.height,
        },
        camera,
      );
      const [hit] = ray.intersectObjects(
        pieces.filter((p) => p.visible),
        true,
      );
      if (hit) show(String(hit.object.parent.userData.id));
    };
    canvas.onlostpointercapture = (e) => {
      touches.delete(e.pointerId);
      press = null;
    };
    new ResizeObserver(resize).observe(canvas);
    document.addEventListener("visibilitychange", request);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      request();
    }).observe(canvas);
    panel
      .querySelectorAll("button, select, input")
      .forEach((el) => (el.disabled = false));
    canvas.setAttribute("aria-label", canvasInstructions);
    resize();
    applyView(preset);
    if (requestedPart !== null) isolate(String(requestedPart));
    document.dispatchEvent(
      new CustomEvent("cozmito-screen", { detail: { canvas, paint } }),
    );
  }

  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      start().catch((error) => {
        console.warn("Visor 3D", error);
        panel.querySelector(".cad-caption").textContent =
          "Vista estática. Comprueba que la carpeta recursos esté junto a index.html y que WebGL esté habilitado. Puedes cambiar de vista en la galería.";
        status.hidden = true;
        panel.classList.add("static");
      });
    },
    { rootMargin: "650px" },
  );
  observer.observe(panel);
})();
