// Entero uniforme en [0, max) sin sesgo de módulo.
function aleatorio(max) {
  const limite = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limite);
  return buf[0] % max;
}

// Devuelve, para cada posición i, a quién regala i. Nadie se regala a sí mismo.
// Se barajan posiciones hasta que no queda ninguna en su sitio (~3 intentos de media),
// así todos los repartos válidos son igual de probables.
export function sortear(n) {
  if (n < 2) throw new Error("Hacen falta al menos 2 personas");
  const reparto = Array.from({ length: n }, (_, i) => i);
  do {
    for (let i = n - 1; i > 0; i--) {
      const j = aleatorio(i + 1);
      [reparto[i], reparto[j]] = [reparto[j], reparto[i]];
    }
  } while (reparto.some((destino, i) => destino === i));
  return reparto;
}
