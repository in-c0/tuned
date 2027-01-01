// Packs extension/ into the file people download from /feeds. Stored, not compressed, with a fixed date,
// so the same source always gives the same bytes and build-extension.test.mjs can tell when it is stale.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
export const OUT = at("public/feeds-app/tuned-for-youtube.zip");
export function pack() {
  const parts = [], index = []; let offset = 0;
  const files = readdirSync(at("extension")).sort();
  for (const f of files) {
    const body = readFileSync(at(`extension/${f}`)), name = Buffer.from(`tuned-for-youtube/${f}`), meta = Buffer.alloc(26);
    meta.writeUInt16LE(20, 0); meta.writeUInt16LE(0x21, 8);
    meta.writeUInt32LE(crc32(body), 10); meta.writeUInt32LE(body.length, 14); meta.writeUInt32LE(body.length, 18); meta.writeUInt16LE(name.length, 22);
    parts.push(Buffer.from("PK\x03\x04", "latin1"), meta, name, body);
    const tail = Buffer.alloc(14); tail.writeUInt32LE(offset, 10);
    index.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), meta, tail, name);
    offset += 30 + name.length + body.length;
  }
  const dir = Buffer.concat(index), end = Buffer.alloc(18);
  end.writeUInt16LE(files.length, 4); end.writeUInt16LE(files.length, 6); end.writeUInt32LE(dir.length, 8); end.writeUInt32LE(offset, 12);
  return Buffer.concat([...parts, dir, Buffer.from("PK\x05\x06", "latin1"), end]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(OUT, pack());
