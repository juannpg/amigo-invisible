import { test } from "node:test";
import assert from "node:assert/strict";
import { sortear } from "../src/sorteo.js";

test("cada persona regala a otra y todas reciben exactamente un regalo", () => {
  for (let n = 2; n <= 100; n++) {
    for (let vez = 0; vez < 50; vez++) {
      const reparto = sortear(n);
      assert.equal(new Set(reparto).size, n);
      reparto.forEach((destino, i) => assert.notEqual(destino, i));
    }
  }
});

test("con 4 personas salen los 9 repartos posibles", () => {
  const vistos = new Set();
  for (let i = 0; i < 2000; i++) vistos.add(sortear(4).join());
  assert.equal(vistos.size, 9);
});

test("no permite sortear a una sola persona", () => {
  assert.throws(() => sortear(1));
});
