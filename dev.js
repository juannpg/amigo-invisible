// Servidor local sin dependencias. Los grupos viven en memoria y se pierden al pararlo.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { almacenMemoria } from "./src/almacen.js";
import { crearApi } from "./src/api.js";

const api = crearApi(almacenMemoria());
const TIPOS = { html: "text/html; charset=utf-8", js: "text/javascript", css: "text/css", woff2: "font/woff2" };
const PUBLICOS = new Set(["index.html", "app.js", "imagen.js", "styles.css", "caveat.woff2"]);
const puerto = Number(process.env.PORT ?? 8787);

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname.startsWith("/api/")) {
    const trozos = [];
    for await (const trozo of req) trozos.push(trozo);
    const respuesta = await api(new Request(new URL(pathname, "http://localhost"), {
      method: req.method,
      headers: req.headers,
      body: trozos.length ? Buffer.concat(trozos) : undefined,
    }));
    res.writeHead(respuesta.status, Object.fromEntries(respuesta.headers));
    return res.end(await respuesta.text());
  }
  const nombre = pathname === "/" || pathname.startsWith("/g/") ? "index.html" : pathname.slice(1);
  if (!PUBLICOS.has(nombre)) return res.writeHead(404).end("No encontrado");
  res.writeHead(200, { "Content-Type": TIPOS[nombre.split(".").pop()] });
  res.end(await readFile(new URL(`./public/${nombre}`, import.meta.url)));
}).listen(puerto, "127.0.0.1", () => console.log(`http://localhost:${puerto}`));
