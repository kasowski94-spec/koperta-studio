// Projekt ukryty w PNG: prywatny fragment "kpSt" (spakowany JSON). Obrazek wyglada zwyczajnie, a program odczyta z niego wszystko.
import { zlibSync, unzlibSync, strToU8, strFromU8 } from 'fflate';
const SIG = [137, 80, 78, 71, 13, 10, 26, 10], TYPE = 'kpSt';
let T = null;
function crc(a) {
  if (!T) { T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } }
  let c = 0xffffffff;
  for (const b of a) c = T[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export const isPng = (u8) => SIG.every((v, i) => u8[i] === v);
function* chunks(u8) {
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  for (let o = 8; o + 12 <= u8.length;) {
    const len = d.getUint32(o), type = String.fromCharCode(u8[o + 4], u8[o + 5], u8[o + 6], u8[o + 7]);
    if (o + 12 + len > u8.length) return;
    yield { o, len, type };
    o += 12 + len;
  }
}
export function embed(png, obj) {
  const data = zlibSync(strToU8(JSON.stringify(obj)), { level: 6 }), c = new Uint8Array(12 + data.length), d = new DataView(c.buffer);
  d.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) c[4 + i] = TYPE.charCodeAt(i);
  c.set(data, 8);
  d.setUint32(8 + data.length, crc(c.subarray(4, 8 + data.length)));
  const end = [...chunks(png)].find((x) => x.type === 'IEND').o, out = new Uint8Array(png.length + c.length);
  out.set(png.subarray(0, end)); out.set(c, end); out.set(png.subarray(end), end + c.length);
  return out;
}
export function extract(u8) {
  if (!isPng(u8)) return null;
  for (const x of chunks(u8)) if (x.type === TYPE) try { return JSON.parse(strFromU8(unzlibSync(u8.subarray(x.o + 8, x.o + 8 + x.len)))); } catch (e) { return null; }
  return null;
}
