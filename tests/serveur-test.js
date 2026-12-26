// Serveur de test : sert l'appli et répond à la place de Google (/exec) avec le vrai Code.gs sur un faux Sheet.
// Lancer : node tests/serveur-test.js [port] [vide]   puis ouvrir http://localhost:PORT/?k=cle-essai
// Sans « vide », le faux Sheet est rempli d'articles fictifs.
// /_coupure?on=1 simule une coupure de réseau, /_coupure?on=0 la rétablit. /_etat renvoie le contenu des onglets.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { creerGoogle } = require('./faux-google');

const PORT = Number(process.argv[2]) || 8777;
const VIDE = process.argv[3] === 'vide';
const RACINE = path.join(__dirname, '..');
const G = creerGoogle();
G.props.CLE = 'cle-essai';
G.ctx.installer();
let coupure = false;

// Articles fictifs, datés par rapport à aujourd'hui
const p2 = n => String(n).padStart(2, '0');
const il_y_a = j => { const d = new Date(Date.now() - j * 864e5); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const F = [ // nom, marque, taille, payé, visé, vendu, frais, statut, achat (j), mise en ligne (j), vente (j), envoi (j), argent (j)
  ['Pull col roulé laine', 'Tommy Hilfiger', 'M', 12, 30, 28, 0.5, 'termine', 40, 38, 30, 28, 24],
  ['Sweat à capuche', 'Levi’s', 'S', 9.99, 22, 20, 0, 'termine', 40, 38, 33, 32, 29],
  ['Pull marin rayé', 'Petit Bateau', 'S', 7, 16, 15, 0.5, 'termine', 35, 34, 20, 19, 15],
  ['Gilet zippé', 'Lacoste', 'M', 15, 35, 32, 0.5, 'envoye', 30, 28, 8, 6, null],
  ['Pull torsadé', 'Tommy Hilfiger', 'S', 11, 25, 24, 0, 'envoyer', 25, 24, 2, null, null],
  ['Sweat col rond', 'Levi’s', 'M', 8.5, 18, 15, 0.5, 'envoyer', 20, 19, 1, null, null],
  ['Pull jacquard', 'Esprit', 'M', 6, 14, 10, 0, 'termine', 50, 48, 10, 9, 6],
  ['Cardigan coton', 'Esprit', 'S', 9, 18, null, null, 'ligne', 45, 42, null, null, null],
  ['Pull col V mérinos', 'Celio', 'M', 10, 22, null, null, 'ligne', 40, 36, null, null, null],
  ['Sweat brodé', 'Lacoste', 'S', 14, 32, null, null, 'ligne', 12, 10, null, null, null],
  ['Pull camionneur', 'Tommy Hilfiger', 'M', 13, 28, null, null, 'ligne', 6, 4, null, null, null],
  ['Pull ras du cou', '', 'S', 5.99, null, null, null, 'poster', 3, null, null, null, null],
  ['Sweat zippé gris', '', 'M', 7.5, null, null, null, 'poster', 3, null, null, null, null],
  ['Pull à côtes', '', 'M', 8, null, null, null, 'poster', 0, null, null, null, null],
  // ventes plus anciennes, pour remplir le graphique des 6 derniers mois
  ['Polo piqué', 'Lacoste', 'L', 10, 25, 24, 0.5, 'termine', 80, 78, 65, 64, 60],
  ['Chemise oxford', 'Ralph Lauren', 'M', 9, 24, 22, 0.5, 'termine', 110, 105, 95, 94, 90],
  ['Pull zippé', 'Celio', 'L', 12, 20, 11, 0.5, 'termine', 140, 135, 125, 124, 120],
  ['Sweat logo', 'Tommy Hilfiger', 'XL', 8, 20, 19, 0, 'termine', 170, 165, 150, 149, 145],
  // placard : vêtements qu'on avait déjà (prix payé 0)
  ['Salopette de ski', 'Decathlon', '16 ans', 0, 12, null, null, 'ligne', 8, 8, null, null, null],
  ['Sweat noir', 'Not Venomous', 'S', 0, 9, null, null, 'ligne', 8, 8, null, null, null],
  ['Combinaison de ski enfant', 'Snowkool', '4 ans', 0, 14, null, null, 'ligne', 0, 0, null, null, null],
  ['Robe fleurie', 'Kiabi', 'M', 0, 10, 8, 0.5, 'envoyer', 12, 11, 1, null, null]
];
if (!VIDE) {
  const ops = F.map((x, i) => {
    const d = j => j == null ? null : il_y_a(j);
    return { op: 'essai' + i, quoi: 'essai', a: { id: 'essai' + i, nom: x[0], marque: x[1], taille: x[2], prixPaye: x[3], prixVise: x[4], prixVendu: x[5], frais: x[6], statut: x[7], achete: d(x[8]), poste: d(x[9]), vendu: d(x[10]), envoye: d(x[11]), termine: d(x[12]), note: '', modifie: 1000 + i } };
  });
  G.appel({ k: 'cle-essai', action: 'envoyer', ops });
  // Version 3 : un article à poster avec son annonce préparée depuis le PC, un avec ses mesures seulement, le dernier vide
  const pret = Object.assign({}, ops[11].a, { mesures: 'aisselles 50, longueur 68, manche 62', composition: '100 % coton', defauts: '', modifie: 2000 });
  const mesure = Object.assign({}, ops[12].a, { mesures: 'aisselles 54, longueur 70', composition: '80 % coton, 20 % polyester', defauts: 'petit fil tiré sur la manche gauche', modifie: 2000 });
  G.appel({ k: 'cle-essai', action: 'envoyer', ops: [{ op: 'v3a', a: pret }, { op: 'v3b', a: mesure }] });
  G.appel({ k: 'cle-essai', action: 'annonce', id: 'essai11', annonce: {
    nom: 'Pull ras du cou Esprit', marque: 'Esprit', prixVise: 18, prixPlancher: 14,
    annTitre: 'Pull ras du cou Esprit bleu marine S neuf avec étiquette',
    annDescription: 'Pull ras du cou Esprit, bleu marine, taille S. Neuf avec étiquette, jamais porté.\n\n100 % coton, maille fine, se porte toute l’année.\n\nMesures à plat :\n- aisselle à aisselle : 50 cm\n- longueur : 68 cm\n- manche : 62 cm\n\nEnvoi rapide et soigné.\n\n#esprit #pull #homme #coton',
    annCategorie: 'Hommes > Vêtements > Pulls et sweats > Pulls à col rond', annEtat: 'Neuf avec étiquette', annCouleur: 'Bleu marine', annMatiere: 'Coton', annColis: 'Petit'
  } });
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/exec') {
    if (coupure) { req.socket.destroy(); return; }
    let corps = '';
    req.on('data', c => { corps += c; });
    req.on('end', () => {
      let sortie;
      try { sortie = G.ctx.doPost({ postData: { contents: corps } }).getContent(); } catch (e) { sortie = JSON.stringify({ ok: false, erreur: String(e) }); }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(sortie);
    });
    return;
  }
  if (u.pathname === '/_coupure') { coupure = u.searchParams.get('on') === '1'; res.end('coupure=' + coupure); return; }
  if (u.pathname === '/_etat') {
    const o = {};
    G.classeur.f.forEach((f, n) => { o[n] = f.getDataRange().getValues(); });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); return;
  }
  const fichier = path.join(RACINE, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (!fichier.startsWith(RACINE) || !fs.existsSync(fichier) || fs.statSync(fichier).isDirectory()) { res.writeHead(404); res.end('introuvable'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(fichier)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(fichier).pipe(res);
}).listen(PORT, () => {
  console.log('Serveur de test sur http://localhost:' + PORT + '/?k=cle-essai');
});
