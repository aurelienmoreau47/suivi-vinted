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
art.getRange(1, 21).setValue('Ma note');
art.getRange(2, 21).setValue('à repasser');
G.appel({ k: cle, action: 'envoyer', ops: [{ op: 'o6', a: Object.assign({}, a1v, { modifie: 4000 }) }] });
verif(art.getRange(2, 21).getValue() === 'à repasser', 'colonne ajoutée à la main gardée');

// journal
const jr = G.classeur.getSheetByName('Journal');
verif(jr.getLastRow() === 6, 'journal : une ligne par changement enregistré (' + jr.getLastRow() + ')');

// demandes abîmées
r = JSON.parse(G.ctx.doPost({ postData: { contents: 'pas du json' } }).getContent());
verif(r.ok === false, 'demande illisible refusée');
r = G.appel({ k: cle, action: 'envoyer', ops: [null, { op: 'x' }, { a: { id: 'z' } }] });
verif(r.ok && r.recus.length === 0 && r.articles.length === 2, 'opérations incomplètes ignorées');

// photos
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 200, 0xff, 0xd9]).toString('base64');
r = G.appel({ k: 'mauvaise', action: 'photo', id: 'a1', image: jpeg });
verif(r.ok === false && r.erreur === 'cle', 'photo refusée sans la clé');
r = G.appel({ k: cle, action: 'photo', id: 'a1', nom: 'Pull/col: roulé', image: 'data:image/jpeg;base64,' + jpeg });
verif(r.ok && /^[\w-]{10,}$/.test(r.photo), 'photo reçue, identifiant renvoyé');
const fp = G.drive.fichiers.get(r.photo);
verif(fp && fp.parent.nom === 'Suivi Noz Vinted - photos' && fp.nom === 'Pull col  roulé (a1).jpg', 'photo rangée dans le dossier, nom lisible (' + (fp && fp.nom) + ')');
verif(Buffer.from(fp.octets.map(x => x & 255)).toString('base64') === jpeg, 'photo enregistrée sans abîmer l’image');
const photoId = r.photo;
r = G.appel({ k: cle, action: 'photo', id: 'a2', image: jpeg });
verif(G.drive.fichiers.get(r.photo).parent === fp.parent && G.drive.dossiers.size === 1, 'un seul dossier pour toutes les photos');
r = G.appel({ k: cle, action: 'photo', id: 'a1', image: 'A'.repeat(3000004) });
verif(r.ok === false, 'photo trop lourde refusée');
r = G.appel({ k: cle, action: 'image', photo: photoId });
verif(r.ok && r.image === 'data:image/jpeg;base64,' + jpeg, 'photo renvoyée au téléphone telle quelle');
const ailleurs = G.drive.DriveApp._fichierAilleurs();
r = G.appel({ k: cle, action: 'image', photo: ailleurs.getId() });
verif(r.ok === false, 'un fichier hors du dossier des photos n’est jamais renvoyé');
r = G.appel({ k: cle, action: 'envoyer', ops: [{ op: 'o7', a: Object.assign({}, a1v, { photo: photoId, modifie: 5000 }) }] });
verif(art.getRange(2, col('Photo')).getValue() === 'https://drive.google.com/file/d/' + photoId + '/view', 'lien de la photo dans la colonne Photo');
verif(r.articles.find(a => a.id === 'a1').photo === photoId && r.articles.find(a => a.id === 'a2').photo === null, 'photo relue par l’appli');

// ancien Sheet sans colonne Photo : la colonne est ajoutée au bout, sans rien déplacer
const G2 = creerGoogle();
const vieux = G2.classeur.insertSheet('Articles');
const ent = ['Id', 'Article', 'Marque', 'Taille', 'Statut', 'Prix payé', 'Prix visé', 'Prix vendu', 'Frais', 'Acheté le', 'Mis en ligne le', 'Vendu le', 'Envoyé le', 'Argent reçu le', 'Note', 'Plus-value', 'Multiple', 'Jours pour vendre', 'Repère appli (ne pas toucher)'];
vieux.getRange(1, 1, 1, 19).setValues([ent]);
G2.ctx.installer();
r = G2.appel({ k: G2.props.CLE, action: 'envoyer', ops: [{ op: 'p1', a: Object.assign({}, a1, { photo: photoId }) }] });
const t2 = vieux.getRange(1, 1, 1, 21).getValues()[0];
verif(t2[18] === 'Repère appli (ne pas toucher)' && t2[19] === 'Photo' && t2[20] === '', 'ancien Sheet : colonne Photo ajoutée au bout');
verif(vieux.getRange(2, 20).getValue().includes(photoId) && r.articles[0].photo === photoId, 'ancien Sheet : lien de la photo écrit et relu');

console.log(ok + ' vérifications réussies, ' + ko + ' en échec');
process.exit(ko ? 1 : 0);
