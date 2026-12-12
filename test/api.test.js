import { test } from "node:test";
import assert from "node:assert/strict";
import { almacenMemoria } from "../src/almacen.js";
import { crearApi } from "../src/api.js";

function preparar() {
  const memoria = almacenMemoria();
  // Con una pausa al leer, las peticiones simultáneas chocan de verdad.
  const api = crearApi({
    ...memoria,
    leer: async (clave) => {
      const valor = await memoria.leer(clave);
      await new Promise((ok) => setTimeout(ok, 2));
      return valor;
    },
  });
  return async (ruta, { cuerpo, token } = {}) => {
    const r = await api(new Request(`http://x/api/grupos${ruta}`, {
      method: cuerpo ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(token && { "x-token": token }) },
      body: cuerpo && JSON.stringify(cuerpo),
    }));
    return { status: r.status, ...(await r.json()) };
  };
}

async function grupoCon(pedir, nombres) {
  const { id } = await pedir("", { cuerpo: { nombre: "Cena" } });
  const altas = await Promise.all(nombres.map((nombre) => pedir(`/${id}/unirse`, { cuerpo: { nombre } })));
  return { id, tokens: altas.map((a) => a.token) };
}

test("20 personas a la vez: no se pierde ninguna y cada una ve solo lo suyo", async () => {
  const pedir = preparar();
  const nombres = Array.from({ length: 20 }, (_, i) => `Persona ${i}`);
  const { id, tokens } = await grupoCon(pedir, nombres);
  assert.equal((await pedir(`/${id}`)).personas.length, 20);

  assert.equal((await pedir(`/${id}/sortear`, { cuerpo: {}, token: tokens[0] })).status, 200);
  const vistas = await Promise.all(tokens.map((token) => pedir(`/${id}`, { token })));
  assert.equal(new Set(vistas.map((v) => v.regalaA)).size, 20);
  vistas.forEach((v) => assert.notEqual(v.regalaA, v.yo));
  assert.equal((await pedir(`/${id}`)).regalaA, null);
});

test("sortear dos veces no cambia el reparto", async () => {
  const pedir = preparar();
  const { id, tokens } = await grupoCon(pedir, ["Ana", "Bea", "Carlos"]);
  await Promise.all(tokens.map((token) => pedir(`/${id}/sortear`, { cuerpo: {}, token })));
  const antes = await pedir(`/${id}`, { token: tokens[0] });
  await pedir(`/${id}/sortear`, { cuerpo: {}, token: tokens[1] });
  assert.equal((await pedir(`/${id}`, { token: tokens[0] })).regalaA, antes.regalaA);
});

test("reglas del grupo", async () => {
  const pedir = preparar();
  const { id, tokens } = await grupoCon(pedir, ["Ana", "Bea"]);
  assert.equal((await pedir(`/${id}/unirse`, { cuerpo: { nombre: " ana " } })).status, 409);
  assert.equal((await pedir(`/${id}/unirse`, { cuerpo: { nombre: "  " } })).status, 400);
  assert.equal((await pedir(`/${id}/sortear`, { cuerpo: {}, token: tokens[0] })).status, 409);
  assert.equal((await pedir(`/${id}/sortear`, { cuerpo: {} })).status, 403);
  await pedir(`/${id}/salir`, { cuerpo: {}, token: tokens[1] });
  assert.deepEqual((await pedir(`/${id}`)).personas, ["Ana"]);
  assert.equal((await pedir("/00000000000000000000")).status, 404);
});
