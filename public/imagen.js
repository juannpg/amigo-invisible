// Dibuja la papeleta en un canvas y la convierte en un PNG.
const ANCHO = 1080;
const ALTO = 1350;
const SISTEMA = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export async function crearImagen({ grupo, yo, regalaA }) {
  await document.fonts.load('600 100px "Caveat"').catch(() => {});

  const lienzo = Object.assign(document.createElement("canvas"), { width: ANCHO, height: ALTO });
  const c = lienzo.getContext("2d");
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, ANCHO, ALTO);

  c.save();
  c.translate(ANCHO / 2, ALTO / 2);
  c.rotate(-0.025);
  c.translate(-ANCHO / 2, -ALTO / 2);

  const x = 100, y = 150, w = 880, h = 1050, dientes = 14;
  c.beginPath();
  c.moveTo(x, y);
  for (let i = 1; i <= dientes; i++) c.lineTo(x + (w * i) / dientes, y + (i % 2 ? -14 : 4));
  for (let i = dientes; i >= 0; i--) c.lineTo(x + (w * i) / dientes, y + h + (i % 2 ? 14 : -4));
  c.closePath();
  c.shadowColor = "rgba(60,45,20,.18)";
  c.shadowBlur = 40;
  c.shadowOffsetY = 16;
  c.fillStyle = "#fffdf6";
  c.fill();
  c.shadowColor = "transparent";

  c.save();
  c.clip();
  c.fillStyle = "rgba(90,130,180,.12)";
  for (let linea = y + 90; linea < y + h; linea += 72) c.fillRect(x, linea, w, 3);
  c.restore();

  c.textAlign = "center";
  c.textBaseline = "middle";
  const texto = (t, altura, tam, color, fuente) => {
    const peso = fuente === "mano" ? 600 : 400;
    const familia = fuente === "mano" ? '"Caveat", cursive' : SISTEMA;
    // Reduce la letra hasta que el texto quepa en el papel.
    do c.font = `${peso} ${tam}px ${familia}`;
    while (c.measureText(t).width > w - 120 && (tam -= 4) > 20);
    c.fillStyle = color;
    c.fillText(t, ANCHO / 2, altura);
  };

  texto(grupo || "Amigo invisible", 330, 90, "#2f2b28", "mano");
  texto(`${yo}, te ha tocado`, 560, 46, "#8a837c");
  texto(regalaA, 730, 210, "#b4544a", "mano");
  texto("🎁", 950, 110, "#000");
  texto("Shhh… es un secreto", 1080, 56, "#8a837c", "mano");
  c.restore();

  const blob = await new Promise((ok) => lienzo.toBlob(ok, "image/png"));
  return new File([blob], "mi-papeleta.png", { type: "image/png" });
}

export async function guardarImagen(promesa, avisar) {
  const archivo = await promesa;
  const esMovil = navigator.maxTouchPoints > 0;

  if (esMovil && navigator.canShare?.({ files: [archivo] })) {
    avisar("Elige «Guardar imagen»");
    try { await navigator.share({ files: [archivo] }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }

  const url = URL.createObjectURL(archivo);
  if (esMovil) {
    // Navegadores sin compartir archivos (p. ej. dentro de otras apps).
    mostrar(url);
    return;
  }
  const a = Object.assign(document.createElement("a"), { href: url, download: archivo.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function mostrar(url) {
  const dialogo = document.createElement("dialog");
  const imagen = Object.assign(document.createElement("img"), { src: url, alt: "Tu papeleta" });
  const nota = Object.assign(document.createElement("p"), { textContent: "Mantén pulsada la imagen para guardarla" });
  const cerrar = Object.assign(document.createElement("button"), { textContent: "Cerrar", className: "secundario" });
  cerrar.onclick = () => dialogo.close();
  dialogo.onclose = () => { dialogo.remove(); URL.revokeObjectURL(url); };
  dialogo.append(imagen, nota, cerrar);
  document.body.append(dialogo);
  dialogo.showModal();
}
