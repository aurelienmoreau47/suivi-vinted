// Fabrique icone-180.png, icone-192.png et icone-512.png (même dessin que icone.svg) : node outils/fabriquer-icones.js
// Dessin calculé point par point (16 échantillons par pixel pour lisser les bords), sans outil externe.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const FOND = [0x1F, 0x4D, 0x45], ETIQ = [0xE3, 0x9B, 0x3A];
// Repère du dessin : 512 x 512, étiquette tournée de -45° autour du centre
const rot = (x, y) => { const c = Math.SQRT1_2; const dx = x - 256, dy = y - 256; return [256 + dx * c - dy * c, 256 + dx * c + dy * c]; }; // inverse de -45° = +45°
function dansPoly(x, y, p) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
  }
  return d;
}
const TAG = [[134, 196], [190, 140], [346, 140], [346, 372], [190, 372], [134, 316]];
function couleur(x, y, plein) {
  if (!plein) { // coins arrondis (rayon 96)
    const r = 96, cx = Math.min(Math.max(x, r), 512 - r), cy = Math.min(Math.max(y, r), 512 - r);
    if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) return null;
  }
  const [u, v] = rot(x, y);
  if (dansPoly(u, v, TAG)) {
    if ((u - 198) ** 2 + (v - 256) ** 2 <= 22 * 22) return FOND; // trou
    const qx = Math.min(Math.max(u, 244), 314);
    if ((u - qx) ** 2 + (v - 256) ** 2 <= 11 * 11) return FOND; // trait
    return ETIQ;
  }
  return FOND;
}
function png(taille, plein) {
  const S = 4, k = 512 / taille, lignes = [];
  for (let py = 0; py < taille; py++) {
    const l = Buffer.alloc(1 + taille * 4);
    for (let px = 0; px < taille; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const c = couleur((px + (sx + 0.5) / S) * k, (py + (sy + 0.5) / S) * k, plein);
        if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
      }
      const o = 1 + px * 4;
      if (a) { l[o] = Math.round(r / a); l[o + 1] = Math.round(g / a); l[o + 2] = Math.round(b / a); }
      l[o + 3] = Math.round(a / (S * S) * 255);
    }
    lignes.push(l);
  }
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = buf => { let c = -1; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const bloc = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]); const lg = Buffer.alloc(4); lg.writeUInt32BE(data.length); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(t)); return Buffer.concat([lg, t, cr]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(taille, 0); ihdr.writeUInt32BE(taille, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), bloc('IHDR', ihdr), bloc('IDAT', zlib.deflateSync(Buffer.concat(lignes))), bloc('IEND', Buffer.alloc(0))]);
}
const RACINE = path.join(__dirname, '..');
// 180 (iPhone) et 512 (Android, découpé en rond ou en goutte par le téléphone) : fond plein, sans coins transparents
fs.writeFileSync(path.join(RACINE, 'icone-180.png'), png(180, true));
fs.writeFileSync(path.join(RACINE, 'icone-192.png'), png(192, false));
fs.writeFileSync(path.join(RACINE, 'icone-512.png'), png(512, true));
console.log('icônes écrites');
