// Dos almacenes con la misma interfaz. `cambiar` solo escribe si nadie ha tocado
// el valor desde que se leyó: así dos personas a la vez no se pisan.

export function almacenMemoria() {
  const datos = new Map();
  return {
    async leer(clave) { return datos.get(clave) ?? null; },
    async crear(clave, valor) { datos.set(clave, valor); },
    async cambiar(clave, anterior, nuevo) {
      if (datos.get(clave) !== anterior) return false;
      datos.set(clave, nuevo);
      return true;
    },
  };
}

const SI_NO_HA_CAMBIADO = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')
return 1`;

const CADUCIDAD_S = 60 * 60 * 24 * 120; // los grupos se borran a los 120 días

// API REST de Upstash Redis: el comando viaja como un array JSON.
export function almacenRedis(url, token) {
  async function orden(...comando) {
    const respuesta = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(comando),
    });
    const datos = await respuesta.json();
    if (!respuesta.ok || datos.error) throw new Error(`Redis: ${datos.error ?? respuesta.status}`);
    return datos.result;
  }
  return {
    leer: (clave) => orden("GET", clave),
    crear: (clave, valor) => orden("SET", clave, valor, "EX", CADUCIDAD_S),
    cambiar: async (clave, anterior, nuevo) =>
      (await orden("EVAL", SI_NO_HA_CAMBIADO, 1, clave, anterior, nuevo)) === 1,
  };
}
