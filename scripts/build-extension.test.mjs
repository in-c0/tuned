import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OUT, pack } from "./build-extension.mjs";

test("the extension people download is the one in extension/", () => {
  assert.ok(readFileSync(OUT).equals(pack()), "run: node scripts/build-extension.mjs");
});
test("it asks for storage only, and runs on YouTube and /feeds only", () => {
  const m = JSON.parse(readFileSync(new URL("../extension/manifest.json", import.meta.url)));
  assert.deepEqual(m.permissions, ["storage"]);
  assert.equal(m.host_permissions, undefined);
  assert.deepEqual(m.content_scripts.flatMap((c) => c.matches), ["https://www.youtube.com/*", "https://justtuned.com/feeds*", "https://www.justtuned.com/feeds*"]);
});
