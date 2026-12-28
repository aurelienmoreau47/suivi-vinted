'use strict';
// Suivi Noz Vinted. Tout ce qui est saisi est gardé dans le téléphone tout de suite (ça marche sans réseau chez Noz),
// puis envoyé au Google Sheet dès que ça capte. Le Sheet répond « reçu » changement par changement.

const URL_SCRIPT_EN_LIGNE = 'https://script.google.com/macros/s/AKfycbzeQvWj5CJ8F9Aof4np8ku_PEFyjVRfp_LY_yP_-mBIgBFFEYKIpSvLljRdPd4NsfwQ/exec'; // adresse /exec du script Google (voir README)
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const URL_SCRIPT = LOCAL ? location.origin + '/exec' : URL_SCRIPT_EN_LIGNE;
const K_CLE = 'sv-cle', K_ETAT = 'sv-etat', K_COTE = 'sv-cote';
const JOURS_ALERTE = 30;
const ETAPES = ['poster', 'ligne', 'envoyer', 'envoye', 'termine'];
const NOMS = { poster: 'À poster', ligne: 'En ligne', envoyer: 'À envoyer', envoye: 'Envoyé', termine: 'Terminé' };
const DATE_DE = { poster: 'achete', ligne: 'poste', envoyer: 'vendu', envoye: 'envoye', termine: 'termine' }; // date d'entrée dans chaque étape
const QUAND = { achete: 'Acheté chez Noz', poste: 'Mis en ligne', vendu: 'Vendu', envoye: 'Colis envoyé', termine: 'Argent reçu' };
const BOUTON = { poster: 'Je l’ai mis en ligne', ligne: 'Vendu !', envoyer: 'Colis envoyé', envoye: 'Argent reçu' };
const VENDUS = ['envoyer', 'envoye', 'termine'];
const TAILLES = ['XS', 'S', 'M', 'L', 'XL'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
// Une icône par étape : étiquette, cintre, colis, camion, porte-monnaie
const svg = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const ICONES = {
  poster: svg('<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  ligne: svg('<path d="M12 7a2 2 0 1 0-2-2"/><path d="M12 7v1.5L2.8 15.2A1.5 1.5 0 0 0 3.7 18h16.6a1.5 1.5 0 0 0 .9-2.8L12 8.5"/>'),
  envoyer: svg('<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8M7.5 5.5l9 5"/>'),
  envoye: svg('<path d="M1 6h13v10H1zM14 10h4l3 3v3h-7z"/><circle cx="5.5" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/>'),
  termine: svg('<path d="M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-4a2 2 0 0 0 0 4h4v2a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6"/>')
};
// Annonce Vinted : champs dans l'ordre du formulaire Vinted (les autres que marque, taille et prix sont écrits depuis le PC).
// Bouton Copier seulement pour ce qui se tape dans Vinted ; le reste se choisit dans une liste.
const CHAMPS_ANNONCE = [['annTitre', 'Titre', 1], ['annDescription', 'Description', 1], ['annCategorie', 'Catégorie'], ['marque', 'Marque', 1], ['taille', 'Taille'],
  ['annEtat', 'État'], ['annCouleur', 'Couleur'], ['annMatiere', 'Matière'], ['prixVise', 'Prix', 1], ['annColis', 'Format du colis']];
const ICONE_PHOTO =svg('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>');
const ICONE_STRATEGIE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 8h6M9 12h6"/></svg>';
const icone = (s, taille) => '<span class="ico" style="background:color-mix(in srgb,' + couleur(s) + ' 16%,transparent);color:' + couleur(s) + (taille ? ';width:' + taille + 'px;height:' + taille + 'px' : '') + '">' + ICONES[s] + '</span>';
// Couleur de la pastille de marque : toujours la même pour une marque donnée
const TEINTES = ['#2A6A9E', '#7B4FA0', '#B4521E', '#2F7A4B', '#A03A5A', '#5F6E1F', '#3B5BA9', '#8A6A2B', '#1F7A7A', '#9E3B2F'];
const teinte = m => { let h = 0; for (const c of m.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TEINTES[h % TEINTES.length]; };

// ---------- stockage du téléphone
const lire = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };

function lireCle() {
  const u = new URL(location.href), k = u.searchParams.get('k');
  if (k) {
    ecrire(K_CLE, k);
    u.searchParams.delete('k');
    history.replaceState(null, '', u.pathname + u.search + u.hash); // la clé ne reste pas dans la barre d'adresse
    return k;
  }
  return lire(K_CLE, null);
}
let CLE = lireCle();
const ET = Object.assign({ articles: {}, file: [], photos: [], synchro: 0 }, lire(K_ETAT, {})); // photos : articles dont la photo attend d'être envoyée
const sauver = () => ecrire(K_ETAT, ET);
const V = { cote: lire(K_COTE, 'noz') === 'placard' ? 'placard' : 'noz', repli: {}, enCours: false, horsLigne: false, erreur: null, feuille: null, taille: '', dernierAjout: [], copies: {}, prenoms: {} };

// ---------- petits outils
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const aujourdhui = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const jourFR = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';
const jourCourt = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
const ecartJours = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const vide = x => x == null || x === '' || (typeof x === 'number' && isNaN(x));
function euros(x, signe) {
  if (vide(x)) return '–';
  const n = Math.round(Number(x) * 100) / 100;
  const t = Math.abs(n).toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
  return (n < 0 ? '−' : (signe && n > 0 ? '+' : '')) + t;
}
const fois = x => vide(x) ? '–' : '×' + (Math.round(x * 10) / 10).toLocaleString('fr-FR');
const classePV = x => vide(x) ? '' : (x >= 0 ? 'pos' : 'neg');
function nombre(s) {
  if (s == null) return null;
  const t = String(s).replace(/\s|€/g, '').replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}
const nouvelId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const couleur = s => 'var(--s-' + s + ')';
const pill = s => '<span class="pill" style="background:' + couleur(s) + '">' + esc(NOMS[s] || s) + '</span>';
const pluriel = (n, mot, motPl) => n + ' ' + (n > 1 ? (motPl || mot + 's') : mot);

// ---------- calculs
// Deux côtés jamais mélangés, ni dans les listes ni dans les chiffres : « noz » (acheté pour revendre) et « placard »
// (vêtements qu'on avait déjà). Un article est du placard si son prix payé est 0 ; une case vide reste côté Noz.
const estPlacard = a => !vide(a.prixPaye) && Number(a.prixPaye) === 0;
const coteDe = a => estPlacard(a) ? 'placard' : 'noz';
const actifs = () => Object.values(ET.articles).filter(a => a && a.statut !== 'supprime');
const duCote = () => actifs().filter(a => coteDe(a) === V.cote);
const quand = (a, k) => k === 'achete' && estPlacard(a) ? 'Ajouté' : QUAND[k];
function choisirCote(c) { if (V.cote !== c) { V.cote = c; ecrire(K_COTE, c); } }
const estVendu = a => VENDUS.includes(a.statut) && !vide(a.prixVendu);
function calc(a) {
  const v = estVendu(a);
  return {
    pv: v ? a.prixVendu - (a.prixPaye || 0) - (a.frais || 0) : null,
    mult: v && a.prixPaye > 0 ? a.prixVendu / a.prixPaye : null,
    multVise: !vide(a.prixVise) && a.prixPaye > 0 ? a.prixVise / a.prixPaye : null,
    jours: v && a.poste && a.vendu ? ecartJours(a.poste, a.vendu) : null,
    enLigne: a.statut === 'ligne' && a.poste ? ecartJours(a.poste, aujourdhui()) : null
  };
}
const enAlerte = a => { const j = calc(a).enLigne; return j != null && j > JOURS_ALERTE; };

// ---------- prix plancher et calendrier d'une annonce (marche à suivre V3 du 19/12/2026, voir strategie-vinted.md du Jarvis)
// Plancher fixe (26/12/2026) : ×1,7 du prix payé. Il ne dépend ni du prix affiché, ni de l'âge de l'annonce.
// Il ne change que si on choisit soi-même l'option A du menu de J21 (×1,3).
const PALIERS = [{ x: 1.7 }, { x: 1.3 }];
const GAIN_MINI = 4;
const MARGE = 0.9;          // une baisse ne laisse jamais moins de 10 % de marge au-dessus du plancher (prix affiché ≥ plancher ÷ 0,9)
const BAISSE = 0.9;         // chaque baisse publique : -10 %
const OFFRE_FAVORI = 0.88;  // offre privée au favori : -12 % du prix affiché
// « faits » : les étapes que tu as cochées, séparées par des virgules (fav, j7, j14, j21, A)
const aFait = (a, k) => String(a.faits || '').split(',').includes(k);
const ajouterFait = (a, k) => { const l = String(a.faits || '').split(',').filter(Boolean); if (!l.includes(k)) l.push(k); return l.join(','); };
const retirerFait = (a, k) => String(a.faits || '').split(',').filter(x => x && x !== k).join(',');
function prixPalier(a, k) {
  const paye = Number(a.prixPaye) || 0;
  return Math.max(Math.round(paye * PALIERS[k].x), Math.ceil(paye + GAIN_MINI));
}
const indexPalier = a => aFait(a, 'A') ? 1 : 0;
// Articles payés : plancher calculé sur le prix payé. Articles sans prix payé (objets de la maison) : le plancher noté dans l'annonce.
function plancherDuJour(a) {
  const paye = Number(a.prixPaye) || 0;
  if (paye <= 0) return vide(a.prixPlancher) ? null : { prix: Number(a.prixPlancher), k: null };
  const k = indexPalier(a);
  return { prix: prixPalier(a, k), k, x: PALIERS[k].x };
}
// Prix après une baisse de 10 %, sans passer sous plancher ÷ 0,9. null = plus de baisse possible.
function prixApresBaisse(a) {
  const cur = Number(a.prixVise);
  if (!(cur > 0)) return null;
  const p = plancherDuJour(a);
  const prix = Math.max(Math.round(cur * BAISSE), Math.ceil((p ? p.prix : 0) / MARGE));
  return prix < cur ? prix : null;
}
// Prix affiché de départ : plancher ÷ 0,8 (une offre à -20 % tombe sur le plancher)
function prixDepart(a) {
  const paye = Number(a.prixPaye) || 0;
  if (paye <= 0) return vide(a.prixPlancher) ? null : Math.round(a.prixPlancher / 0.8);
  return Math.round(prixPalier(a, 0) / 0.8);
}
// Offre privée au favori : -12 %, jamais sous le plancher ni au-dessus du prix affiché
function prixOffre(a) {
  const cur = Number(a.prixVise) || 0, p = plancherDuJour(a);
  return Math.min(cur, Math.max(Math.round(cur * OFFRE_FAVORI), p ? p.prix : 0));
}
// Les étapes d'une annonce en ligne, avec ce qu'il y a à faire et les boutons
function etapesAnnonce(a) {
  const j = calc(a).enLigne || 0, cur = a.prixVise, p = plancherDuJour(a), nv = prixApresBaisse(a);
  const offre = prixOffre(a);
  const baisse = (k, de, titre, deuxieme) => ({
    k, de, titre,
    fait: deuxieme ? '2e baisse faite' : 'Baisse faite',
    avenir: deuxieme ? '2e baisse de 10 %, si elle laisse de la marge' : 'baisse de 10 % si vues sans offre',
    todo: nv
      ? (deuxieme ? 'Si toujours pas de vente : ' : 'Si l’article a des vues mais aucune offre : ') + 'passe le prix de <b>' + euros(cur) + '</b> à <b>' + euros(nv) + '</b>. Vinted prévient les favoris tout seul.'
      : 'Le prix est déjà proche du plancher : une baisse ne laisserait plus de marge pour négocier. On ne baisse pas.',
    btns: nv ? [['Je l’ai baissé à ' + euros(nv), k, nv], ['Pas de baisse', k, '']] : [['D’accord', k, '']]
  });
  const placard = estPlacard(a);
  return [
    { k: 'pub', de: 0, titre: 'J0 · Publié', auto: true, fait: 'Message d’info envoyé au favori, sans pression' },
    { k: 'fav', de: 2, titre: 'J2-3 · Offre au favori', fait: 'Offre privée envoyée', avenir: 'une offre privée à ' + euros(offre) + ' (-12 %)',
      todo: 'Envoie une seule offre privée de <b>' + euros(offre) + '</b> (environ -12 %) à un favori, avec une phrase sur l’article. Pas de relance ensuite.',
      btns: [['Offre envoyée', 'fav', ''], ['Aucun favori', 'fav', '']] },
    baisse('j7', 7, 'J7 · Baisse de 10 %', false),
    baisse('j14', 14, 'J14 · 2e baisse de 10 %', true),
    { k: 'j21', de: 21, titre: 'J21 · Tu décides', fait: aFait(a, 'A') ? 'Option A choisie : plancher ×1,3 (' + euros(prixPalier(a, 1)) + ')' : 'Décision prise', avenir: placard ? 'baisser, republier, donner…' : 'menu de 6 options',
      todo: placard ? 'Sans vente après 3 semaines, choisis :<ul class="menu"><li>baisser jusqu’à ton prix mini</li><li>republier, une seule fois, 0 à 2 favoris</li><li>le mettre sur Leboncoin</li><li>le garder ou le donner</li></ul>' : 'Sans vente après 3 semaines, choisis une option :<ul class="menu"><li><b>A</b> baisser jusqu’au plancher ×1,3 (' + euros(prixPalier(a, 1)) + ')</li><li><b>B</b> republier, une seule fois, 0 à 2 favoris</li><li><b>C</b> lot avec un acheteur en cours</li><li><b>D</b> Boost payant, testé sur un seul article</li><li><b>E</b> Leboncoin</li><li><b>F</b> garder ou donner</li></ul>',
      btns: placard ? [['J’ai décidé', 'j21', '']] : [['Option A : plancher ×1,3', 'A', ''], ['J’ai choisi une autre option', 'j21', '']] }
  ];
}
// Ligne du temps de la fiche : ce qui est fait, ce qu'il y a à faire aujourd'hui, ce qui vient
function frisePrix(a) {
  const j = calc(a).enLigne || 0, E = etapesAnnonce(a);
  const estFait = s => s.auto || aFait(a, s.k) || (s.k === 'j21' && aFait(a, 'A'));
  // l'étape du jour : la dernière commencée, si elle n'est pas faite (une étape plus ancienne restée sans réponse devient « pas faite »)
  let ici = null;
  for (let n = E.length - 1; n >= 0; n--) { if (j < E[n].de) continue; if (!estFait(E[n])) ici = E[n]; break; }
  return '<div class="tl">' + E.map(s => {
    const etat = estFait(s) ? 'fait' : s === ici ? 'ici' : j >= s.de ? 'passe' : 'avenir';
    const point = etat === 'fait' ? '✓' : (s.de || '');
    let d;
    if (etat === 'fait') d = esc(s.fait) + (s.auto ? '' : ' <button class="annul" data-defait="' + esc(a.id) + '|' + s.k + '">annuler</button>');
    else if (etat === 'ici') d = '<div class="todo">' + s.todo + '</div>' + s.btns.map((b, n) => '<button class="btn' + (n ? ' sec' : ' acc') + '" data-fait="' + esc(a.id) + '|' + b[1] + '|' + b[2] + '">' + esc(b[0]) + '</button>').join('');
    else if (etat === 'passe') d = 'Pas faite';
    else d = 'dans ' + pluriel(s.de - j, 'jour') + ' : ' + s.avenir;
    return '<div class="et ' + etat + '"><span class="pt">' + point + '</span><div class="tt">' + (etat === 'ici' ? 'À faire · ' : '') + esc(s.titre) + '</div><div class="d">' + d + '</div></div>';
  }).join('') + '</div>';
}
function faireEtape(spec) {
  const [id, k, prix] = spec.split('|'), a = ET.articles[id];
  if (!a) return;
  const ch = { faits: ajouterFait(a, k) };
  if (prix !== '' && prix != null) ch.prixVise = Number(prix);
  changer(id, ch, 'étape ' + k);
  toast(prix ? 'Prix mis à ' + euros(Number(prix)) + ' ✓' : 'Noté ✓');
  rendre();
}
function defaireEtape(spec) {
  const [id, k] = spec.split('|'), a = ET.articles[id];
  if (!a) return;
  changer(id, { faits: retirerFait(a, k) }, 'étape annulée ' + k);
  toast('Étape remise à faire. Si le prix a changé, corrige-le avec « Modifier ».', 3500);
  rendre();
}
// Réponse à une offre trop basse : texte qui a fait vendre le Paul et l'Ellsworth (26/12/2026), ne pas le reformuler sans nouveau bilan
function messageContreOffre(a, prix) {
  const p = piece(a), etat = etatDit(a), compo = sansPoint(a.composition).toLowerCase().replace(/(\d)\s*%/g, '$1 %');
  const faits = [etat, compo ? 'en ' + compo : ''].filter(Boolean).join(', ');
  const argument = faits ? (p.f ? 'elle' : 'il') + ' est ' + faits + ', et c’est mon meilleur prix' : 'c’est mon meilleur prix';
  return 'Bonjour, j’ai bien vu ton offre. Je t’ai fait une contre-offre à ' + euros(prix) + ' : ' + argument + '. Si ça te va, je l’envoie rapidement.';
}
// ---------- messages à copier dans Vinted, remplis avec ce que l'appli sait de l'article (textes validés le 26/12/2026)
const PIECES = { pull: 'm', sweat: 'm', polo: 'm', gilet: 'm', cardigan: 'm', pantalon: 'm', jean: 'm', manteau: 'm', blouson: 'm',
  surchemise: 'f', chemise: 'f', salopette: 'f', robe: 'f', veste: 'f', jupe: 'f', combinaison: 'f', doudoune: 'f' };
// Même personne sur deux articles : rare et pareil pour tous, donc sur la page Stratégie et pas sur chaque fiche
const MESSAGE_LOT = 'Bonjour, je vois que deux de mes articles sont dans tes favoris. Si tu prends les deux, tu as 5 % de réduction et un seul envoi à payer. Dis-moi si ça t’intéresse !';
// Premier mot du titre : « pull », « surchemise »… pour accorder ce / cette, il / elle
function piece(a) {
  const mot = sansAccent(String(a.annTitre || a.nom || '')).split(/[^a-z]+/)[0];
  const f = PIECES[mot] === 'f';
  return PIECES[mot] ? { nom: mot, f, ce: f ? 'cette' : 'ce' } : { nom: 'article', f: false, ce: 'cet' };
}
const sansPoint = t => String(t || '').trim().replace(/[\s.,;]+$/, '');
const debutMin = t => t.charAt(0).toLowerCase() + t.slice(1);
const debutMaj = t => t.charAt(0).toUpperCase() + t.slice(1);
function etatDit(a) {
  const e = String(a.annEtat || '').trim().toLowerCase(), f = piece(a).f;
  if (!e) return '';
  if (e.startsWith('neuf')) return f ? e.replace('neuf', 'neuve') : e;
  return e === 'satisfaisant' ? 'en état satisfaisant' : 'en ' + e;
}
// La pièce en quelques mots : le début de la première ligne de l'annonce, sinon le type et la marque
function phrasePiece(a) {
  const p = piece(a), ligne = String(a.annDescription || '').split('\n')[0];
  const tete = sansPoint(ligne.split(/,?\s+(?:neuf|neuve)(?![a-zà-ÿ])/i)[0]);
  return (p.f ? 'une ' : 'un ') + (tete ? debutMin(tete) : [p.nom, a.marque].filter(Boolean).join(' '));
}
// Un détail de la pièce (col, logo, coupe), pris dans les puces de l'annonce : l'offre qui a vendu en citait un
function detailPiece(a) {
  const compo = sansPoint(a.composition).toLowerCase();
  const puce = String(a.annDescription || '').split('\n').filter(l => /^\s*-\s/.test(l)).map(l => sansPoint(l.replace(/^\s*-\s+/, '')))
    .find(l => !/^(taille|mesures|composition|\d+\s*%)|visible|t[aâ]che|effiloch|défaut/i.test(l) && l.toLowerCase() !== compo);
  return puce ? debutMin(puce.split(', ').slice(0, 2).join(', ')) : '';
}
const aNoter = a => sansPoint(a.defauts) ? ' À noter : ' + debutMin(sansPoint(a.defauts)) + '.' : '';
function messagesDe(a) {
  if (a.statut === 'envoyer') return [['vente', 'Après la vente', 'Bonjour, merci pour ton achat ! Je prépare ton colis et je le dépose dès que possible. Bonne journée !']];
  if (a.statut !== 'ligne') return [];
  const p = piece(a), prix = euros(prixOffre(a)), etat = etatDit(a), compo = sansPoint(a.composition).toLowerCase().replace(/(\d)\s*%/g, '$1 %');
  const m = lireMesures(a.mesures), mes = [['aisselles', m.aisselles], ['longueur', m.longueur]].filter(x => x[1]).map(x => x[0] + ' ' + x[1] + ' cm').join(', ');
  const faits = [etat, compo ? 'en ' + compo : '', a.taille ? (etat || compo ? '' : 'en ') + 'taille ' + a.taille + (mes ? ' (' + mes + ')' : '') : ''].filter(Boolean).join(', ');
  const phrase = phrasePiece(a);
  const suite = [compo ? (/ en /.test(phrase) ? compo : 'en ' + compo) : '', detailPiece(a), etat].filter(Boolean).join(', ');
  const court = [etat, compo ? 'en ' + compo : ''].filter(Boolean).join(', ');
  const l = [
    ['info', 'Nouveau favori', 'Bonjour, merci pour le favori ! ' + (faits ? debutMaj(p.ce) + ' ' + p.nom + ' est ' + faits + '.' : '') + aNoter(a) + ' Si tu as une question, je te réponds vite. Bonne continuation !']
  ];
  if (prixOffre(a) > 0) l.push(['offre', 'Offre au favori · ' + prix, 'Bonjour, merci d’avoir mis ' + p.ce + ' ' + p.nom + ' en favori ! C’est ' + phrase + (suite ? ', ' + suite : '') + '.' + aNoter(a) + ' Je te propose une offre privée à ' + prix + '. Bonne continuation !']);
  const mini = plancherDuJour(a);
  if (mini) {
    const bas = euros(Math.min(mini.prix, Number(a.prixVise) || mini.prix)); // jamais au-dessus du prix affiché
    l.push(['contre', 'Offre trop basse · ' + bas, messageContreOffre(a, Math.min(mini.prix, Number(a.prixVise) || mini.prix)), 'Une offre à ' + bas + ' ou plus : accepte. En dessous, fais une contre-offre à ' + bas + ' puis envoie ceci.']);
    l.push(['dernier', '« Ton dernier prix ? » · ' + bas, 'Bonjour, je peux te ' + (p.f ? 'la' : 'le') + ' faire à ' + bas + '.' + (court ? ' ' + (p.f ? 'Elle' : 'Il') + ' est ' + court + '.' : '') + ' Bonne continuation !']);
  }
  return l;
}
// Prénom tapé sur la fiche : « Bonjour Romain, ». Oublié dès qu'on quitte la fiche, pour ne pas le donner à un autre acheteur.
function avecPrenom(a, t) {
  const n = String(V.prenoms[a.id] || '').trim();
  return n ? t.replace(/^Bonjour,/, () => 'Bonjour ' + debutMaj(n) + ',') : t;
}
// Le texte exact d'un message, pour l'afficher et le copier
function texteMessage(a, k) {
  const x = messagesDe(a).find(y => y[0] === k);
  return x ? avecPrenom(a, x[2]).replace(/ (?=[€%!?])/g, '\u00a0') : ''; // jamais un « € » ou un « ! » seul à la ligne
}
function blocMessages(a) {
  const l = messagesDe(a);
  if (!l.length) return '';
  const champ = '<label class="f">Prénom <small>seulement si le pseudo le donne clairement</small><input data-prenom="' + esc(a.id) + '" value="' + esc(V.prenoms[a.id] || '') + '" autocomplete="off" autocapitalize="words"></label>';
  return repli(a, 'messages', 'Messages à copier', '', champ + l.map(([k, titre, , aide]) => '<div class="mess"><div class="bloc-t"><span class="cp-l">' + esc(titre) + '</span><button type="button" class="cop" data-message="' + esc(a.id) + '|' + k + '">Copier</button></div>'
    + (aide ? '<div class="sub">' + esc(aide) + '</div>' : '')
    + '<div class="msg" data-msg="' + esc(a.id) + '|' + k + '">' + esc(texteMessage(a, k)) + '</div></div>').join(''));
}
async function copierMessage(b) {
  const [id, k] = b.dataset.message.split('|'), a = ET.articles[id];
  const t = a && texteMessage(a, k);
  if (!t) return;
  if (!(await copier(t))) { toast('Copie impossible : appui long sur le texte', 3000); return; }
  b.textContent = 'Copié ✓'; b.classList.add('fait');
  toast('Message copié');
}
const moyenne = l => l.length ? l.reduce((s, x) => s + x, 0) / l.length : null;
const marquesConnues = () => [...new Set(actifs().map(a => (a.marque || '').trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'fr'));

// ---------- changements : gardés tout de suite, envoyés ensuite
function enregistrer(a, quoi) {
  a = Object.assign({}, a, { modifie: Date.now() });
  ET.articles[a.id] = a;
  ET.file.push({ op: nouvelId('o'), quoi: quoi, a: JSON.parse(JSON.stringify(a)) });
  sauver();
  synchro();
  return a;
}
function changer(id, ch, quoi) { return enregistrer(Object.assign({}, ET.articles[id], ch), quoi); }
function collerAnnonce(id, titre, description) {
  const ch = { annTitre: titre, annDescription: description, annPrete: titre || description ? aujourdhui() : '' };
  ET.articles[id] = Object.assign({}, ET.articles[id], ch);
  ET.file = ET.file.filter(x => !(x.annonce && x.a.id === id)); // seul le dernier texte compte
  ET.file.push({ op: nouvelId('o'), quoi: 'annonce collée', a: { id }, annonce: ch });
  sauver();
  synchro();
}

let minuterie = null;
async function synchro() {
  if (V.enCours) { V.aRefaire = true; rendreSync(); return; } // un changement arrivé pendant l'envoi part juste après
  if (!URL_SCRIPT || !CLE) { rendreSync(); return; }
  V.aRefaire = false;
  V.enCours = true; rendreSync();
  let encore = false;
  try {
    // Photos d'abord (3 au plus par tour) : chacune devient ensuite un changement « photo » de l'article
    let photosParties = 0;
    for (const id of ET.photos.slice(0, 3)) {
      const a = ET.articles[id], p = await photoLire(id).catch(() => null);
      if (!a || !p || a.statut === 'supprime') { ET.photos = ET.photos.filter(x => x !== id); sauver(); continue; }
      const o = await appeler({ k: CLE, action: 'photo', id, nom: a.nom, image: p.img });
      if (!o.photo) throw new Error('Photos pas encore reçues par le Sheet : son programme doit être mis à jour.'); // ancien programme : la photo reste en attente
      await photoEcrire(id, Object.assign(p, { drive: o.photo }));
      ET.photos = ET.photos.filter(x => x !== id);
      const b = Object.assign({}, ET.articles[id], { photo: o.photo, modifie: Date.now() });
      ET.articles[id] = b;
      ET.file.push({ op: nouvelId('o'), quoi: 'photo', a: JSON.parse(JSON.stringify(b)) });
      sauver(); photosParties++;
    }
    const envoi = ET.file.filter(x => !x.annonce).slice(0, 40);
    let o = await appeler({ k: CLE, action: 'envoyer', ops: envoi });
    const recus = new Set(o.recus || []);
    ET.file = ET.file.filter(x => !recus.has(x.op));
    // Titre et description collés sur le téléphone : un envoi ordinaire ne les écrit pas, ils passent par « annonce »,
    // une fois que l'article est bien dans le Sheet
    for (const op of ET.file.filter(x => x.annonce)) {
      if (ET.file.some(y => !y.annonce && y.a.id === op.a.id)) continue;
      o = await appeler({ k: CLE, action: 'annonce', id: op.a.id, annonce: op.annonce });
      ET.file = ET.file.filter(x => x.op !== op.op);
      sauver();
    }
    // Le Sheet fait foi, sauf pour les articles qui ont encore un changement à envoyer
    const attente = new Set(ET.file.map(x => x.a.id));
    const neuf = {};
    (o.articles || []).forEach(a => { neuf[a.id] = attente.has(a.id) && ET.articles[a.id] ? ET.articles[a.id] : a; });
    attente.forEach(id => { if (!neuf[id] && ET.articles[id]) neuf[id] = ET.articles[id]; });
    ET.articles = neuf; ET.synchro = Date.now();
    V.horsLigne = false; V.erreur = null;
    sauver();
    encore = (ET.file.length > 0 && recus.size > 0) || (ET.photos.length > 0 && photosParties > 0);
  } catch (e) {
    V.horsLigne = !navigator.onLine || e.name === 'AbortError' || e instanceof TypeError;
    V.erreur = V.horsLigne ? null : String(e.message || e);
  }
  V.enCours = false;
  rendreSync();
  if (!V.feuille && ['accueil', 'liste', 'strategie', 'fiche'].includes(route().ecran)) rendre(); // jamais pendant une saisie
  if (encore || V.aRefaire) synchro();
}
// Un appel au programme du Sheet ; une erreur s'il ne répond pas « ok »
async function appeler(corps) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 30000);
  try {
    const r = await fetch(URL_SCRIPT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corps), signal: ctl.signal });
    const o = await r.json();
    V.cleRefusee = o.erreur === 'cle';
    if (!o.ok) throw new Error(o.erreur === 'cle' ? 'Lien refusé par le Sheet : rouvre ton lien d’installation.' : (o.erreur || 'réponse inattendue'));
    return o;
  } finally { clearTimeout(t); }
}
function relancer() { clearInterval(minuterie); minuterie = setInterval(() => { if (ET.file.length || ET.photos.length) synchro(); }, 30000); }

function rendreSync() {
  const b = $('#sync'), n = ET.file.length + ET.photos.length;
  b.classList.toggle('att', n > 0 || !!V.erreur);
  if (!URL_SCRIPT) b.textContent = 'Essai, pas relié';
  else if (!CLE) b.textContent = 'Lien manquant';
  else if (V.enCours) b.textContent = 'Envoi…';
  else if (V.erreur) b.textContent = 'Problème d’envoi';
  else if (n) b.textContent = attenteTexte() + ' à envoyer';
  else b.textContent = 'Tout est envoyé ✓';
}
const attenteTexte = () => [ET.file.length ? pluriel(ET.file.length, 'changement') : '', ET.photos.length ? pluriel(ET.photos.length, 'photo') : ''].filter(Boolean).join(' et ');
function expliquerSync() {
  const n = ET.file.length + ET.photos.length;
  let t;
  if (!URL_SCRIPT) t = 'Version d’essai : les articles restent dans ce téléphone, rien ne part dans un Google Sheet.';
  else if (!CLE || V.cleRefusee) return ouvrirFeuille('cle');
  else if (V.erreur) t = V.erreur;
  else if (n) t = (V.horsLigne ? 'Pas de réseau : ' : '') + attenteTexte() + ' gardé' + (n > 1 ? 's' : '') + ' dans le téléphone, envoi automatique dès que ça capte.';
  else t = 'Tout est dans le Google Sheet' + (ET.synchro ? ' (dernier envoi à ' + new Date(ET.synchro).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + ')' : '') + '.';
  toast(t, 4000);
  if (URL_SCRIPT && CLE) synchro();
}

// ---------- photos : réduites dans le téléphone, gardées dans sa mémoire (IndexedDB), envoyées au Drive dès que ça capte
// Chaque photo est gardée en deux tailles : img (1000 px, pour la fiche) et mini (160 px, pour la liste).
const PH = { db: null, mini: {}, demande: {}, chaine: Promise.resolve() };
function base(mode, fn) {
  const ouvrir = PH.db || (PH.db = new Promise((ok, ko) => {
    const r = indexedDB.open('suivi-vinted', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  }));
  return ouvrir.then(db => new Promise((ok, ko) => {
    const t = db.transaction('photos', mode), q = fn(t.objectStore('photos'));
    t.oncomplete = () => ok(q && q.result); t.onerror = () => ko(t.error);
  }));
}
const photoLire = id => base('readonly', s => s.get(id));
const photoEcrire = (id, v) => base('readwrite', s => s.put(v, id));
const aPhoto = a => !!(a && (a.photo || ET.photos.includes(a.id)));

// Réduit une image (fichier ou adresse) à « max » pixels de côté, en jpeg
async function reduire(source, max, qualite) {
  const url = typeof source === 'string' ? source : URL.createObjectURL(source);
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('image illisible')); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', qualite);
  } finally { if (typeof source !== 'string') URL.revokeObjectURL(url); }
}
async function preparerPhoto(fichier) {
  const img = await reduire(fichier, 1000, 0.75);
  return { img, mini: await reduire(img, 160, 0.7), drive: null };
}
async function poserPhoto(id, p) {
  await photoEcrire(id, p);
  PH.mini[id] = p.mini;
  if (!ET.photos.includes(id)) ET.photos.push(id);
  sauver();
  synchro();
}

// Photo d'un article : d'abord la mémoire du téléphone, sinon redemandée au Drive (une à la fois)
async function photoDe(id, grande) {
  if (!grande && PH.mini[id]) return PH.mini[id];
  const p = (await photoLire(id).catch(() => null)) || (await telecharger(id));
  if (!p) return null;
  PH.mini[id] = p.mini;
  return grande ? p.img : p.mini;
}
// Une seule demande par photo, même si l'écran se redessine entre-temps ; à nouveau possible après un échec
function telecharger(id) {
  const a = ET.articles[id];
  if (!a || !a.photo || !URL_SCRIPT || !CLE) return Promise.resolve(null);
  const f = a.photo;
  if (!PH.demande[f]) {
    PH.demande[f] = PH.chaine = PH.chaine.then(async () => {
      const o = await appeler({ k: CLE, action: 'image', photo: f });
      const q = { img: o.image, mini: await reduire(o.image, 160, 0.7), drive: f };
      await photoEcrire(id, q);
      return q;
    }).catch(() => { delete PH.demande[f]; return null; });
  }
  return PH.demande[f];
}
function afficherPhotos() {
  document.querySelectorAll('img[data-ph]').forEach(async el => {
    const src = await photoDe(el.dataset.ph, el.hasAttribute('data-grande'));
    if (src && el.isConnected) { el.src = src; el.parentNode.classList.add('ok'); }
  });
}

// Prise de photo : un seul champ caché, « cible » = l'écran d'ajout ou l'id d'un article
let cible = null;
function prendrePhoto(c) { cible = c; const i = $('#prise'); i.value = ''; i.click(); }
async function photoChoisie(fichier) {
  if (!fichier) return;
  const c = cible;
  try {
    const p = await preparerPhoto(fichier);
    if (c === 'ajout') { V.photoAjout = p; montrerPhotoAjout(); }
    else if (ET.articles[c]) { await poserPhoto(c, p); toast('Photo ajoutée ✓'); if (!V.feuille) rendre(); }
  } catch (e) { toast('Photo illisible, réessaie', 3000); }
}

// ---------- navigation (le bouton retour d'Android marche)
function route() {
  const h = decodeURIComponent(location.hash.slice(1)), [e, x] = h.split('/');
  if (e === 'fiche' && x && ET.articles[x]) return { ecran: 'fiche', id: x };
  if (e === 'liste') return { ecran: 'liste', filtre: ETAPES.includes(x) || x === 'alerte' ? x : 'tous' };
  if (e === 'ajout' || e === 'strategie') return { ecran: e };
  return { ecran: 'accueil' };
}
const aller = h => { if (location.hash !== h) location.hash = h; else rendre(); };

function rendre() {
  const r = route();
  const ecrans = { accueil: ecranAccueil, liste: ecranListe, ajout: ecranAjout, strategie: ecranStrategie, fiche: ecranFiche };
  if (r.ecran === 'fiche') choisirCote(coteDe(ET.articles[r.id])); // la fiche ouvre le bon côté
  if (r.ecran === 'strategie') choisirCote('noz');                 // la stratégie ne concerne que l'achat-revente
  const pl = V.cote === 'placard';
  document.documentElement.classList.toggle('placard', pl);
  $('meta[name=theme-color]').content = pl ? '#5A3A63' : '#1F4D45';
  const titres = { accueil: pl ? 'Placard' : 'Achat-revente', liste: pl ? 'Articles du placard' : 'Articles Noz', ajout: pl ? 'Ajout au placard' : 'Ajout chez Noz', strategie: 'Ma stratégie', fiche: 'Article' };
  $('#titre').textContent = r.ecran === 'fiche' ? ET.articles[r.id].nom || 'Article' : titres[r.ecran];
  $('#retour').hidden = !['fiche', 'strategie'].includes(r.ecran);
  document.querySelectorAll('#nav [data-n]').forEach(b => b.classList.toggle('on', b.dataset.n === r.ecran));
  const arrivee = r.ecran !== V.ecran; // animations seulement en arrivant sur l'écran, pas après un envoi au Sheet
  V.ecran = r.ecran;
  const app = $('#app');
  app.innerHTML = (['accueil', 'liste', 'ajout'].includes(r.ecran) ? choixCote() : '') + ecrans[r.ecran](r);
  app.classList.toggle('anim', arrivee);
  if (arrivee && r.ecran === 'accueil') defiler(app);
  if (r.ecran === 'ajout') brancherAjout();
  afficherPhotos();
  rendreSync();
}

// Le bouton à deux positions en haut de l'accueil, de la liste et de l'ajout
function choixCote() {
  const b = (c, t) => '<button type="button" data-cote="' + c + '" class="' + (V.cote === c ? 'on' : '') + '" aria-pressed="' + (V.cote === c) + '">' + t + '</button>';
  return '<div class="cotes">' + b('noz', 'Achat-revente Noz') + b('placard', 'Placard') + '</div>';
}

// ---------- écran Accueil
function ecranAccueil() {
  const l = duCote(), par = {}, pl = V.cote === 'placard';
  ETAPES.forEach(s => { par[s] = l.filter(a => a.statut === s); });
  const vendus = l.filter(estVendu);
  const mois = aujourdhui().slice(0, 7);
  const duMois = vendus.filter(a => (a.vendu || '').slice(0, 7) === mois);
  const somme = arr => arr.reduce((s, a) => s + calc(a).pv, 0);
  const stock = par.poster.concat(par.ligne);
  const immo = stock.reduce((s, a) => s + (a.prixPaye || 0), 0);
  const alertes = par.ligne.filter(enAlerte);
  const aRecevoir = par.envoyer.concat(par.envoye).reduce((s, a) => s + (a.prixVendu || 0), 0);
  const multMoy = moyenne(duMois.map(a => calc(a).mult).filter(x => x != null));
  const premier = l.map(a => a.achete).filter(Boolean).sort()[0];

  const relier = URL_SCRIPT && (!CLE || V.cleRefusee) ? '<div class="card"><b>' + (V.cleRefusee ? 'Lien refusé par ton Google Sheet.' : 'Appli pas encore reliée à ton Google Sheet.') + '</b><p class="sub" style="margin:4px 0 10px">Colle une fois ton lien d’installation (celui qui finit par ?k=…).</p><button class="btn acc" data-cle>Coller mon lien</button></div>' : '';
  if (!l.length && pl) return relier + '<div class="card vide"><p><b>Rien dans le placard pour l’instant.</b></p><p>Ajoute ici les vêtements que vous aviez déjà et que vous vendez.</p><button class="btn acc" data-go="#ajout">Ajouter un vêtement</button></div>';
  if (!l.length) return relier + '<div class="card vide"><p><b>Aucun article pour l’instant.</b></p><p>Chez Noz, appuie sur « Ajouter » : le nom, la taille et le prix payé suffisent.</p><button class="btn acc" data-go="#ajout">Ajouter un premier article</button></div>';

  const pvMois = somme(duMois);
  const tuile = s => '<button class="tile' + ((s === 'envoyer' || s === 'poster') && par[s].length ? ' chaud' : '') + '" data-go="#liste/' + s + '">'
    + '<span class="haut"><span class="n">' + cpt(par[s].length) + '</span>' + icone(s, 30) + '</span><span class="l">' + NOMS[s] + '</span></button>';
  return relier
    + '<div class="hero"><div class="k">' + (pl ? 'Gagné en ' : 'Plus-value de ') + MOIS[new Date().getMonth()] + '</div>'
    + '<div class="v' + (pvMois < 0 ? ' neg' : '') + '">' + cpt(pvMois, pl ? 'e' : 'es') + '</div>'
    + '<div class="s">' + (duMois.length ? pluriel(duMois.length, 'vente') + (pl ? '' : ' · multiple moyen ' + fois(multMoy)) : 'Pas encore de vente ce mois-ci') + '</div>'
    + graphique6Mois(vendus) + '</div>'
    + '<div class="grid5">' + ETAPES.map(tuile).join('')
    + '<button class="tile tous" data-go="#liste/tous"><span class="n">' + cpt(l.length) + '</span><span class="l">Tous les articles</span></button></div>'
    + (alertes.length ? '<button class="alerte" data-go="#liste/alerte">⚠<span>' + pluriel(alertes.length, 'article') + ' en ligne depuis plus de ' + JOURS_ALERTE + ' jours</span>›</button>' : '')
    + '<div class="duo"><div class="card"><div class="k-l">' + (pl ? 'Gagné en tout' : 'Plus-value totale') + '</div><div class="big ' + classePV(vendus.length ? somme(vendus) : null) + '" style="font-size:24px">' + cpt(somme(vendus), pl ? 'e' : 'es') + '</div>'
    + '<div class="sub">' + pluriel(vendus.length, 'vente') + (premier ? ' depuis le ' + jourCourt(premier) : '') + '</div></div>'
    + (pl ? '<div class="card"><div class="k-l">En vente</div><div class="big" style="font-size:24px">' + cpt(par.ligne.reduce((s, a) => s + (Number(a.prixVise) || 0), 0), 'e') + '</div>'
      + '<div class="sub">prix affichés de ' + pluriel(par.ligne.length, 'article') + ' en ligne</div></div></div>'
    : '<div class="card"><div class="k-l">Argent immobilisé</div><div class="big" style="font-size:24px">' + cpt(immo, 'e') + '</div>'
    + '<div class="sub">dans ' + pluriel(stock.length, 'article') + ' pas encore vendu' + (stock.length > 1 ? 's' : '') + '</div></div></div>')
    + (aRecevoir ? '<div class="sub" style="text-align:center">' + euros(aRecevoir) + ' de ventes pas encore reçues sur ton porte-monnaie Vinted</div>' : '')
    + (pl ? '' : '<button class="vers" data-go="#strategie">' + ICONE_STRATEGIE + '<span>Ma stratégie<small>Prix, offres, baisses : les règles à suivre</small></span>›</button>');
}

// Plus-value des 6 derniers mois, par mois de vente (le mois en cours en orange)
function graphique6Mois(vendus) {
  const now = new Date(), mois = [];
  for (let k = 5; k >= 0; k--) {
    const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
    const cle = d.getFullYear() + '-' + p2(d.getMonth() + 1);
    const l = vendus.filter(a => (a.vendu || '').slice(0, 7) === cle);
    mois.push({ m: MOIS_COURT[d.getMonth()], n: l.length, v: l.reduce((s, a) => s + calc(a).pv, 0) });
  }
  const H = 62, hautMax = Math.max(0, ...mois.map(x => x.v)), basMax = Math.max(0, ...mois.map(x => -x.v));
  const tot = hautMax + basMax || 1, hH = hautMax + basMax ? Math.round(H * hautMax / tot) : H, hB = H - hH;
  return '<div class="barres" role="img" aria-label="Plus-value des 6 derniers mois">' + mois.map((x, k) => {
    const h = x.v > 0 ? Math.max(3, Math.round(H * x.v / tot)) : 0, b = x.v < 0 ? Math.max(3, Math.round(H * -x.v / tot)) : 0;
    return '<div class="barre' + (k === 5 ? ' ce' : '') + '"><span class="x">' + (x.n ? euros(Math.round(x.v), true) : '') + '</span>'
      + '<div class="zone"><div class="h" style="height:' + hH + 'px">' + (h ? '<i style="height:' + h + 'px"></i>' : '') + '</div>'
      + '<div class="b" style="height:' + hB + 'px">' + (b ? '<i style="height:' + b + 'px"></i>' : '') + '</div></div>'
      + '<span class="m">' + x.m + '</span></div>';
  }).join('') + '</div>';
}

// Chiffres qui défilent : le texte final est déjà écrit, l'animation part de zéro
const FORMATS = { n: x => String(Math.round(x)), e: x => euros(x), es: x => euros(x, true) };
const cpt = (x, f) => '<span data-cpt="' + (x || 0) + '" data-f="' + (f || 'n') + '">' + FORMATS[f || 'n'](x || 0) + '</span>';
function defiler(zone) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const els = [...zone.querySelectorAll('[data-cpt]')].filter(e => Number(e.dataset.cpt));
  if (!els.length) return;
  const t0 = performance.now(), duree = 750;
  const pas = t => {
    const p = Math.min(1, (t - t0) / duree), e = 1 - Math.pow(1 - p, 3);
    els.forEach(el => { const v = Number(el.dataset.cpt), f = FORMATS[el.dataset.f]; el.textContent = p < 1 ? f(el.dataset.f === 'n' ? v * e : Math.round(v * e)) : f(v); });
    if (p < 1) requestAnimationFrame(pas);
  };
  els.forEach(el => { el.textContent = FORMATS[el.dataset.f](0); });
  requestAnimationFrame(pas);
}

// ---------- écran Liste
function ecranListe(r) {
  const l = duCote(), f = r.filtre;
  const compte = s => l.filter(a => a.statut === s).length;
  let choix = f === 'tous' ? l : f === 'alerte' ? l.filter(enAlerte) : l.filter(a => a.statut === f);
  if (f === 'ligne' || f === 'alerte') choix.sort((a, b) => (a.poste || '9').localeCompare(b.poste || '9')); // les plus anciens en haut
  else choix.sort((a, b) => (b.modifie || 0) - (a.modifie || 0));
  const chips = [['tous', 'Tous ' + l.length]].concat(ETAPES.map(s => [s, NOMS[s] + ' ' + compte(s)]));
  if (l.some(enAlerte)) chips.splice(3, 0, ['alerte', '⚠ +' + JOURS_ALERTE + ' j']);
  return '<div class="chips">' + chips.map(c => '<button class="chip' + (c[0] === f ? ' on' : '') + '" data-rep="#liste/' + c[0] + '">' + esc(c[1]) + '</button>').join('') + '</div>'
    + (choix.length ? '<div class="liste">' + choix.map(ligneArticle).join('') + '</div>' : '<div class="vide">Aucun article ici.</div>');
}
function ligneArticle(a) {
  const c = calc(a);
  const det = [a.marque, a.taille].filter(Boolean).join(' · ');
  let droite;
  if (estVendu(a) && estPlacard(a)) droite = '<b>' + euros(a.prixVendu) + '</b><div class="sub">vendu</div>';
  else if (estVendu(a)) droite = '<b>' + euros(a.prixVendu) + '</b><div><span class="gain' + (c.pv < 0 ? ' neg' : '') + '">' + euros(c.pv, true) + '</span></div>';
  else if (estPlacard(a)) droite = '<b>' + euros(a.prixVise) + '</b><div class="sub">' + (vide(a.prixVise) ? 'prix à fixer' : 'affiché') + '</div>'
    + (a.statut === 'ligne' && plancherDuJour(a) ? '<div class="sub">mini ' + euros(plancherDuJour(a).prix) + '</div>' : '');
  else droite = '<b>' + euros(a.prixPaye) + '</b><div class="sub">' + (vide(a.prixVise) ? 'payé' : 'visé ' + euros(a.prixVise)) + '</div>'
    + (a.statut === 'ligne' && plancherDuJour(a) ? '<div class="sub">plancher ' + euros(plancherDuJour(a).prix) + '</div>' : '');
  const m = (a.marque || '').trim();
  const av = aPhoto(a) ? '<span class="vig"><img data-ph="' + esc(a.id) + '" alt=""></span>' : m ? '<span class="av" style="background:' + teinte(m) + '" aria-hidden="true">' + esc(m.replace(/^[^A-Za-zÀ-ÿ0-9]+/, '').charAt(0) || '?') + '</span>'
    : '<span class="av sans" aria-hidden="true">' + ICONES.poster + '</span>';
  return '<button class="ligne" data-go="#fiche/' + esc(a.id) + '">' + av + '<div class="g"><div class="t">' + esc(a.nom || 'Sans nom') + '</div>'
    + '<div class="sub">' + pill(a.statut) + (det ? ' ' + esc(det) : '') + '</div>'
    + (enAlerte(a) ? '<span class="warn">En ligne depuis ' + c.enLigne + ' jours</span>' : '')
    + (a.statut === 'poster' && a.annTitre ? '<span class="pret">Annonce prête</span>' : '') + '</div>'
    + '<div class="d">' + droite + '</div></button>';
}

// ---------- écran Ajout rapide
function ecranAjout() {
  const pl = V.cote === 'placard';
  const recap = V.dernierAjout.length
    ? '<div class="recap">Ajouté' + (V.dernierAjout.length > 1 ? 's' : '') + ' : ' + pluriel(V.dernierAjout.length, 'article') + (pl ? '' : ' pour ' + euros(V.dernierAjout.reduce((s, a) => s + (a.prixPaye || 0), 0))) + '. Tu peux enchaîner.</div>' : '';
  return recap + '<form id="f-ajout" class="card" autocomplete="off">'
    + '<label class="f">Article<input name="nom" required placeholder="' + (pl ? 'Combinaison de ski enfant' : 'Pull col rond laine') + '" enterkeyhint="next"></label>'
    + '<div class="f"><label class="f" for="taille-autre">Taille</label><div class="tailles">'
    + TAILLES.map(t => '<button type="button" data-taille="' + t + '" class="' + (V.taille === t ? 'on' : '') + '">' + t + '</button>').join('')
    + '<input id="taille-autre" name="tailleAutre" placeholder="Autre" value="' + (TAILLES.includes(V.taille) ? '' : esc(V.taille)) + '"></div></div>'
    + (pl ? '' : '<label class="f">Prix payé chez Noz<div class="euro"><input name="prix" inputmode="decimal" required placeholder="8,99" enterkeyhint="done"></div></label>'
    + '<div class="aide" id="aide-x2">Règle d’achat : le prix habituel sur Vinted doit faire au moins le double.</div>')
    + '<div id="photo-ajout"></div>'
    + '<details class="plie"><summary>+ Mesures, composition, défauts <small>(facultatif)</small></summary><div class="plie-in">' + champsInfos({}) + '</div></details>'
    + '<div class="err" id="err-ajout" hidden></div>'
    + '<button class="btn acc">Ajouter (à poster)</button></form>'
    + '<p class="sub" style="text-align:center;margin:0">La marque et le prix ' + (pl ? 'affiché' : 'visé') + ' se notent au moment de la mise en ligne.</p>';
}
function montrerPhotoAjout() {
  const z = $('#photo-ajout'); if (!z) return;
  z.innerHTML = V.photoAjout
    ? '<div class="photo-aj"><img src="' + V.photoAjout.mini + '" alt="Photo de l’article"><span>Photo prête</span><button type="button" class="btn lien" data-prendre="ajout">Changer</button><button type="button" class="btn dan" data-sans-photo>Retirer</button></div>'
    : '<button type="button" class="btn-photo" data-prendre="ajout">' + ICONE_PHOTO + 'Prendre une photo <small>(facultatif)</small></button>';
}
function brancherAjout() {
  const f = $('#f-ajout'), prix = f.prix, aide = $('#aide-x2');
  montrerPhotoAjout();
  if (prix) prix.addEventListener('input', () => {
    const n = nombre(prix.value);
    aide.textContent = n > 0 ? 'Règle d’achat : le prix habituel sur Vinted doit faire au moins ' + euros(n * 2) + '.' : 'Règle d’achat : le prix habituel sur Vinted doit faire au moins le double.';
  });
  f.tailleAutre.addEventListener('input', () => { V.taille = f.tailleAutre.value.trim(); f.querySelectorAll('[data-taille]').forEach(b => b.classList.remove('on')); });
  f.addEventListener('submit', ev => {
    ev.preventDefault();
    const n = prix ? nombre(prix.value) : 0, nom = f.nom.value.trim(), err = $('#err-ajout');
    if (!nom) { err.textContent = 'Donne un nom à l’article.'; err.hidden = false; return; }
    if (n == null || isNaN(n)) { err.textContent = 'Prix payé : un nombre, par exemple 8,99.'; err.hidden = false; return; }
    let infos;
    try { infos = lireInfos(f); } catch (x) { err.textContent = 'Mesures : un nombre de centimètres par case, par exemple 52.'; err.hidden = false; f.querySelector('details').open = true; return; }
    const a = enregistrer(Object.assign({ id: nouvelId('a'), nom, marque: '', taille: V.taille, statut: 'poster', prixPaye: n, prixVise: null, prixVendu: null, frais: null, achete: aujourdhui(), poste: null, vendu: null, envoye: null, termine: null, note: '' }, infos), 'ajout');
    if (V.photoAjout) { poserPhoto(a.id, V.photoAjout); V.photoAjout = null; }
    V.dernierAjout.push(a);
    toast('« ' + nom + ' » ajouté, à poster');
    rendre();
    $('#f-ajout').nom.focus();
  });
}

// ---------- écran Fiche article
function ecranFiche(r) {
  const a = ET.articles[r.id], c = calc(a), i = ETAPES.indexOf(a.statut);
  const suivant = BOUTON[a.statut];
  const pl = estPlacard(a), mini = plancherDuJour(a);
  const chiffres = pl ? [
    ['Prix affiché', euros(a.prixVise)],
    ['Prix mini', mini ? euros(mini.prix) : '–'],
    ['Prix vendu', euros(estVendu(a) ? a.prixVendu : null)],
    ['Frais', euros(a.frais)],
    ['Gagné', '<span class="' + classePV(c.pv) + '">' + euros(c.pv) + '</span>']
  ] : [
    ['Prix payé', euros(a.prixPaye)],
    ['Prix visé', euros(a.prixVise) + (c.multVise ? ' <span class="sub">' + fois(c.multVise) + '</span>' : '')],
    ['Prix vendu', euros(estVendu(a) ? a.prixVendu : null)],
    ['Frais', euros(a.frais)],
    ['Plus-value', '<span class="' + classePV(c.pv) + '">' + euros(c.pv, true) + '</span>'],
    ['Multiple', fois(c.mult)]
  ];
  if (c.jours != null) chiffres.push(['Vendu en', pluriel(c.jours, 'jour')]);
  if (c.enLigne != null) chiffres.push(['En ligne depuis', '<span class="' + (enAlerte(a) ? 'neg' : '') + '">' + pluriel(c.enLigne, 'jour') + '</span>']);
  // Frise : 5 pastilles reliées, l'étape en cours entourée, la date d'entrée dans chaque étape dessous
  const frise = ETAPES.map((s, k) => {
    const d = a[DATE_DE[s]];
    return '<div class="fr' + (k <= i ? ' fait' : '') + (k === i ? ' ici' : '') + '" style="--c:' + couleur(s) + '"' + (k === i ? ' aria-current="step"' : '') + ' title="' + quand(a, DATE_DE[s]) + '">'
      + '<span class="p">' + ICONES[s] + '</span><span class="n">' + NOMS[s] + '</span><span class="d">' + (d && k <= i ? jourCourt(d) : '') + '</span></div>';
  }).join('');
  const photo = aPhoto(a)
    ? '<div class="photo-g"><img data-ph="' + esc(a.id) + '" data-grande alt="Photo de l’article"><button type="button" class="chg" data-prendre="' + esc(a.id) + '">' + ICONE_PHOTO + 'Changer</button></div>'
    : '<button type="button" class="btn-photo" data-prendre="' + esc(a.id) + '">' + ICONE_PHOTO + 'Ajouter une photo</button>';
  // À poster : les deux blocs de l'annonce passent avant le bouton « Je l'ai mis en ligne » ; ensuite ils descendent en bas
  const aPoster = a.statut === 'poster', enLigne = a.statut === 'ligne';
  const blocs = aPoster ? blocInfos(a) + blocAnnonce(a)
    : (pl || a.annTitre ? blocAnnonce(a) : '') + (a.mesures || a.composition || a.defauts ? blocInfos(a) : '');
  return photo + '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px">'
    + '<div>' + (enLigne ? '<span class="pill" style="background:' + couleur('ligne') + '">En ligne · jour ' + (c.enLigne || 0) + '</span>' : pill(a.statut)) + '</div><div class="sub">' + esc([a.marque, a.taille].filter(Boolean).join(' · ') || 'Marque à noter') + '</div></div>'
    + (enLigne ? trioPrix(a) + frisePrix(a) : '<div class="frise">' + frise + '</div>')
    + (enAlerte(a) && !enLigne ? '<p class="warn" style="margin:10px 0 0">En ligne depuis plus de ' + JOURS_ALERTE + ' jours : baisser le prix ?</p>' : '') + '</div>'
    + (aPoster ? blocs : '')
    + blocMessages(a)
    + (suivant ? '<button class="btn acc" data-etape="' + esc(a.id) + '">' + suivant + '</button>' : '<div class="recap">Vente terminée, argent reçu.</div>')
    + (enLigne ? '<details class="card plie-ch"><summary class="k-l">Tous les chiffres</summary><div class="chiffres">' + chiffres.map(x => '<div><span class="k-l">' + x[0] + '</span><b>' + x[1] + '</b></div>').join('') + '</div></details>'
      : '<div class="card chiffres">' + chiffres.map(x => '<div><span class="k-l">' + x[0] + '</span><b>' + x[1] + '</b></div>').join('') + '</div>')
    + (aPoster ? '' : blocs)
    + (a.note ? '<div class="card"><span class="k-l">Note</span><div>' + esc(a.note) + '</div></div>' : '')
    + '<button class="btn sec" data-modif="' + esc(a.id) + '">Modifier</button>'
    + (i > 0 ? '<button class="btn lien" data-arriere="' + esc(a.id) + '">Revenir à « ' + NOMS[ETAPES[i - 1]] + ' »</button>' : '')
    + '<button class="btn dan" data-suppr="' + esc(a.id) + '">Supprimer cet article</button>';
}

function trioPrix(a) {
  const p = plancherDuJour(a), paye = Number(a.prixPaye) || 0;
  const gain = p ? p.prix - paye : null;
  const t = (l, v, cl) => '<div><div class="k-l">' + l + '</div><b class="' + (cl || '') + '">' + v + '</b></div>';
  if (estPlacard(a)) return '<div class="trio">' + t('Prix affiché', euros(a.prixVise)) + t('Prix mini', p ? euros(p.prix) : '–') + '</div>';
  return '<div class="trio">' + t('Prix affiché', euros(a.prixVise)) + t('Plancher', p ? euros(p.prix) : '–') + t('Gain mini', gain == null ? '–' : euros(gain, true), 'pos') + '</div>';
}

// Mesures à plat : une case par mesure, gardées en une seule colonne du Sheet (« aisselles 50, longueur 68 »)
const MESURES = [['epaules', 'Épaules'], ['aisselles', 'Aisselles'], ['longueur', 'Longueur'], ['manche', 'Manche']];
const sansAccent = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function lireMesures(t) {
  const o = {}, s = sansAccent(String(t || ''));
  MESURES.forEach(([k]) => { const m = s.match(new RegExp(k + '\\s*:?\\s*(\\d+(?:[.,]\\d+)?)')); if (m) o[k] = m[1].replace('.', ','); });
  return o;
}
const ecrireMesures = o => MESURES.filter(([k]) => o[k]).map(([k, l]) => l.toLowerCase() + ' ' + o[k]).join(', ');
function afficherMesures(t) {
  const o = lireMesures(t), l = MESURES.filter(([k]) => o[k]).map(([k, n]) => n + ' ' + o[k] + ' cm');
  return l.length ? l.join(' · ') : t; // texte libre d'avant : affiché tel quel
}

// Cases mesures, composition et défauts : dans la feuille « Pour l'annonce » et, repliées, dans l'écran d'ajout
function champsInfos(a) {
  const m = lireMesures(a.mesures);
  return '<div class="f"><span class="k-l" style="color:inherit;font-size:15px">Mesures à plat <small style="font-weight:400;color:var(--muted)">en cm, laisser vide ce qui ne se mesure pas</small></span><div class="mesures">'
    + MESURES.map(([k, l]) => '<label>' + l + '<div class="cm"><input name="m-' + k + '" inputmode="decimal" value="' + esc(m[k] || '') + '"></div></label>').join('')
    + '</div></div>'
    + '<label class="f">Composition <small>écrite sur l’étiquette</small><input name="composition" value="' + esc(a.composition) + '" placeholder="100 % coton"></label>'
    + '<label class="f">Défauts <small>laisser vide s’il n’y en a pas</small><textarea name="defauts" rows="2" placeholder="bouton de la poche droite plus clair">' + esc(a.defauts) + '</textarea></label>';
}
// Relit ces cases ; erreur « mesures » si une case n'est pas un nombre
function lireInfos(f) {
  const m = {};
  MESURES.forEach(([k]) => {
    const v = f['m-' + k].value.trim();
    if (!v) return;
    const n = nombre(v);
    if (n == null || isNaN(n)) throw new Error('mesures');
    m[k] = String(n).replace('.', ',');
  });
  return { mesures: ecrireMesures(m), composition: f.composition.value.trim(), defauts: f.defauts.value.trim() };
}

// Blocs repliables de la fiche : l'état ouvert/fermé est gardé quand l'écran se redessine (ouvert d'office seulement pour un article à poster)
const ouvertRepli = (a, cle) => { const v = V.repli[a.id + '/' + cle]; return v == null ? a.statut === 'poster' || (cle === 'messages' && a.statut === 'envoyer') : v; };
const repli = (a, cle, titre, droite, corps) => '<details class="card repli" data-repli="' + a.id + '/' + cle + '"' + (ouvertRepli(a, cle) ? ' open' : '') + '><summary><span class="k-l">' + titre + '</span>' + (droite ? '<span class="sub">' + droite + '</span>' : '') + '</summary><div class="repli-in">' + corps + '</div></details>';

// Bloc « À remplir par toi » : ce que Claude ne peut pas voir sur la photo
function blocInfos(a) {
  const rien = !a.mesures && !a.composition && !a.defauts;
  const val = (v, sinon) => v ? esc(v) : '<span class="sub">' + sinon + '</span>';
  return repli(a, 'infos', 'À remplir par toi', rien ? 'à remplir' : 'rempli',
    '<div class="bloc-t"><span class="sub">Mesures à plat, composition et défauts servent à rédiger l’annonce.</span><button type="button" class="btn lien" data-infos="' + esc(a.id) + '">' + (rien ? 'Remplir' : 'Modifier') + '</button></div>'
    + '<div class="info"><span class="k-l">Mesures</span><div>' + val(a.mesures && afficherMesures(a.mesures), 'à remplir') + '</div></div>'
    + '<div class="info"><span class="k-l">Composition</span><div>' + val(a.composition, 'à remplir') + '</div></div>'
    + '<div class="info"><span class="k-l">Défauts</span><div>' + val(a.defauts, rien ? 'à remplir' : 'aucun noté') + '</div></div>');
}

// Bloc « Annonce Vinted » : rempli depuis le PC, un bouton Copier par champ, dans l'ordre du formulaire Vinted
const valeurAnnonce = (a, k) => k === 'prixVise' ? (vide(a.prixVise) ? '' : String(a.prixVise).replace('.', ',')) : String(a[k] || '');
function blocAnnonce(a) {
  const pl = estPlacard(a);
  const bouton = txt => '<button type="button" class="btn lien" data-texte="' + esc(a.id) + '">' + txt + '</button>';
  if (pl && !a.annTitre && !a.annDescription) return '<div class="card"><span class="k-l">Annonce Vinted</span><p class="sub" style="margin:4px 0 8px">Colle ici le titre et la description de cet article, pour les garder avec sa fiche.</p><button type="button" class="btn sec" data-texte="' + esc(a.id) + '">Coller titre et description</button></div>';
  if (!pl && !a.annTitre) return '<div class="card"><span class="k-l">Annonce Vinted</span><p class="sub" style="margin:4px 0 0">Pas encore préparée. Une fois les mesures remplies, lance la préparation sur le PC : le titre, la description et les catégories arriveront ici.</p></div>';
  const lignes = CHAMPS_ANNONCE.map(([k, l, copiable]) => {
    const v = valeurAnnonce(a, k);
    if (!v) return '';
    const fait = V.copies[a.id + '/' + k];
    return '<div class="cp"><div class="cp-g"><span class="cp-l">' + l + (copiable ? '' : ' <small>à choisir</small>') + '</span><div class="cp-v' + (k === 'annDescription' ? ' long' : '') + '">' + (k === 'prixVise' ? euros(a.prixVise) : esc(v)) + '</div></div>'
      + (copiable ? '<button type="button" class="cop' + (fait ? ' fait' : '') + '" data-copier="' + k + '" data-id="' + esc(a.id) + '">' + (fait ? 'Copié ✓' : 'Copier') + '</button>' : '') + '</div>';
  }).join('');
  return repli(a, 'annonce', 'Annonce Vinted', a.annPrete ? 'préparée le ' + jourCourt(a.annPrete) : '', lignes + (pl ? bouton('Modifier le titre et la description') : ''));
}
// Copie dans le presse-papiers, avec une solution de secours pour les vieux navigateurs
async function copier(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const z = document.createElement('textarea'); z.value = t; z.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(z); z.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (x) { }
    z.remove(); return ok;
  }
}
async function copierChamp(b) {
  const a = ET.articles[b.dataset.id], k = b.dataset.copier;
  if (!a) return;
  const nom = (CHAMPS_ANNONCE.find(c => c[0] === k) || [k, 'Texte'])[1];
  if (!(await copier(valeurAnnonce(a, k)))) { toast('Copie impossible : appui long sur le texte', 3000); return; }
  V.copies[a.id + '/' + k] = true;
  b.textContent = 'Copié ✓'; b.classList.add('fait');
  toast(nom + ' copié');
}

function etapeSuivante(id) {
  const a = ET.articles[id];
  if (a.statut === 'poster') return ouvrirFeuille('poster', id);
  if (a.statut === 'ligne') return ouvrirFeuille('vendu', id);
  const s = ETAPES[ETAPES.indexOf(a.statut) + 1];
  if (!s) return;
  changer(id, { statut: s, [DATE_DE[s]]: aujourdhui() }, NOMS[s]);
  toast(NOMS[s] + ' ✓');
  rendre();
}
function etapeArriere(id) {
  const a = ET.articles[id], i = ETAPES.indexOf(a.statut);
  if (i <= 0) return;
  changer(id, { statut: ETAPES[i - 1], [DATE_DE[a.statut]]: null }, 'retour à ' + NOMS[ETAPES[i - 1]]);
  toast('Revenu à « ' + NOMS[ETAPES[i - 1]] + ' »');
  rendre();
}

// ---------- écran Stratégie : toute la marche à suivre, expliquée (règles du 19/12/2026)
// Courbe d'un article exemple (payé 9 €) : mêmes fonctions que la fiche, donc toujours cohérente avec elle
function courbeExemple() {
  const ex = { prixPaye: 9, prixVise: null };
  ex.prixVise = prixDepart(ex);
  const pts = [{ j: 0, prix: ex.prixVise, pl: prixPalier(ex, 0) }];
  let cur = Object.assign({}, ex);
  [7, 14].forEach(j => { const nv = prixApresBaisse(cur); if (nv) cur = Object.assign({}, cur, { prixVise: nv }); pts.push({ j, prix: cur.prixVise, pl: prixPalier(cur, 0) }); });
  const W = 330, H = 190, g = 34, d = 8, bas = H - 26, haut = 22;
  const vmax = Math.max(...pts.map(p => p.prix)) + 1, vmin = Math.min(...pts.map(p => p.pl), ex.prixPaye) - 1;
  const X = j => g + (W - g - 12) * j / 25, Y = v => haut + (bas - haut) * (vmax - v) / (vmax - vmin);
  const marche = (cle) => pts.map((p, n) => { const x = X(p.j), y = Y(p[cle]); const x2 = n < pts.length - 1 ? X(pts[n + 1].j) : X(21); return (n ? X(p.j) + ',' + Y(pts[n - 1][cle]) + ' ' : '') + x + ',' + y + ' ' + x2 + ',' + y; }).join(' ');
  const lbl = (x, y, t, c, ancre) => '<text x="' + x + '" y="' + y + '" font-size="11" font-weight="700" fill="' + c + '" text-anchor="' + (ancre || 'start') + '">' + t + '</text>';
  const prix = [pts[0], pts[1], pts[2]].map(p => lbl(X(p.j) + 4, Y(p.prix) - 6, euros(p.prix), 'var(--s-ligne)')).join('');
  return { pts, svg: '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Prix affiché et plancher de J0 à J21 pour un article payé 9 euros">'
    + '<rect x="' + X(0) + '" y="' + haut + '" width="' + (X(2) - X(0)) + '" height="' + (bas - haut) + '" fill="var(--ok-pale)"/>'
    + lbl(X(1), bas - 6, '2 premiers jours', 'var(--ok-ink)', 'middle')
    + '<line x1="' + g + '" y1="' + bas + '" x2="' + (W - 8) + '" y2="' + bas + '" stroke="var(--ctl)"/>'
    + [0, 7, 14, 21].map(j => '<text x="' + X(j) + '" y="' + (bas + 16) + '" font-size="11" fill="var(--muted)" text-anchor="middle">J' + j + '</text>').join('')
    + '<polyline fill="none" stroke="var(--s-ligne)" stroke-width="3.5" stroke-linejoin="round" points="' + marche('prix') + '"/>'
    + '<polyline fill="none" stroke="var(--s-envoyer)" stroke-width="3.5" stroke-dasharray="7 5" stroke-linejoin="round" points="' + marche('pl') + '"/>'
    + prix
    + lbl(X(21) - 2, Y(pts[2].pl) + 15, 'plancher ' + euros(pts[2].pl), 'var(--s-envoyer)', 'end')
    + lbl(X(0) + 4, Y(pts[0].pl) + 15, euros(pts[0].pl), 'var(--s-envoyer)')
    + '</svg>' };
}
function ecranStrategie() {
  const c = courbeExemple(), p = c.pts;
  const r = (ico, titre, bref, pourquoi, concret, exemple, ouvert) => '<details class="rg"' + (ouvert ? ' open' : '') + '><summary>' + ico + ' ' + titre + '</summary>'
    + '<div class="bref"><b>En bref :</b> ' + bref + '</div>'
    + (pourquoi ? '<p class="pq"><u>Pourquoi ?</u> ' + pourquoi + '</p>' : '')
    + '<p class="pq"><u>Concrètement :</u> ' + concret + '</p>'
    + (exemple ? '<div class="ex">' + exemple + '</div>' : '') + '</details>';
  return '<div class="card"><b>Comment je vends sur Vinted</b><p class="sub" style="margin:4px 0 0">Pour chaque règle : l’idée en bref, pourquoi, et quoi faire. Touche un titre pour l’ouvrir. Dans la fiche d’un article, le calendrier te dit quoi faire chaque jour.</p></div>'
    + '<div class="card"><div class="k-l">Le prix d’un article dans le temps (exemple payé 9 €)</div>' + c.svg
    + '<p class="sub" style="margin:2px 0 0"><span style="color:var(--s-ligne)">━</span> prix affiché sur Vinted &nbsp; <span style="color:var(--s-envoyer)">┅</span> prix en dessous duquel tu ne vends pas. L’écart entre les deux est ta marge de négociation : il se resserre quand tu baisses le prix affiché, mais le plancher, lui, ne bouge pas.</p></div>'
    + '<div class="card">'
    + r('🏷️', 'Le prix de départ', 'tu affiches un quart de plus que ton plancher, pour qu’une offre classique tombe pile dessus.',
      'Les acheteurs offrent en général 20 à 40 % sous le prix affiché. Avec prix affiché = plancher ÷ 0,8, une offre à -20 % arrive exactement au plancher : tu acceptes sans discuter.',
      'jamais plus de 10 % au-dessus du prix du marché (au-delà, moins d’articles partent : 20 % en 7 jours contre 28 % au prix du marché). Pas de prix gonflé pour faire « premium ».',
      'Exemple : Barbuti, plancher 20 €, affiché 25 €, vendu 20 € en 2 jours.', true)
    + r('📉', 'Le plancher ne bouge pas', '×1,7 ce que tu as payé, du premier au dernier jour. Jamais moins de 4 € de gain.',
      'Baisser le prix affiché ne change pas ton plancher : tu sais toujours en dessous de quel prix tu ne vends pas.',
      '<table class="tabs"><tr><th>Situation</th><th>Plancher</th></tr><tr><td>Tout le temps</td><td>×1,7 ce que tu as payé</td></tr><tr><td>Après J21, si tu choisis l’option A</td><td>×1,3</td></tr></table>',
      '×1,7 veut dire : tu reçois 1,7 fois ce que tu as payé chez Noz.')
    + r('⭐', 'Les favoris', 'un favori, c’est quelqu’un d’intéressé : un message à J0, une seule offre à J2-3, puis rien.',
      'Relancer plusieurs fois agace les acheteurs. Une offre à -12 % avec une phrase sur l’article donne une vraie raison d’acheter, sans pression. Attendu : 2 à 4 ventes pour 100 offres, c’est un petit levier. Le prix, les photos et les 2 premiers jours pèsent plus.',
      'J0, message d’info (mesures, état, envoi). J2-3, une seule offre privée à environ -12 % du prix affiché. Pas de deuxième message.',
      'La même personne a mis deux de tes articles en favori ?<div class="msg">' + esc(MESSAGE_LOT) + '</div><button type="button" class="btn sec" style="margin-top:8px" data-lot>Copier ce message</button>')
    + r('🔻', 'Les baisses de prix', 'une baisse de 10 % à J7, une autre à J14, une décision à J21.',
      'Vinted prévient les favoris à chaque baisse : c’est une relance gratuite. Le prix pèse plus que tout le reste dans la vente.',
      'à J7, baisse de 10 % si l’article a des vues mais aucune offre (' + euros(p[0].prix) + ' → ' + euros(p[1].prix) + ' dans l’exemple). À J14, une 2e baisse' + (p[2].prix < p[1].prix ? ' (' + euros(p[1].prix) + ' → ' + euros(p[2].prix) + ')' : ' seulement s’il reste de la marge (dans l’exemple, non)') + '. L’appli ne baisse jamais jusqu’à laisser moins de 10 % de marge au-dessus du plancher : sur les petits prix, la baisse est donc plus petite, voire absente.')
    + r('🧭', 'J21 : le menu de décision', 'trois semaines sans vente, tu choisis une option, jamais au feeling.', '',
      '<ul class="menu"><li><b>A. Baisser jusqu’à ×1,3</b> : l’article a des vues et des favoris</li><li><b>B. Republier</b> : 0 à 2 favoris, une seule fois, nouvelles photos et nouveau titre</li><li><b>C. Faire un lot</b> : quelqu’un achète déjà un autre de tes pulls</li><li><b>D. Boost payant</b> : beaucoup de favoris et au moins 8 € de marge, test sur un seul article</li><li><b>E. Leboncoin</b> : plus de 3 semaines sans vente après A</li><li><b>F. Garder ou donner</b> : gain sous 4 € même au plancher</li></ul>')
    + r('💬', 'Quand je reçois une offre', 'au plancher ou au-dessus, j’accepte. En dessous, je contre-propose le plancher.',
      'Le plancher est déjà ton gain minimum : inutile de grappiller 1 à 3 €. Sous le plancher, même une offre très basse mérite une contre-offre, car certains acheteurs testent avant d’accepter.',
      'réponds sous 24 h (matin et soir). Le message de contre-offre explique le prix : état et matière. Il se copie depuis la fiche de l’article, dans « Messages à copier ».')
    + r('📸', 'Publier et republier', 'Claude prépare l’annonce, tu publies toi-même. Republier, une seule fois.',
      'Les conditions Vinted interdisent les outils externes et recréer plusieurs fois la même annonce. Republier fait aussi perdre les favoris et les vues.',
      'republier seulement entre J7 et J10, avec 0 à 2 favoris : supprimer l’ancienne annonce, nouvelles photos, nouveau titre et nouvelle description.')
    + '</div>';
}

// ---------- feuilles (fenêtres du bas)
function ouvrirFeuille(type, id) {
  V.feuille = { type, id };
  history.pushState({ feuille: 1 }, '');
  rendreFeuille();
}
const fermerFeuille = () => { if (V.feuille) history.back(); };
window.addEventListener('popstate', () => { if (V.feuille) { V.feuille = null; rendreFeuille(); rendre(); } });

function champPrix(nom, titre, val, aide) {
  return '<label class="f">' + titre + (aide ? ' <small>' + aide + '</small>' : '') + '<div class="euro"><input name="' + nom + '" inputmode="decimal" value="' + (vide(val) ? '' : String(val).replace('.', ',')) + '"></div></label>';
}
const champDate = (nom, titre, val) => '<label class="f">' + titre + '<input type="date" name="' + nom + '" value="' + esc(val || '') + '"></label>';
const listeMarques = () => '<datalist id="marques">' + marquesConnues().map(m => '<option value="' + esc(m) + '">').join('') + '</datalist>';

function rendreFeuille() {
  const z = $('#feuille'), F = V.feuille;
  if (!F) { z.innerHTML = ''; document.body.style.overflow = ''; return; }
  const a = ET.articles[F.id];
  let h = '';
  if (F.type === 'poster') {
    h = '<h3>Mise en ligne sur Vinted</h3><form id="f-feuille">'
      + '<label class="f">Marque<input name="marque" list="marques" value="' + esc(a.marque) + '" placeholder="Tommy Hilfiger"></label>' + listeMarques()
      + champPrix('prixVise', 'Prix demandé sur Vinted', vide(a.prixVise) ? prixDepart(a) : a.prixVise, estPlacard(a) ? '' : 'payé ' + euros(a.prixPaye) + ', prix conseillé : plancher ÷ 0,8')
      + champDate('poste', 'Mis en ligne le', aujourdhui())
      + '<div class="err" id="err-f" hidden></div><button class="btn acc">C’est en ligne</button><button type="button" class="btn lien" data-fermer>Annuler</button></form>';
  } else if (F.type === 'vendu') {
    h = '<h3>Vendu !</h3><form id="f-feuille">'
      + champPrix('prixVendu', 'Prix de vente', vide(a.prixVendu) ? a.prixVise : a.prixVendu, 'ce que tu touches')
      + champPrix('frais', 'Frais', a.frais, 'emballage, etc. (facultatif)')
      + champDate('vendu', 'Vendu le', aujourdhui())
      + '<div class="recap" id="apercu-pv"></div>'
      + '<div class="err" id="err-f" hidden></div><button class="btn acc">Enregistrer la vente</button><button type="button" class="btn lien" data-fermer>Annuler</button></form>';
  } else if (F.type === 'modif') {
    h = '<h3>Modifier</h3><form id="f-feuille">'
      + '<label class="f">Article<input name="nom" value="' + esc(a.nom) + '" required></label>'
      + '<label class="f">Marque<input name="marque" list="marques" value="' + esc(a.marque) + '"></label>' + listeMarques()
      + '<label class="f">Taille<input name="taille" value="' + esc(a.taille) + '"></label>'
      + champPrix('prixPaye', 'Prix payé', a.prixPaye, '0 = vêtement du placard') + champPrix('prixVise', estPlacard(a) ? 'Prix affiché' : 'Prix visé', a.prixVise)
      + (VENDUS.includes(a.statut) ? champPrix('prixVendu', 'Prix vendu', a.prixVendu) : '') + champPrix('frais', 'Frais', a.frais)
      + ETAPES.slice(0, ETAPES.indexOf(a.statut) + 1).map(s => champDate(DATE_DE[s], quand(a, DATE_DE[s]) + ' le', a[DATE_DE[s]])).join('')
      + '<label class="f">Note<input name="note" value="' + esc(a.note) + '" placeholder="taché au col, retouché…"></label>'
      + '<div class="err" id="err-f" hidden></div><button class="btn">Enregistrer</button><button type="button" class="btn lien" data-fermer>Annuler</button></form>';
  } else if (F.type === 'infos') {
    h = '<h3>Pour l’annonce</h3><form id="f-feuille" autocomplete="off">'
      + champsInfos(a)
      + '<div class="err" id="err-f" hidden></div><button class="btn acc">Enregistrer</button><button type="button" class="btn lien" data-fermer>Annuler</button></form>';
  } else if (F.type === 'texte') {
    h = '<h3>Titre et description</h3><form id="f-feuille" autocomplete="off">'
      + '<label class="f">Titre <small>appui long dans la case, puis Coller</small><input name="titre" value="' + esc(a.annTitre) + '"></label>'
      + '<label class="f">Description<textarea name="description" rows="9">' + esc(a.annDescription) + '</textarea></label>'
      + '<button class="btn acc">Enregistrer</button><button type="button" class="btn lien" data-fermer>Annuler</button></form>';
  } else if (F.type === 'cle') {
    h = '<h3>Relier l’appli à ton Google Sheet</h3><form id="f-feuille" autocomplete="off">'
      + '<label class="f">Lien d’installation <small>appui long dans le champ, puis Coller</small><input name="lien" placeholder="https://…?k=…"></label>'
      + '<div class="err" id="err-f" hidden></div><button class="btn acc">Relier</button><button type="button" class="btn lien" data-fermer>Annuler</button></form>';
  } else if (F.type === 'suppr') {
    h = '<h3>Supprimer « ' + esc(a.nom) + ' » ?</h3><p>À utiliser pour une erreur de saisie. L’article disparaît de l’appli et reste noté « Supprimé » dans le Google Sheet.</p>'
      + '<form id="f-feuille"><button class="btn" style="background:var(--bad-ink)">Supprimer</button><button type="button" class="btn lien" data-fermer>Annuler</button></form>';
  }
  z.innerHTML = '<div class="voile" data-voile><div class="feuille" role="dialog" aria-modal="true">' + h + '</div></div>';
  document.body.style.overflow = 'hidden';
  const f = $('#f-feuille');
  const apercu = () => {
    const p = $('#apercu-pv'); if (!p) return;
    const v = nombre(f.prixVendu.value), fr = nombre(f.frais.value) || 0;
    if (v == null || isNaN(v) || isNaN(fr)) { p.hidden = true; return; }
    const pv = v - (a.prixPaye || 0) - fr;
    p.hidden = false; p.className = pv >= 0 ? 'recap' : 'err';
    p.textContent = (estPlacard(a) ? 'Gagné ' + euros(pv) : 'Plus-value ' + euros(pv, true)) + (a.prixPaye > 0 ? ' · ' + fois(v / a.prixPaye) : '');
  };
  if (F.type === 'vendu') { f.addEventListener('input', apercu); apercu(); }
  f.addEventListener('submit', ev => { ev.preventDefault(); validerFeuille(F, f); });
  const premier = f.querySelector('input, textarea'); if (premier && F.type !== 'modif') premier.focus();
}

function validerFeuille(F, f) {
  const a = ET.articles[F.id], err = $('#err-f');
  const prix = (nom, oblig) => { if (!f[nom]) return a[nom]; const n = nombre(f[nom].value); if ((oblig && n == null) || (n != null && isNaN(n))) throw new Error(nom); return n; };
  const nomsChamps = { prixVise: 'le prix visé', prixVendu: 'le prix de vente', prixPaye: 'le prix payé', frais: 'les frais' };
  if (F.type === 'cle') {
    const v = f.lien.value.trim(), m = v.match(/[?&]k=([A-Za-z0-9_-]{6,})/) || v.match(/^([A-Za-z0-9_-]{16,})$/);
    if (!m) { err.textContent = 'Je ne trouve pas la clé : colle le lien en entier, celui qui finit par ?k= suivi de lettres et de chiffres.'; err.hidden = false; return; }
    CLE = m[1]; ecrire(K_CLE, CLE);
    toast('Appli reliée, envoi en cours…');
    fermerFeuille(); synchro();
    return;
  }
  try {
    if (F.type === 'poster') {
      changer(a.id, { marque: f.marque.value.trim(), prixVise: prix('prixVise'), poste: f.poste.value || aujourdhui(), statut: 'ligne' }, 'mis en ligne');
      toast('En ligne ✓');
    } else if (F.type === 'vendu') {
      changer(a.id, { prixVendu: prix('prixVendu', true), frais: prix('frais'), vendu: f.vendu.value || aujourdhui(), statut: 'envoyer' }, 'vendu');
      toast('Vendu ✓ Pense à envoyer le colis');
    } else if (F.type === 'infos') {
      changer(a.id, lireInfos(f), 'infos annonce');
      toast('Enregistré ✓');
    } else if (F.type === 'texte') {
      collerAnnonce(a.id, f.titre.value.trim(), f.description.value.trim());
      V.repli[a.id + '/annonce'] = true;
      delete V.copies[a.id + '/annTitre']; delete V.copies[a.id + '/annDescription'];
      toast('Enregistré ✓');
    } else if (F.type === 'modif') {
      const ch = { nom: f.nom.value.trim() || a.nom, marque: f.marque.value.trim(), taille: f.taille.value.trim(), note: f.note.value.trim(), prixPaye: prix('prixPaye', true), prixVise: prix('prixVise'), prixVendu: prix('prixVendu'), frais: prix('frais') };
      ETAPES.slice(0, ETAPES.indexOf(a.statut) + 1).forEach(s => { const k = DATE_DE[s]; if (f[k]) ch[k] = f[k].value || a[k]; });
      changer(a.id, ch, 'modifié');
      toast('Modifié ✓');
    } else if (F.type === 'suppr') {
      changer(a.id, { statut: 'supprime' }, 'supprimé');
      toast('Article supprimé');
      V.feuille = null; rendreFeuille();
      history.go(-2); // ferme la feuille et quitte la fiche
      return;
    }
  } catch (e) {
    err.textContent = e.message === 'mesures' ? 'Mesures : un nombre de centimètres par case, par exemple 52.'
      : 'Vérifie ' + (nomsChamps[e.message] || 'les montants') + ' : un nombre, par exemple 12,50.';
    err.hidden = false;
    return;
  }
  fermerFeuille();
}

// ---------- message bref
let tToast = null;
function toast(t, ms) {
  const z = $('#toast'); z.textContent = t; z.hidden = false;
  clearTimeout(tToast); tToast = setTimeout(() => { z.hidden = true; }, ms || 2200);
}

// ---------- clics
document.addEventListener('click', ev => {
  const b = ev.target.closest('button, [data-voile]');
  if (!b) return;
  if (b.matches('[data-voile]')) { if (ev.target === b) fermerFeuille(); return; }
  const d = b.dataset;
  if (d.cote) { choisirCote(d.cote); V.dernierAjout = []; if (route().ecran === 'liste') history.replaceState(null, '', '#liste/tous'); V.ecran = null; rendre(); }
  else if (d.go) { if (d.go === '#ajout' && route().ecran !== 'ajout') V.dernierAjout = []; aller(d.go); }
  else if (d.rep) { history.replaceState(null, '', d.rep); rendre(); }
  else if (d.taille) { V.taille = V.taille === d.taille ? '' : d.taille; const f = $('#f-ajout'); f.tailleAutre.value = ''; f.querySelectorAll('[data-taille]').forEach(x => x.classList.toggle('on', x.dataset.taille === V.taille)); }
  else if (d.prendre) prendrePhoto(d.prendre);
  else if (d.sansPhoto !== undefined) { V.photoAjout = null; montrerPhotoAjout(); }
  else if (d.etape) etapeSuivante(d.etape);
  else if (d.arriere) etapeArriere(d.arriere);
  else if (d.modif) ouvrirFeuille('modif', d.modif);
  else if (d.suppr) ouvrirFeuille('suppr', d.suppr);
  else if (d.infos) ouvrirFeuille('infos', d.infos);
  else if (d.copier) copierChamp(b);
  else if (d.texte) ouvrirFeuille('texte', d.texte);
  else if (d.fait) faireEtape(d.fait);
  else if (d.defait) defaireEtape(d.defait);
  else if (d.lot !== undefined) copier(MESSAGE_LOT).then(ok => toast(ok ? 'Message copié ✓' : 'Copie impossible : appui long sur le texte', 2500));
  else if (d.message) copierMessage(b);
  else if (d.cle !== undefined) ouvrirFeuille('cle');
  else if (d.fermer !== undefined) fermerFeuille();
  else if (b.id === 'retour') history.length > 1 ? history.back() : aller(route().ecran === 'strategie' ? '#accueil' : '#liste');
  else if (b.id === 'sync') expliquerSync();
});
// ouvert ou fermé : retenu pour que l'écran redessiné après un envoi au Sheet ne referme rien
document.addEventListener('toggle', ev => { const d = ev.target; if (d && d.dataset && d.dataset.repli) V.repli[d.dataset.repli] = d.open; }, true);
$('#prise').addEventListener('change', ev => photoChoisie(ev.target.files[0]));
window.addEventListener('hashchange', () => { if (!V.feuille) { V.prenoms = {}; rendre(); } });
// Le prénom se reporte dans les messages pendant qu'on le tape, sans redessiner l'écran
document.addEventListener('input', ev => {
  const id = ev.target.dataset && ev.target.dataset.prenom;
  if (!id) return;
  V.prenoms[id] = ev.target.value;
  document.querySelectorAll('[data-msg^="' + id + '|"]').forEach(z => { z.textContent = texteMessage(ET.articles[id], z.dataset.msg.split('|')[1]); });
  document.querySelectorAll('[data-message^="' + id + '|"]').forEach(b => { b.textContent = 'Copier'; b.classList.remove('fait'); });
});
window.addEventListener('online', synchro);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') synchro(); });

// ---------- démarrage
if ('serviceWorker' in navigator && !LOCAL) navigator.serviceWorker.register('sw.js');
rendre();
relancer();
synchro();
