import { sortear } from "./sorteo.js";

const MINIMO = 3;
const MAXIMO = 100;
const INTENTOS = 60;

const json = (datos, status = 200) =>
  Response.json(datos, { status, headers: { "Cache-Control": "no-store" } });

class Fallo extends Error {
  constructor(mensaje, status = 400) {
    super(mensaje);
    this.status = status;
  }
}

const limpiar = (texto, max) =>
  typeof texto === "string" ? texto.replace(/\s+/g, " ").trim().slice(0, max) : "";

// Cada acción modifica el grupo; devolver `false` significa que no hay nada que guardar.
const ACCIONES = {
  unirse(grupo, token, cuerpo) {
    const nombre = limpiar(cuerpo.nombre, 24);
    if (!nombre) throw new Fallo("Escribe tu nombre");
    if (grupo.sorteado) throw new Fallo("El sorteo ya está hecho, no se puede entrar", 409);
    if (grupo.personas.length >= MAXIMO) throw new Fallo("El grupo está lleno", 409);
    const igual = (p) => p.nombre.localeCompare(nombre, "es", { sensitivity: "accent" }) === 0;
    if (grupo.personas.some(igual))
      throw new Fallo("Ya hay alguien con ese nombre. Añade un apellido o un mote", 409);

    const nuevo = crypto.randomUUID();
    grupo.personas.push({ nombre, token: nuevo });
    return { token: nuevo };
  },

  salir(grupo, token) {
    if (grupo.sorteado) throw new Fallo("El sorteo ya está hecho", 409);
    grupo.personas = grupo.personas.filter((p) => p.token !== token);
    return {};
  },

  sortear(grupo, token) {
    if (!grupo.personas.some((p) => p.token === token))
      throw new Fallo("Apunta tu nombre antes de sortear", 403);
    if (grupo.sorteado) return false;
    if (grupo.personas.length < MINIMO)
      throw new Fallo(`Hacen falta al menos ${MINIMO} personas`, 409);

    sortear(grupo.personas.length).forEach((destino, i) => {
      grupo.personas[i].regalaA = grupo.personas[destino].nombre;
    });
    grupo.sorteado = true;
    return {};
  },
};

// Solo se revela la papeleta de quien presenta su token.
function vista(grupo, token) {
  const yo = grupo.personas.find((p) => p.token === token);
  return {
    nombre: grupo.nombre,
    sorteado: grupo.sorteado,
    minimo: MINIMO,
    personas: grupo.personas.map((p) => p.nombre),
    yo: yo?.nombre ?? null,
    regalaA: yo?.regalaA ?? null,
  };
}

export function crearApi(almacen) {
  async function atender(request) {
    const { pathname } = new URL(request.url);
    const ruta = pathname.match(/^\/api\/grupos(?:\/([a-f0-9]{20})(?:\/(unirse|salir|sortear))?)?\/?$/);
    if (!ruta) throw new Fallo("No encontrado", 404);
    const [, id, accion] = ruta;
    const token = request.headers.get("x-token") ?? "";

    if (request.method !== (id && !accion ? "GET" : "POST")) throw new Fallo("Método no permitido", 405);

    let cuerpo = {};
    if (request.method === "POST") {
      // Exigir JSON impide que otra web envíe formularios a la API.
      if (!request.headers.get("content-type")?.startsWith("application/json"))
        throw new Fallo("Petición no válida", 415);
      cuerpo = (await request.json().catch(() => null)) ?? {};
    }

    if (!id) {
      const nuevo = crypto.randomUUID().replaceAll("-", "").slice(0, 20);
      const grupo = { nombre: limpiar(cuerpo.nombre, 40), sorteado: false, personas: [] };
      await almacen.crear(`grupo:${nuevo}`, JSON.stringify(grupo));
      return json({ id: nuevo }, 201);
    }

    const clave = `grupo:${id}`;
    for (let intento = 0; intento < INTENTOS; intento++) {
      const anterior = await almacen.leer(clave);
      if (!anterior) throw new Fallo("Este grupo no existe", 404);
      const grupo = JSON.parse(anterior);
      if (!accion) return json(vista(grupo, token));

      const resultado = ACCIONES[accion](grupo, token, cuerpo);
      if (resultado === false) return json({});
      if (await almacen.cambiar(clave, anterior, JSON.stringify(grupo))) return json(resultado);
      // Otra persona ha escrito a la vez: espera un poco y repite.
      await new Promise((ok) => setTimeout(ok, Math.random() * 100));
    }
    throw new Fallo("Hay mucha gente a la vez. Inténtalo otra vez", 503);
  }

  return (request) =>
    atender(request).catch((e) => {
      if (e instanceof Fallo) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Algo ha fallado en el servidor" }, 500);
    });
}
