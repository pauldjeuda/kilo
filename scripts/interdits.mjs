// Arrête la construction si un texte ou un code interdit est présent (docs/DECISIONS.md).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const ECRAN = ['simulation', 'démonstration', 'lorem', 'TODO', 'FIXME', 'console.log', 'alert(', 'dangerouslySetInnerHTML', 'fonts.googleapis', 'http://', 'eval('];
const PARTOUT = [/-----BEGIN [A-Z ]*PRIVATE KEY/, /ghp_[A-Za-z0-9]{20}/, /AIza[0-9A-Za-z_-]{30}/];
// Réglages publics de Firebase, livrés dans chaque application : ils ne donnent aucun accès à eux seuls.
const PUBLICS = ['src/donnees/identite.ts', 'android/app/google-services.json', 'ios/App/App/GoogleService-Info.plist'];
const fautes = [];
const lire = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); if (/node_modules|dist|^\.git$|build|tests?$/.test(n)) return []; return statSync(p).isDirectory() ? lire(p) : [p]; });
for (const f of lire('.').filter((f) => /\.(tsx?|css|html|md|ya?ml|json|mjs|java|swift|gradle|xml|plist|example)$/.test(f) && !f.includes('package-lock') && !f.endsWith('interdits.mjs'))) { const t = readFileSync(f, 'utf8'); for (const r of PARTOUT) if (r.test(PUBLICS.includes(f) ? t.replace(/AIza[0-9A-Za-z_-]{30,}/g, '') : t)) fautes.push(`${f} : secret`); if (/^(src|partage)\//.test(f) && !/\.test\./.test(f)) for (const m of ECRAN) if (t.replaceAll('http://www.w3.org', '').includes(m)) fautes.push(`${f} : « ${m} »`); }
for (const f of lire('.')) if (/\.(keystore|jks|p12|mobileprovision)$|(^|\/)\.env$/.test(f) ) fautes.push(`${f} : ne va jamais dans le dépôt`);
if (fautes.length) { console.error(fautes.join('\n')); process.exit(1); } console.info('Rien d\'interdit.');
