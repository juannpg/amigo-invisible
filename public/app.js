import { crearImagen, guardarImagen } from "/imagen.js";

const app = document.querySelector("#app");
const aviso = document.querySelector("#aviso");
const id = location.pathname.match(/^\/g\/([a-f0-9]{20})$/)?.[1];
const clave = `amigo-invisible:${id}`;

// Si el almacenamiento está bloqueado, la sesión vive solo en memoria.
const memoria = {
  get: () => { try { return localStorage.getItem(clave); } catch { return null; } },
  set: (v) => { try { v ? localStorage.setItem(clave, v) : localStorage.removeItem(clave); } catch {} },
};
let token = memoria.get() ?? "";

let pintado = "";
let abierta = false;
let temporizadorAviso;

function el(tag, props = {}, ...hijos) {
  const nodo = Object.assign(document.createElement(tag), props);
  nodo.append(...hijos.filter((h) => h != null && h !== false));
  return nodo;
}

function avisar(texto) {
  aviso.textContent = texto;
  aviso.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => (aviso.hidden = true), 3500);
}

async function api(ruta, cuerpo) {
  const respuesta = await fetch(`/api/grupos${ruta}`, {
    method: cuerpo ? "POST" : "GET",
    headers: { "x-token": token, ...(cuerpo && { "content-type": "application/json" }) },
    body: cuerpo && JSON.stringify(cuerpo),
  }).catch(() => null);
  if (!respuesta) throw new Error("Sin conexión. Inténtalo otra vez");
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw Object.assign(new Error(datos.error ?? "Algo ha fallado"), { status: respuesta.status });
  return datos;
}

// Ejecuta una acción desactivando el botón para evitar dobles toques.
async function accion(boton, tarea) {
  boton.disabled = true;
  try { await tarea(); }
  catch (e) { avisar(e.message); }
  finally { boton.disabled = false; }
}

// Cabecera arriba, contenido en medio y botones anclados abajo.
function pantalla({ titulo, subtitulo, contenido = [], pie = [] }) {
  app.replaceChildren(
    el("header", {}, el("h1", {}, titulo), subtitulo && el("p", { className: "suave" }, subtitulo)),
    el("section", { className: "contenido" }, el("div", { className: "centro" }, ...contenido)),
    el("footer", { className: "pie" }, ...pie),
  );
}

function formulario({ etiqueta, ejemplo, boton, maximo, obligatorio, alEnviar }) {
  const campo = el("input", {
    placeholder: ejemplo, maxLength: maximo, required: obligatorio,
    autocomplete: "off", ariaLabel: etiqueta, enterKeyHint: "done",
  });
  const enviar = el("button", { type: "submit" }, boton);
  return el("form", {
    onsubmit: (e) => {
      e.preventDefault();
      accion(enviar, () => alEnviar(campo.value));
    },
  }, campo, enviar);
}

function papeletas(nombres, { yo, decorativas } = {}) {
  return el("ul", { className: `papeletas${decorativas ? " decorativas" : ""}`, ariaHidden: decorativas },
    ...nombres.map((nombre) =>
      el("li", { className: "sombra" },
        el("div", { className: "papel" }, nombre + (nombre === yo ? " (tú)" : "")))));
}

function inicio(error) {
  pantalla({
    titulo: "Amigo invisible",
    subtitulo: error ?? "Crea un grupo, comparte el enlace y sortead. Sin cuentas.",
    contenido: [papeletas(["Ana", "Luis", "Marta", "Pablo"], { decorativas: true })],
    pie: [formulario({
      etiqueta: "Nombre del grupo", ejemplo: "Nombre del grupo (opcional)",
      boton: "Crear grupo", maximo: 40,
      alEnviar: async (nombre) => {
        const { id } = await api("", { nombre });
        location.assign(`/g/${id}`);
      },
    })],
  });
}

async function compartir() {
  const url = `${location.origin}/g/${id}`;
  if (navigator.share) {
    try { await navigator.share({ title: "Amigo invisible", url }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(url); avisar("Enlace copiado"); }
  catch { prompt("Copia este enlace:", url); }
}

function antesDelSorteo(grupo) {
  const n = grupo.personas.length;
  const faltan = grupo.minimo - n;
  const botonCompartir = el("button", { className: "secundario", onclick: compartir }, "Compartir enlace del grupo");

  const pie = grupo.yo
    ? [
      faltan > 0 && el("p", { className: "suave" },
        faltan === 1 ? "Falta 1 persona para poder sortear" : `Faltan ${faltan} personas para poder sortear`),
      el("button", {
        disabled: faltan > 0,
        onclick: (e) => {
          if (!confirm(`¿Sorteamos entre ${n} personas? Después ya no podrá entrar nadie.`)) return;
          accion(e.target, async () => { await api(`/${id}/sortear`, {}); await actualizar(); });
        },
      }, "Sortear"),
      botonCompartir,
      el("button", {
        className: "enlace",
        onclick: (e) => accion(e.target, async () => {
          await api(`/${id}/salir`, {});
          token = "";
          memoria.set("");
          await actualizar();
        }),
      }, "Quitar mi papeleta"),
    ]
    : [
      formulario({
        etiqueta: "Tu nombre", ejemplo: "Escribe tu nombre", boton: "Meter mi papeleta",
        maximo: 24, obligatorio: true,
        alEnviar: async (nombre) => {
          const datos = await api(`/${id}/unirse`, { nombre });
          token = datos.token;
          memoria.set(token);
          await actualizar();
        },
      }),
      botonCompartir,
    ];

  return {
    subtitulo: n === 0 ? "Todavía no hay nadie" : n === 1 ? "1 persona apuntada" : `${n} personas apuntadas`,
    contenido: [n ? papeletas(grupo.personas, { yo: grupo.yo }) : el("p", { className: "suave" }, "Mete tu papeleta y comparte el enlace")],
    pie,
  };
}

function despuesDelSorteo(grupo) {
  if (!grupo.regalaA) {
    return {
      subtitulo: "El sorteo ya está hecho",
      contenido: [
        el("p", { className: "suave" }, "Tu papeleta solo se ve desde el móvil y el navegador con el que te apuntaste."),
        papeletas(grupo.personas),
      ],
    };
  }

  // La imagen se prepara ya: el menú de compartir exige abrirse justo al tocar.
  const imagen = crearImagen({ grupo: grupo.nombre, yo: grupo.yo, regalaA: grupo.regalaA });

  const span = (clase, ...hijos) => el("span", { className: clase }, ...hijos);
  const nota = el("button", { className: "nota" },
    span("hoja",
      span("mitad sombra", span("papel", el("strong", {}, grupo.regalaA))),
      span("solapa",
        span("cara frente sombra", span("papel", span("suave", `${grupo.yo}, te ha tocado`))),
        span("cara dorso sombra", span("papel",
          span("para", "Para"),
          el("strong", {}, grupo.yo),
          span("tocar", "Toca para abrirla"))))));

  const pista = el("p", { className: "suave" });
  const boton = el("button");
  const pintar = () => {
    nota.classList.toggle("doblada", !abierta);
    nota.ariaLabel = abierta ? `Te ha tocado ${grupo.regalaA}. Toca para doblar` : "Desdoblar mi papeleta";
    pista.textContent = abierta ? "¡Que no te vea nadie!" : "";
    boton.textContent = abierta ? "Guardar en fotos" : "Desdoblar papeleta";
  };
  const alternar = () => { abierta = !abierta; pintar(); };
  nota.onclick = alternar;
  boton.onclick = () => (abierta ? guardarImagen(imagen, avisar) : alternar());
  pintar();

  return { subtitulo: "¡Sorteo hecho!", contenido: [nota, pista], pie: [boton] };
}

async function actualizar() {
  let grupo;
  try {
    grupo = await api(`/${id}`);
  } catch (e) {
    if (e.status === 404) return inicio("Ese grupo no existe o ha caducado. Puedes crear otro.");
    if (!pintado) pantalla({ titulo: "Amigo invisible", subtitulo: e.message });
    return;
  }

  // Solo se repinta si algo cambió, para no borrar lo que se está escribiendo.
  const huella = JSON.stringify(grupo);
  if (huella === pintado) return;
  pintado = huella;

  const escrito = app.querySelector("input")?.value;
  const teniaFoco = document.activeElement?.tagName === "INPUT";
  document.title = grupo.nombre ? `${grupo.nombre} · Amigo invisible` : "Amigo invisible";
  pantalla({
    titulo: grupo.nombre || "Amigo invisible",
    ...(grupo.sorteado ? despuesDelSorteo(grupo) : antesDelSorteo(grupo)),
  });
  const campo = app.querySelector("input");
  if (campo && escrito) campo.value = escrito;
  if (campo && teniaFoco) campo.focus();
}

if (id) {
  actualizar();
  setInterval(() => { if (!document.hidden) actualizar(); }, 4000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) actualizar(); });
} else {
  inicio(location.pathname === "/" ? undefined : "Ese enlace no es válido. Puedes crear un grupo nuevo.");
}
