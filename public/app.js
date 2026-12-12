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

// El enlace privado trae el token tras la almohadilla (no se envía al servidor).
const privado = location.hash.match(/^#yo=([a-f0-9-]{36})$/)?.[1];
if (privado) {
  memoria.set(privado);
  history.replaceState(null, "", location.pathname);
}
let token = privado ?? memoria.get() ?? "";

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

async function copiar(texto, mensaje) {
  try { await navigator.clipboard.writeText(texto); avisar(mensaje); }
  catch { prompt("Copia este enlace:", texto); }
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

function inicio(error) {
  app.replaceChildren(
    el("h1", {}, "Amigo invisible"),
    el("p", {}, error ?? "Crea un grupo, comparte el enlace y sortead. Sin cuentas."),
    formulario({
      etiqueta: "Nombre del grupo", ejemplo: "Nombre del grupo (opcional)",
      boton: "Crear grupo", maximo: 40,
      alEnviar: async (nombre) => {
        const { id } = await api("", { nombre });
        location.assign(`/g/${id}`);
      },
    }),
  );
}

async function compartir() {
  const url = `${location.origin}/g/${id}`;
  if (navigator.share) {
    try { await navigator.share({ title: "Amigo invisible", url }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  await copiar(url, "Enlace copiado");
}

function apuntados(grupo) {
  return el("ul", { className: "papeletas" }, ...grupo.personas.map((nombre) =>
    el("li", { className: "sombra" },
      el("div", { className: "papel" }, nombre + (nombre === grupo.yo ? " (tú)" : "")))));
}

function antesDelSorteo(grupo) {
  const n = grupo.personas.length;
  const faltan = grupo.minimo - n;
  const cuantos = n === 0 ? "Todavía no hay nadie" : n === 1 ? "1 persona apuntada" : `${n} personas apuntadas`;

  const sortear = el("button", {
    disabled: faltan > 0,
    onclick: (e) => {
      if (!confirm(`¿Sorteamos entre ${n} personas? Después ya no podrá entrar nadie.`)) return;
      accion(e.target, async () => { await api(`/${id}/sortear`, {}); await actualizar(); });
    },
  }, "Sortear");

  return [
    el("p", { className: "suave" }, cuantos),
    !grupo.yo && formulario({
      etiqueta: "Tu nombre", ejemplo: "Escribe tu nombre", boton: "Meter mi papeleta",
      maximo: 24, obligatorio: true,
      alEnviar: async (nombre) => {
        const datos = await api(`/${id}/unirse`, { nombre });
        token = datos.token;
        memoria.set(token);
        await actualizar();
      },
    }),
    apuntados(grupo),
    el("div", { className: "acciones" },
      grupo.yo && sortear,
      grupo.yo && faltan > 0 && el("p", { className: "suave" },
        faltan === 1 ? "Falta 1 persona para poder sortear" : `Faltan ${faltan} personas para poder sortear`),
      el("button", { className: "secundario", onclick: compartir }, "Compartir enlace del grupo"),
      grupo.yo && el("button", {
        className: "enlace",
        onclick: (e) => accion(e.target, async () => {
          await api(`/${id}/salir`, {});
          token = "";
          memoria.set("");
          await actualizar();
        }),
      }, "Quitar mi papeleta"),
    ),
  ];
}

function despuesDelSorteo(grupo) {
  if (!grupo.regalaA) {
    return [
      el("p", {}, "El sorteo ya está hecho."),
      el("p", { className: "suave" },
        "Para ver tu papeleta abre el enlace en el mismo móvil y navegador con el que te apuntaste, o usa tu enlace privado."),
      apuntados(grupo),
    ];
  }

  // La imagen se prepara ya: el menú de compartir exige abrirse justo al tocar.
  const imagen = crearImagen({ grupo: grupo.nombre, yo: grupo.yo, regalaA: grupo.regalaA });
  const guardar = el("button", { hidden: !abierta, onclick: () => guardarImagen(imagen, avisar) }, "Guardar en fotos");

  const papel = el("button", { className: "papel" });
  const pintarPapel = () => {
    papel.classList.toggle("doblada", !abierta);
    papel.replaceChildren(...(abierta
      ? [el("span", { className: "suave" }, `${grupo.yo}, te ha tocado`), el("strong", {}, grupo.regalaA)]
      : [el("strong", {}, grupo.yo), el("span", { className: "suave" }, "Toca para desdoblar tu papeleta")]));
    guardar.hidden = !abierta;
  };
  papel.onclick = () => {
    abierta = !abierta;
    pintarPapel();
    papel.classList.remove("abrir");
    void papel.offsetWidth; // reinicia la animación
    papel.classList.add("abrir");
  };
  pintarPapel();

  return [
    el("p", { className: "suave" }, "¡Sorteo hecho! Que no te vea nadie."),
    el("div", { className: "sombra resultado" }, papel),
    el("div", { className: "acciones" },
      guardar,
      el("button", {
        className: "enlace",
        onclick: () => copiar(`${location.origin}/g/${id}#yo=${token}`, "Enlace privado copiado. No lo compartas"),
      }, "Copiar mi enlace privado"),
    ),
  ];
}

async function actualizar() {
  let grupo;
  try {
    grupo = await api(`/${id}`);
  } catch (e) {
    if (e.status === 404) return inicio("Ese grupo no existe o ha caducado. Puedes crear otro.");
    if (!pintado) app.replaceChildren(el("p", {}, e.message));
    return;
  }

  // Solo se repinta si algo cambió, para no borrar lo que se está escribiendo.
  const huella = JSON.stringify(grupo);
  if (huella === pintado) return;
  pintado = huella;

  const escrito = app.querySelector("input")?.value;
  const teniaFoco = document.activeElement?.tagName === "INPUT";
  document.title = grupo.nombre ? `${grupo.nombre} · Amigo invisible` : "Amigo invisible";
  app.replaceChildren(
    el("h1", {}, grupo.nombre || "Amigo invisible"),
    ...(grupo.sorteado ? despuesDelSorteo(grupo) : antesDelSorteo(grupo)).filter(Boolean),
  );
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
