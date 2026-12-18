// Servicio opcional sin dependencias. Solo conserva el estado de la sesión en memoria.
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const port = Number(process.env.COZMITO_PORT || 8192);
const code = crypto.randomBytes(8).toString("hex");
const hosts = ["127.0.0.1"];
if (process.argv.includes("--red")) {
  for (const intf of Object.values(os.networkInterfaces()).flat()) {
    if (
      intf.family === "IPv4" &&
      !intf.internal &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(intf.address)
    )
      hosts.push(intf.address);
  }
}
const allowed = new Set([...hosts, "localhost"].map((h) => h + ":" + port));
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".txt": "text/plain",
};
let revision = 0,
  data = null;
async function handler(req, res) {
  const finish = (n, msg = "") => {
    res.writeHead(n);
    res.end(msg);
  };
  const host = req.headers.host;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  if (!allowed.has(host)) return finish(403);
  const url = req.url.split("?")[0];
  if (url === "/api/taller") {
    res.setHeader("Content-Type", "application/json");
    if (req.headers.origin && req.headers.origin !== "http://" + host)
      return finish(403);
    if (req.headers.authorization !== "Bearer " + code) return finish(401);
    if (req.method === "GET") {
      if (req.headers["if-none-match"] === String(revision)) return finish(304);
      return finish(200, JSON.stringify({ revision, data }));
    }
    if (req.method !== "PUT") return finish(405);
    let bytes = 0,
      chunks = [];
    try {
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 8 * 1024 * 1024) return finish(413);
        chunks.push(chunk);
      }
      const next = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (
        next?.format !== "cozmito.datos.v1" ||
        !next.inventory ||
        !next.assembly ||
        !next.tasks
      )
        return finish(400);
      if (req.headers["if-match"] !== String(revision)) return finish(409);
      data = next;
      revision++;
      return finish(200, JSON.stringify({ revision }));
    } catch {
      return finish(400);
    }
  }
  const file = url === "/" ? "index.html" : url.slice(1);
  if (
    !/^(?:index\.html|(?:documentacion|pagina|visor|herramientas|taller|laboratorio|enlace)\.js|(?:estilos|interactivo|pagina|taller)\.css|recursos\/(?:(?:fusion|sonidos)\/)?[\w.-]+\.(?:png|wav|js|txt|svg))$/.test(
      file,
    )
  )
    return finish(404);
  if (!["HEAD", "GET"].includes(req.method)) return finish(405);
  res.setHeader("Content-Type", types[path.extname(file)]);
  fs.createReadStream(path.join(__dirname, file))
    .on("error", () => finish(404))
    .pipe(res);
}
console.log("Código de sesión: " + code);
console.log(
  "Ctrl+C detiene el servicio. Los datos se conservan en los navegadores.",
);
if (process.argv.includes("--red") && hosts.length === 1)
  console.warn("Sin dirección de red privada. Solo se habilitará este equipo.");
for (const host of new Set(hosts)) {
  const server = http.createServer(handler);
  server.on("error", (err) =>
    console.error("No se pudo abrir " + host + " · " + err.code),
  );
  server.listen(port, host, () =>
    console.log("http://" + host + ":" + port + "/"),
  );
}
