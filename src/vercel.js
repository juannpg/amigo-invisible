import { almacenMemoria, almacenRedis } from "./almacen.js";
import { crearApi } from "./api.js";

// Nombres de las variables según cómo se haya conectado Upstash a Vercel.
const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

const sinBaseDeDatos = () =>
  Response.json({ error: "Falta conectar la base de datos en Vercel" }, { status: 503 });

// En Vercel nunca se usa la memoria: cada función tendría su propia copia.
export const manejar =
  url && token ? crearApi(almacenRedis(url, token))
  : process.env.VERCEL ? sinBaseDeDatos
  : crearApi(almacenMemoria());

export default { fetch: manejar };
