// 建置時產生 PWA PNG 圖示（黑底酸性綠槓鈴）。
// 原因：Muse 的 push 通道只支援 UTF-8 文字檔，無法直接上傳二進位 PNG，
// 因此圖示改由程式在 build 時繪製，repo 只存這支腳本。
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(size, pixelAt) {
  const raw = Buffer.alloc(size * (1 + size * 3));
  for (let y = 0; y < size; y++) {
    const row = y * (1 + size * 3);
    raw[row] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixelAt(x, y);
      raw[row + 1 + x * 3] = r; raw[row + 2 + x * 3] = g; raw[row + 3 + x * 3] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const BG = [20, 20, 20];
const VOLT = [215, 255, 62];
// 以 512 座標系定義槓鈴：橫桿 + 兩側槓片
const RECTS = [
  [96, 238, 416, 274],
  [92, 164, 138, 348],
  [150, 190, 188, 322],
  [324, 190, 362, 322],
  [374, 164, 420, 348],
];
function iconPng(size) {
  const u = size / 512;
  return encodePng(size, (x, y) =>
    RECTS.some(([x0, y0, x1, y1]) => x >= x0 * u && x < x1 * u && y >= y0 * u && y < y1 * u)
      ? VOLT : BG);
}

mkdirSync('public', { recursive: true });
writeFileSync('public/icon-192.png', iconPng(192));
writeFileSync('public/icon-512.png', iconPng(512));
writeFileSync('public/apple-touch-icon.png', iconPng(180));
console.log('PWA icons generated');
