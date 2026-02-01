#!/usr/bin/env node
/**
 * Creates public/tray-icon.png (22x22) - microphone icon for Mac menu bar.
 * Uses only Node built-ins (no deps).
 */
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const W = 22;
const H = 22;
const crc32 = (data) => {
  let c = 0xffffffff;
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let t = n;
    for (let k = 0; k < 8; k++) t = (t & 1) ? (0xedb88320 ^ (t >>> 1)) : (t >>> 1);
    table[n] = t >>> 0;
  }
  for (let i = 0; i < data.length; i++) {
    c = table[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
};

const writeU32 = (buf, offset, val) => {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
};

// Document/note icon: rectangle with folded corner. (x,y) in 0..size-1; margin and fold scale with size.
function isNote(size, x, y) {
  const m = Math.max(1, Math.floor(size / 11));
  const inRect = x >= m && x < size - m && y >= m && y < size - m;
  if (!inRect) return false;
  const foldTop = Math.floor(size * 0.36);
  const foldRight = Math.floor(size * 0.64);
  if (x >= foldRight && y <= foldTop) return false;
  const foldDiag = x >= size - m - (y / (foldTop + 1)) * (size * 0.2) && y <= foldTop + 1;
  if (foldDiag) return false;
  return true;
}

function makePng(pw, ph) {
  const raw = Buffer.alloc(ph * (1 + pw * 4));
  let off = 0;
  for (let y = 0; y < ph; y++) {
    raw[off++] = 0;
    for (let x = 0; x < pw; x++) {
      const on = isNote(pw, x, y);
      raw[off++] = 0;
      raw[off++] = 0;
      raw[off++] = 0;
      raw[off++] = on ? 0xff : 0x00;
    }
  }
  const deflated = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrData = Buffer.alloc(13);
  writeU32(ihdrData, 0, pw);
  writeU32(ihdrData, 4, ph);
  ihdrData[8] = 8;
  ihdrData[9] = 6;
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;
  const ihdrChunk = Buffer.concat([
    Buffer.from([0, 0, 0, 13]), Buffer.from('IHDR'), ihdrData,
    Buffer.alloc(4)
  ]);
  writeU32(ihdrChunk, 17, crc32(Buffer.concat([Buffer.from('IHDR'), ihdrData])));
  const idatChunk = Buffer.concat([
    Buffer.from([(deflated.length >>> 24) & 0xff, (deflated.length >>> 16) & 0xff, (deflated.length >>> 8) & 0xff, deflated.length & 0xff]),
    Buffer.from('IDAT'), deflated, Buffer.alloc(4)
  ]);
  writeU32(idatChunk, 8 + deflated.length, crc32(Buffer.concat([Buffer.from('IDAT'), deflated])));
  const iendChunk = Buffer.from([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

const outDir = path.join(__dirname, '..', 'public');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
const png22 = makePng(22, 22);
const png44 = makePng(44, 44);
fs.writeFileSync(path.join(outDir, 'tray-icon.png'), png22);
fs.writeFileSync(path.join(outDir, 'tray-iconTemplate.png'), png22);
fs.writeFileSync(path.join(outDir, 'tray-iconTemplate@2x.png'), png44);
console.log('Created public/tray-icon.png, tray-iconTemplate.png, tray-iconTemplate@2x.png');
