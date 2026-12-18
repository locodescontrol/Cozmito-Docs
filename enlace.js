(() => {
  const $ = (id) => document.getElementById(id);
  const app = window.cozmito;
  const first = $("pair"),
    end = $("unpair"),
    key = $("pair-key"),
    message = $("sync-info"),
    choices = $("sync-choices");
  if (
    location.protocol !== "http:" ||
    !/^(localhost$|127\.0\.0\.1$|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(
      location.hostname,
    )
  ) {
    $("link-form").hidden = true;
    message.textContent =
      "Abre la página desde el servicio local para vincular este equipo.";
    return;
  }
  let current;
  const alert = app.button("Revisar sincronización", () => {
    document.querySelector('.shortcuts [data-open="sync"]').click();
  });
  alert.hidden = true;
  document.querySelector(".work-links").append(alert);
  function unlink() {
    if (current) {
      clearInterval(current.timer);
      current.controller.abort();
    }
    current = null;
    alert.hidden = true;
    end.disabled = choices.hidden = true;
    key.disabled = first.disabled = false;
    key.value = "";
    message.textContent = "Sin vincular. Se mantiene el guardado local.";
  }
  function conflict(state, remote) {
    alert.hidden = false;
    state.remote = remote;
    choices.hidden = false;
    message.textContent =
      "Hay datos distintos en la red. La copia de " +
      new Date(remote.data.savedAt).toLocaleString("es-CL") +
      " está disponible. Decide cuál conservar.";
  }
  function pull(remote) {
    if (!app.valid(remote.data))
      throw Error("Copia incompatible. Conservamos los datos locales.");
    app.apply(remote.data);
    if (!app.save())
      throw Error("No se pudo guardar la copia en este navegador.");
  }
  function payload() {
    const data = app.snapshot();
    if (!app.valid(data)) throw Error("Revisa los datos antes de sincronizar.");
    return data;
  }
  function signature(data) {
    const { savedAt, ...values } = data;
    return JSON.stringify(values);
  }
  async function sync(state, action) {
    if (state !== current || state.busy || (!action && state.remote)) return;
    if (document.querySelector(".stock input:invalid")) return;
    if (action) alert.hidden = true;
    state.busy = true;
    const headers = { Authorization: "Bearer " + state.code };
    const options = {
      headers,
      signal: state.controller.signal,
      cache: "no-store",
      redirect: "error",
    };
    try {
      if (action === "pull") {
        pull(state.remote);
        state.baseline = signature(payload());
        state.revision = state.remote.revision;
        state.remote = null;
        choices.hidden = true;
      }
      if (action === "push") {
        state.revision = state.remote.revision;
        state.baseline = null;
        state.remote = null;
        choices.hidden = true;
      }
      const data = payload(),
        local = signature(data);
      const writing = state.revision != null && state.baseline !== local;
      if (writing) {
        options.method = "PUT";
        headers["Content-Type"] = "application/json";
        headers["If-Match"] = String(state.revision);
        options.body = JSON.stringify(data);
      } else if (state.revision != null)
        headers["If-None-Match"] = String(state.revision);
      const response = await fetch("/api/taller", options);
      if (current !== state) return;
      if (response.status === 401)
        throw Error("Código incorrecto o sesión finalizada.");
      if (response.status === 409) {
        state.revision = null;
        message.textContent = "Hay cambios simultáneos. Revisando las copias…";
        return;
      }
      if (response.status !== 304) {
        if (!response.ok)
          throw Error(
            "Servicio no disponible. Comprueba la dirección de la consola.",
          );
        const remote = await response.json();
        if (current !== state) return;
        if (!Number.isInteger(remote.revision))
          throw Error("Respuesta desconocida.");
        if (writing) {
          state.baseline = local;
        } else if (remote.data) {
          if (!app.valid(remote.data))
            throw Error("Datos de red incompatibles.");
          const now = signature(payload());
          if (now !== signature(remote.data)) {
            if (
              now !== state.baseline ||
              document.activeElement?.matches(".stock input")
            )
              return conflict(state, remote);
            pull(remote);
          }
          state.baseline = signature(payload());
        }
        state.revision = remote.revision;
        if (!writing && !remote.data) {
          message.textContent = "Sesión nueva. Compartiendo este dispositivo…";
          queueMicrotask(() => sync(state));
          return;
        }
      }
      message.textContent =
        "Sincronización activa · " +
        new Date().toLocaleTimeString("es-CL") +
        " · Mantén la página abierta.";
    } catch (error) {
      if (state !== current) return;
      unlink();
      alert.hidden = false;
      message.textContent =
        error instanceof TypeError
          ? "No se pudo conectar. Abre la dirección de sincronizar.cjs y vuelve a vincular."
          : error.message;
    } finally {
      state.busy = false;
    }
  }
  $("link-form").onsubmit = (e) => {
    e.preventDefault();
    if (current) return;
    first.disabled = key.disabled = true;
    end.disabled = false;
    const state = (current = {
      code: key.value.trim(),
      controller: new AbortController(),
    });
    key.value = "";
    message.textContent = "Conectando…";
    state.timer = setInterval(() => sync(state), 2000);
    sync(state);
  };
  end.onclick = unlink;
  $("push-data").onclick = () => {
    if (
      confirm("¿Reemplazar los datos compartidos con los de este dispositivo?")
    )
      sync(current, "push");
  };
  $("pull-data").onclick = () => {
    if (confirm("¿Reemplazar los datos locales con los de la red?"))
      sync(current, "pull");
  };
  document.addEventListener("cozmito-saved", () => {
    if (current) sync(current);
  });
  window.addEventListener("pagehide", unlink);
  unlink();
})();
