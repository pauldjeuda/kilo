// Le faux service de connexion des essais ne doit jamais se trouver dans une version publiée.
import { readdirSync, readFileSync } from 'node:fs';
const dossier = process.argv[2] ?? 'dist'; const l = readdirSync(`${dossier}/assets`).filter((f) => f.endsWith('.js')); if (!l.length) { console.error('Aucun code trouvé dans', dossier); process.exit(1); }
const code = l.map((f) => readFileSync(`${dossier}/assets/${f}`, 'utf8')).join(''); const fautes = [];
if (code.includes('marque-essai-identite') || code.includes('essai.comptes')) fautes.push('le faux service de connexion est présent'); if (!code.includes('kilo-6552b')) fautes.push('les réglages de Firebase sont absents');
if (fautes.length) { console.error('Version refusée :', fautes.join(', ')); process.exit(1); } console.info('Connexion réelle, sans code d\'essai.');
