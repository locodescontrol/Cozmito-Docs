(() => {
  const $ = (selector) => document.querySelector(selector);
  const html = document.documentElement;
  const toggle = $("#tema");
  function applyTheme(light) {
    html.dataset.theme = light ? "claro" : "oscuro";
    $('meta[name="theme-color"]').content = light ? "#ffffff" : "#0d1522";
    toggle.title = light ? "Cambiar al tema oscuro" : "Cambiar al tema claro";
    toggle.setAttribute("aria-label", toggle.title);
  }
  applyTheme(html.dataset.theme === "claro");
  toggle.hidden = false;
  toggle.onclick = () => {
    applyTheme(html.dataset.theme !== "claro");
    try {
      localStorage.setItem("cozmito.tema", html.dataset.theme);
    } catch {}
  };

  const version = $("#firmware-version");
  function release() {
    const sha = version.value;
    const file = version.selectedOptions[0].dataset.file;
    const base = "https://github.com/locodescontrol/Cozmito/";
    $("#source-code").href = base + "blob/" + sha + "/" + file;
    $("#get-zip").href = base + "archive/" + sha + ".zip";
    $("#fw-file").textContent = file;
    $("#fw-sha").textContent = sha.slice(0, 7);
  }
  version.onchange = release;
  release();

  const photos = $("#montaje-fotos"),
    viewer = $("#foto"),
    status = $("#photo-status");
  const picker = $("#photos-file"),
    remove = $("#photo-remove");
  let current;
  function display(button) {
    current = button;
    const image = button.querySelector("img");
    const gallery = button.parentElement;
    const items = Array.from(gallery.children);
    $("#photo-title").textContent = button.textContent;
    $("#photo-count").textContent =
      items.indexOf(button) + 1 + " / " + items.length;
    $("#photo-prev").disabled = $("#photo-next").disabled = items.length === 1;
    remove.hidden = gallery !== photos;
    viewer.querySelector("img").src = image.src;
    viewer.querySelector("img").alt = image.alt;
    if (!viewer.open) viewer.showModal();
  }
  function step(direction) {
    const list = Array.from(current.parentElement.children);
    display(
      list[(list.indexOf(current) + direction + list.length) % list.length],
    );
  }
  for (const album of [photos, $("#fusion")]) {
    album.onclick = (e) => {
      const button = e.target.closest("button");
      if (button) display(button);
    };
  }
  $("#photo-close").onclick = () => viewer.close();
  $("#photo-prev").onclick = () => step(-1);
  $("#photo-next").onclick = () => step(1);
  viewer.onkeydown = (e) => {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  };
  viewer.onclose = () => viewer.querySelector("img").removeAttribute("src");

  // Las fotos se almacenan solo en el origen del navegador, separadas de los recursos de la web.
  const database = new Promise((resolve) => {
    try {
      const request = indexedDB.open("cozmito.galeria", 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("fotos", { autoIncrement: true });
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  async function transaction(op) {
    const db = await database;
    if (!db) throw Error("Sin almacenamiento");
    return new Promise((resolve, reject) => {
      const tx = db.transaction("fotos", "readwrite");
      const request = op(tx.objectStore("fotos"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  function addPhoto(file, key) {
    const button = document.createElement("button");
    button.type = "button";
    if (key != null) button.dataset.key = String(key);
    const image = document.createElement("img");
    image.loading = "lazy";
    image.src = URL.createObjectURL(file);
    image.alt = file.name;
    image.dataset.photoId = [file.lastModified, file.size, file.name.slice(-55)].join("-");
    button.append(image, document.createTextNode(file.name));
    photos.append(button);
  }
  async function loadAlbum() {
    try {
      const db = await database;
      if (!db) throw Error();
      const cursor = db.transaction("fotos").objectStore("fotos").openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (row) {
          addPhoto(row.value, row.key);
          row.continue();
        }
      };
      cursor.onerror = () =>
        (status.textContent = "No se pudo abrir el álbum local.");
    } catch {
      status.textContent =
        "El almacenamiento está desactivado. Las fotos solo se verán durante esta visita.";
    }
  }
  $("#photos-add").onclick = () => picker.click();
  picker.onchange = async () => {
    const files = Array.from(picker.files);
    picker.value = "";
    const messages = [];
    for (const file of files) {
      if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) {
        messages.push("Selecciona fotos JPG, PNG, WebP o AVIF.");
        continue;
      }
      const test = new Image();
      test.src = URL.createObjectURL(file);
      try {
        await test.decode();
      } catch {
        messages.push("No se pudo leer una imagen.");
        continue;
      } finally {
        URL.revokeObjectURL(test.src);
      }
      let key;
      try {
        key = await transaction((store) => store.add(file));
      } catch {
        messages.push(
          "Hay fotos sin guardar. Solo se verán durante esta visita.",
        );
      }
      addPhoto(file, key);
    }
    status.textContent = [...new Set(messages)].join(" ");
  };
  remove.onclick = async () => {
    const button = current;
    if (
      !confirm(
        "¿Quitar esta foto del álbum local? El archivo original se conservará.",
      )
    )
      return;
    if (button.dataset.key) {
      try {
        await transaction((store) => store.delete(Number(button.dataset.key)));
      } catch {
        status.textContent = "No se pudo quitar la foto.";
        viewer.close();
        return;
      }
    }
    viewer.close();
    URL.revokeObjectURL(button.querySelector("img").src);
    button.remove();
    $("#photos-add").focus();
  };
  loadAlbum();
})();
