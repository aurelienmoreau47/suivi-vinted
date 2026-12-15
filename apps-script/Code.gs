/**
 * @OnlyCurrentDoc
 * Suivi Noz Vinted : reçoit les articles envoyés par l'appli et les range dans l'onglet « Articles »
 * (une ligne par article). Chaque changement est aussi noté dans « Journal », qui n'est jamais effacé.
 *
 * INSTALLATION : voir README.md (une seule fois, avec le compte propriétaire du Google Sheet).
 * Fonctions à lancer depuis l'éditeur, aucune n'efface quoi que ce soit :
 *   installer     crée les onglets qui manquent et la clé d'accès, puis affiche le lien d'installation
 *   afficherLien  réaffiche le lien d'installation (à ouvrir sur le téléphone, à ne partager avec personne)
 * Mise à jour du script : coller le nouveau Code.gs, enregistrer, puis Déployer > Gérer les déploiements >
 * crayon > Version « Nouvelle version » > Déployer. L'adresse /exec ne change pas.
 *
 * On peut corriger un article à la main dans l'onglet « Articles » : l'appli reprend la correction à sa
 * prochaine connexion. Ne pas toucher à la colonne « Id » ni à la colonne « Repère appli ».
 */

const VERSION = 'suivi-vinted 1';
const SITE = 'https://aurelienmoreau47.github.io/suivi-vinted/'; // adresse de l'appli en ligne, sert seulement à afficher le lien

const ONGLET_ARTICLES = 'Articles';
const ONGLET_JOURNAL = 'Journal';
// [nom dans l'appli, titre de la colonne dans le Sheet, genre]
// genre : t texte, s statut, n nombre, d date, c calcul (écrit par le script, jamais relu)
const COLONNES = [
  ['id', 'Id', 't'], ['nom', 'Article', 't'], ['marque', 'Marque', 't'], ['taille', 'Taille', 't'], ['statut', 'Statut', 's'],
  ['prixPaye', 'Prix payé', 'n'], ['prixVise', 'Prix visé', 'n'], ['prixVendu', 'Prix vendu', 'n'], ['frais', 'Frais', 'n'],
  ['achete', 'Acheté le', 'd'], ['poste', 'Mis en ligne le', 'd'], ['vendu', 'Vendu le', 'd'], ['envoye', 'Envoyé le', 'd'], ['termine', 'Argent reçu le', 'd'],
  ['note', 'Note', 't'],
  ['pv', 'Plus-value', 'c'], ['mult', 'Multiple', 'c'], ['jours', 'Jours pour vendre', 'c'],
  ['modifie', 'Repère appli (ne pas toucher)', 'n']
];
const STATUTS = { poster: 'À poster', ligne: 'En ligne', envoyer: 'À envoyer', envoye: 'Envoyé', termine: 'Terminé', supprime: 'Supprimé' };
const VENDUS = ['envoyer', 'envoye', 'termine'];
const ENTETE_JOURNAL = ['Reçu le', 'Changement', 'Id article', 'Article', 'Statut', 'Données'];

// ---------- appels de l'appli
function doGet() { return json({ ok: true, version: VERSION }); }

function doPost(e) {
  let q;
  try { q = JSON.parse(e.postData.contents); } catch (x) { return json({ ok: false, erreur: 'demande illisible' }); }
  const cle = PropertiesService.getScriptProperties().getProperty('CLE');
  if (!cle || !q || q.k !== cle) return json({ ok: false, erreur: 'cle' });
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    const recus = q.action === 'envoyer' ? sv_enregistrer(Array.isArray(q.ops) ? q.ops : []) : [];
    return json({ ok: true, version: VERSION, recus: recus, articles: sv_lireArticles() });
  } catch (x) {
    return json({ ok: false, erreur: String((x && x.message) || x) });
  } finally {
    verrou.releaseLock();
  }
}

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------- installation (depuis l'éditeur)
function installer() {
  sv_onglet(ONGLET_ARTICLES, COLONNES.map(c => c[1]));
  sv_onglet(ONGLET_JOURNAL, ENTETE_JOURNAL);
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('CLE')) p.setProperty('CLE', Utilities.getUuid().replace(/-/g, ''));
  afficherLien();
}

function afficherLien() {
  const cle = PropertiesService.getScriptProperties().getProperty('CLE');
  if (!cle) { Logger.log('Pas encore de clé : lancer d’abord « installer ».'); return; }
  Logger.log('Lien d’installation, à ouvrir sur ton téléphone et à ne partager avec personne :');
  Logger.log(SITE + '?k=' + cle);
}

// ---------- écriture
function sv_enregistrer(ops) {
  const f = sv_onglet(ONGLET_ARTICLES, COLONNES.map(c => c[1]));
  const j = sv_onglet(ONGLET_JOURNAL, ENTETE_JOURNAL);
  const idx = sv_index(f);
  if (idx.id == null || idx.modifie == null) throw new Error('colonnes Id ou Repère appli introuvables dans l’onglet Articles');
  const data = f.getDataRange().getValues();
  const ligneDe = {};
  for (let r = 1; r < data.length; r++) { const id = String(data[r][idx.id] || ''); if (id) ligneDe[id] = r + 1; }
  const recus = [];
  ops.forEach(o => {
    const a = o && o.a;
    if (!o || !o.op || !a || !a.id) return;
    const id = String(a.id);
    let r = ligneDe[id];
    if (r) {
      const avant = Number(f.getRange(r, idx.modifie + 1).getValue()) || 0;
      if (avant > (Number(a.modifie) || 0)) { recus.push(o.op); return; } // une version plus récente est déjà enregistrée
    } else {
      r = f.getLastRow() + 1;
      ligneDe[id] = r;
    }
    sv_ecrireLigne(f, r, idx, a);
    j.appendRow([new Date(), String(o.quoi || ''), "'" + id, "'" + String(a.nom || ''), STATUTS[a.statut] || String(a.statut || ''), "'" + JSON.stringify(a)]);
    recus.push(o.op);
  });
  return recus;
}

function sv_ecrireLigne(f, r, idx, a) {
  const nc = Math.max(f.getLastColumn(), COLONNES.length);
  const ligne = f.getRange(r, 1, 1, nc).getValues()[0]; // garde les colonnes ajoutées à la main
  const c = sv_calculs(a);
  COLONNES.forEach(col => {
    const k = col[0], genre = col[2];
    if (idx[k] == null) return;
    ligne[idx[k]] = sv_versSheet(genre === 'c' ? c[k] : a[k], genre);
  });
  f.getRange(r, 1, 1, nc).setValues([ligne]);
}

function sv_versSheet(v, genre) {
  if (v == null || v === '') return '';
  if (genre === 's') return STATUTS[v] || String(v);
  if (genre === 'n' || genre === 'c') { const n = Number(v); return isFinite(n) ? n : ''; }
  if (genre === 'd') {
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : '';
  }
  return "'" + String(v); // texte forcé : « 38 » ou « 08/12 » ne deviennent ni un nombre ni une date
}

function sv_calculs(a) {
  const vendu = VENDUS.indexOf(a.statut) >= 0 && a.prixVendu != null && a.prixVendu !== '';
  if (!vendu) return { pv: '', mult: '', jours: '' };
  const paye = Number(a.prixPaye) || 0, frais = Number(a.frais) || 0, pv = Number(a.prixVendu);
  return {
    pv: Math.round((pv - paye - frais) * 100) / 100,
    mult: paye > 0 ? Math.round(pv / paye * 100) / 100 : '',
    jours: a.poste && a.vendu ? Math.round((sv_jour(a.vendu) - sv_jour(a.poste)) / 864e5) : ''
  };
}
function sv_jour(iso) { const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; }

// ---------- lecture
function sv_lireArticles() {
  const f = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ONGLET_ARTICLES);
  if (!f || f.getLastRow() < 2) return [];
  const idx = sv_index(f);
  if (idx.id == null) return [];
  const inverse = {};
  Object.keys(STATUTS).forEach(k => { inverse[STATUTS[k]] = k; });
  const data = f.getDataRange().getValues();
  const out = [];
  for (let r = 1; r < data.length; r++) {
    const l = data[r];
    if (!String(l[idx.id] || '')) continue;
    const a = {};
    COLONNES.forEach(col => {
      const k = col[0], genre = col[2];
      if (genre === 'c' || idx[k] == null) return;
      a[k] = sv_depuisSheet(l[idx[k]], genre, inverse);
    });
    if (!a.statut) a.statut = 'poster';
    out.push(a);
  }
  return out;
}

function sv_depuisSheet(v, genre, inverse) {
  if (genre === 't') return v == null ? '' : String(v);
  if (v === '' || v == null) return null;
  if (genre === 's') { const s = String(v).trim(); return inverse[s] || (STATUTS[s] ? s : 'poster'); }
  if (genre === 'n') {
    if (typeof v === 'number') return v;
    const n = Number(String(v).replace(/\s|€/g, '').replace(',', '.'));
    return isFinite(n) ? n : null;
  }
  if (genre === 'd') {
    if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
    let m = String(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[1] + '-' + m[2] + '-' + m[3] : null;
  }
  return v;
}

// ---------- outils
function sv_onglet(nom, entete) {
  const c = SpreadsheetApp.getActiveSpreadsheet();
  let f = c.getSheetByName(nom);
  if (!f) f = c.insertSheet(nom);
  if (f.getLastRow() === 0) {
    f.getRange(1, 1, 1, entete.length).setValues([entete]).setFontWeight('bold');
    f.setFrozenRows(1);
  }
  return f;
}

function sv_index(f) {
  const titres = f.getRange(1, 1, 1, Math.max(f.getLastColumn(), 1)).getValues()[0].map(x => String(x).trim());
  const idx = {};
  COLONNES.forEach(col => { const i = titres.indexOf(col[1]); if (i >= 0) idx[col[0]] = i; });
  return idx;
}
