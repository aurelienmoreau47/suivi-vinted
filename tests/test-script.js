// Vérifie apps-script/Code.gs sur un faux Sheet : node tests/test-script.js
'use strict';
const { creerGoogle } = require('./faux-google');

let ok = 0, ko = 0;
const verif = (cond, txt) => { if (cond) ok++; else { ko++; console.log('ÉCHEC : ' + txt); } };

const G = creerGoogle();
G.ctx.installer();
const cle = G.props.CLE;
verif(cle && cle.length === 32, 'installer crée une clé');
verif(G.logs.some(l => l.includes('?k=' + cle)), 'installer affiche le lien avec la clé');
const art = G.classeur.getSheetByName('Articles');
verif(art && art.getRange(1, 1, 1, 19).getValues()[0][0] === 'Id', 'onglet Articles avec en-tête');
verif(G.classeur.getSheetByName('Journal'), 'onglet Journal');
G.ctx.installer();
verif(G.props.CLE === cle, 'relancer installer garde la même clé');

// clé
let r = G.appel({ k: 'mauvaise', action: 'lire' });
verif(r.ok === false && r.erreur === 'cle', 'clé refusée');
r = G.appel({ k: cle, action: 'lire' });
verif(r.ok && r.articles.length === 0, 'lecture vide');

// ajout
const a1 = { id: 'a1', nom: 'Pull col roulé', taille: 'M', statut: 'poster', prixPaye: 8.5, achete: '2026-12-15', modifie: 1000 };
r = G.appel({ k: cle, action: 'envoyer', ops: [{ op: 'o1', quoi: 'ajout', a: a1 }] });
verif(r.ok && r.recus.length === 1 && r.recus[0] === 'o1', 'ajout reçu');
verif(r.articles.length === 1 && r.articles[0].nom === 'Pull col roulé' && r.articles[0].prixPaye === 8.5, 'ajout relu');
verif(r.articles[0].achete === '2026-12-15', 'date relue au même format');
verif(r.articles[0].statut === 'poster', 'statut relu');
verif(art.getRange(2, 5).getValue() === 'À poster', 'statut écrit en clair dans le Sheet');
verif(art.getRange(2, 10).getValue() instanceof G.classeur.D, 'date écrite comme une vraie date');

// texte qui ressemble à un nombre ou une date
const a2 = { id: 'a2', nom: '08/12', marque: '', taille: '38', statut: 'poster', prixPaye: 5, modifie: 1000 };
r = G.appel({ k: cle, action: 'envoyer', ops: [{ op: 'o2', a: a2 }] });
const lu2 = r.articles.find(a => a.id === 'a2');
verif(lu2.nom === '08/12' && lu2.taille === '38', 'texte gardé en texte');

// vente : calculs
const a1v = Object.assign({}, a1, { statut: 'envoyer', marque: 'Tommy Hilfiger', prixVise: 18, prixVendu: 20, frais: 1.5, poste: '2026-12-15', vendu: '2026-12-27', modifie: 2000 });
r = G.appel({ k: cle, action: 'envoyer', ops: [{ op: 'o3', a: a1v }] });
verif(art.getLastRow() === 3, 'mise à jour sur la même ligne');
const titres = art.getRange(1, 1, 1, 19).getValues()[0];
const col = t => titres.indexOf(t) + 1;
verif(art.getRange(2, col('Plus-value')).getValue() === 10, 'plus-value = 20 - 8,5 - 1,5');
verif(art.getRange(2, col('Multiple')).getValue() === 2.35, 'multiple = 20 / 8,5');
verif(art.getRange(2, col('Jours pour vendre')).getValue() === 12, 'jours pour vendre');
verif(r.articles.find(a => a.id === 'a1').pv === undefined, 'les calculs ne sont pas renvoyés');

// version plus ancienne ignorée
r = G.appel({ k: cle, action: 'envoyer', ops: [{ op: 'o4', a: Object.assign({}, a1, { modifie: 1500 }) }] });
verif(r.recus.includes('o4') && r.articles.find(a => a.id === 'a1').statut === 'envoyer', 'version plus ancienne ignorée mais marquée reçue');

// correction à la main dans le Sheet, relue par l'appli
art.getRange(2, col('Prix vendu')).setValue('22,5');
art.getRange(2, col('Statut')).setValue('Envoyé');
r = G.appel({ k: cle, action: 'lire' });
const lu1 = r.articles.find(a => a.id === 'a1');
verif(lu1.prixVendu === 22.5 && lu1.statut === 'envoye', 'correction à la main relue');

// retour en arrière : plus de plus-value
r = G.appel({ k: cle, action: 'envoyer', ops: [{ op: 'o5', a: Object.assign({}, a1v, { statut: 'ligne', vendu: null, modifie: 3000 }) }] });
verif(art.getRange(2, col('Plus-value')).getValue() === '' && art.getRange(2, col('Vendu le')).getValue() === '', 'retour en arrière efface la vente');

// colonne ajoutée à la main gardée
art.getRange(1, 20).setValue('Ma note');
art.getRange(2, 20).setValue('à repasser');
G.appel({ k: cle, action: 'envoyer', ops: [{ op: 'o6', a: Object.assign({}, a1v, { modifie: 4000 }) }] });
verif(art.getRange(2, 20).getValue() === 'à repasser', 'colonne ajoutée à la main gardée');

// journal
const jr = G.classeur.getSheetByName('Journal');
verif(jr.getLastRow() === 6, 'journal : une ligne par changement enregistré (' + jr.getLastRow() + ')');

// demandes abîmées
r = JSON.parse(G.ctx.doPost({ postData: { contents: 'pas du json' } }).getContent());
verif(r.ok === false, 'demande illisible refusée');
r = G.appel({ k: cle, action: 'envoyer', ops: [null, { op: 'x' }, { a: { id: 'z' } }] });
verif(r.ok && r.recus.length === 0 && r.articles.length === 2, 'opérations incomplètes ignorées');

console.log(ok + ' vérifications réussies, ' + ko + ' en échec');
process.exit(ko ? 1 : 0);
