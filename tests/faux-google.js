// Faux Google pour tester apps-script/Code.gs sans compte Google : un Sheet en mémoire qui imite
// les pièges du vrai (texte « 07/12/2026 » converti en date, « 23:59 » converti en heure, apostrophe = texte).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

// D = constructeur Date du script testé (un autre « monde » JavaScript : sinon « instanceof Date » y serait faux)
function valeurGoogle(x, D) {
  if (typeof x !== 'string') return x;
  if (x.startsWith("'")) return x.slice(1); // forcé en texte
  let m = x.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return new D(+m[3], +m[2] - 1, +m[1]);
  m = x.match(/^(\d{1,2}):(\d{2})$/);
  if (m) return new D(1899, 11, 30, +m[1], +m[2]);
  return x;
}

class Plage {
  constructor(f, r, c, nr, nc) { Object.assign(this, { f, r, c, nr, nc }); }
  getValues() {
    const o = [];
    for (let i = 0; i < this.nr; i++) { const l = []; for (let j = 0; j < this.nc; j++) { const v = (this.f.d[this.r - 1 + i] || [])[this.c - 1 + j]; l.push(v === undefined ? '' : v); } o.push(l); }
    return o;
  }
  setValues(v) {
    if (v.length !== this.nr || v.some(l => l.length !== this.nc)) throw new Error('setValues : dimensions fausses (' + v.length + 'x' + (v[0] || []).length + ' pour ' + this.nr + 'x' + this.nc + ')');
    v.forEach((l, i) => l.forEach((x, j) => this.f.poser(this.r + i, this.c + j, x))); return this;
  }
  getValue() { return this.getValues()[0][0]; }
  setValue(x) { this.f.poser(this.r, this.c, x); return this; }
  clearContent() { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.f.poser(this.r + i, this.c + j, ''); return this; }
  setFontWeight() { return this; } setNumberFormat() { return this; } setBackground() { return this; }
}
class Feuille {
  constructor(n, D) { this.n = n; this.d = []; this.D = D; }
  getName() { return this.n; }
  poser(r, c, x) { if (r < 1 || c < 1) throw new Error('cellule hors feuille'); while (this.d.length < r) this.d.push([]); const l = this.d[r - 1]; while (l.length < c) l.push(''); l[c - 1] = valeurGoogle(x, this.D); }
  getLastRow() { for (let i = this.d.length; i > 0; i--) if (this.d[i - 1].some(v => v !== '' && v != null)) return i; return 0; }
  getLastColumn() { return Math.max(0, ...this.d.map(l => { for (let j = l.length; j > 0; j--) if (l[j - 1] !== '' && l[j - 1] != null) return j; return 0; })); }
  getRange(r, c, nr, nc) { return new Plage(this, r, c, nr || 1, nc || 1); }
  getDataRange() { return new Plage(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  appendRow(a) { const r = this.getLastRow() + 1; a.forEach((x, j) => this.poser(r, j + 1, x)); return this; }
  setFrozenRows() { return this; }
}
class Classeur {
  constructor() { this.f = new Map(); this.D = Date; }
  getName() { return 'Suivi Noz Vinted (test)'; }
  getSheetByName(n) { return this.f.get(n) || null; }
  insertSheet(n) { if (this.f.has(n)) throw new Error('onglet existe déjà : ' + n); const f = new Feuille(n, this.D); this.f.set(n, f); return f; }
}

const pad = n => String(n).padStart(2, '0');
function formatDate(d, tz, f) {
  return f.replace("'h'", '\u0001').replace('yyyy', d.getFullYear()).replace('MM', pad(d.getMonth() + 1)).replace('dd', pad(d.getDate()))
    .replace('HH', pad(d.getHours())).replace('mm', pad(d.getMinutes())).replace('\u0001', 'h');
}

// Faux Drive : dossiers et fichiers en mémoire
function creerDrive() {
  let n = 0;
  const dossiers = new Map(), fichiers = new Map();
  const nouvelId = p => p + 'x' + String(++n).padStart(12, '0');
  const iter = l => { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; };
  const dossier = nom => {
    const d = { id: nouvelId('D'), nom, corbeille: false, getId() { return this.id; }, isTrashed() { return this.corbeille; }, getName() { return this.nom; },
      createFile(blob) { const f = { id: nouvelId('F'), nom: blob.nom, octets: blob.octets, parent: d, getId() { return this.id; }, getName() { return this.nom; }, getParents: () => iter([d]), getBlob() { return { getBytes: () => f.octets }; } }; fichiers.set(f.id, f); return f; } };
    dossiers.set(d.id, d); return d;
  };
  const DriveApp = {
    createFolder: nom => dossier(nom),
    getFolderById: id => { if (!dossiers.has(id)) throw new Error('introuvable'); return dossiers.get(id); },
    getFileById: id => { if (!fichiers.has(id)) throw new Error('introuvable'); return fichiers.get(id); },
    // fichier hors du dossier des photos, pour vérifier qu'il n'est jamais renvoyé
    _fichierAilleurs: () => dossier('Autre').createFile({ nom: 'secret.jpg', octets: [1, 2, 3] })
  };
  return { DriveApp, dossiers, fichiers };
}

function creerGoogle(fichierScript) {
  const classeur = new Classeur();
  const drive = creerDrive();
  const props = {};
  const journalLogs = [];
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => classeur },
    LockService: { getScriptLock: () => ({ waitLock() { }, releaseLock() { }, tryLock() { return true; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
    ContentService: { createTextOutput: s => ({ s, setMimeType() { return this; }, getContent() { return this.s; } }), MimeType: { JSON: 'application/json' } },
    Utilities: {
      getUuid: () => crypto.randomUUID(), formatDate,
      base64Decode: t => [...Buffer.from(t, 'base64')].map(x => x > 127 ? x - 256 : x),
      base64Encode: o => Buffer.from(o.map(x => x & 255)).toString('base64'),
      newBlob: (octets, type, nom) => ({ octets, type, nom })
    },
    DriveApp: drive.DriveApp,
    Session: { getScriptTimeZone: () => 'Europe/Paris' },
    Logger: { log: (...a) => journalLogs.push(a.join(' ')) },
    console
  };
  vm.createContext(ctx);
  classeur.D = vm.runInContext('Date', ctx);
  vm.runInContext(fs.readFileSync(fichierScript || path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8'), ctx, { filename: 'Code.gs' });
  const appel = corps => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(corps) } }).getContent());
  return { ctx, classeur, props, logs: journalLogs, appel, drive };
}

module.exports = { creerGoogle, valeurGoogle };
