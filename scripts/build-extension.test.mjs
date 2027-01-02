import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OUT, pack } from "./build-extension.mjs";

test("the extension people download is the one in extension/", () => {
  assert.ok(readFileSync(OUT).equals(pack()), "run: node scripts/build-extension.mjs");
});
test("the store copy holds the same files with manifest.json at the top", () => {
  const names = (zip) => [...zip.toString("latin1").matchAll(/PK\x01\x02[^]{24}([^]{2})[^]{16}/g)].map((m) => zip.toString("utf8", m.index + 46, m.index + 46 + m[1].charCodeAt(0)));
  const store = names(pack(""));
  assert.ok(store.includes("manifest.json"));
  assert.deepEqual(store.map((f) => `tuned-for-youtube/${f}`), names(pack()));
});
test("it asks for storage only, and runs on YouTube and our own two pages only", () => {
  const m = JSON.parse(readFileSync(new URL("../extension/manifest.json", import.meta.url)));
  assert.deepEqual(m.permissions, ["storage"]);
  assert.equal(m.host_permissions, undefined);
  assert.deepEqual(m.content_scripts.flatMap((c) => c.matches), ["https://www.youtube.com/*", "https://justtuned.com/", "https://justtuned.com/?*", "https://justtuned.com/feeds*", "https://www.justtuned.com/", "https://www.justtuned.com/?*", "https://www.justtuned.com/feeds*"]);
});
