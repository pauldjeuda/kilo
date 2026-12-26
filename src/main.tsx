import { Capacitor } from '@capacitor/core';
import { createRoot } from 'react-dom/client';
import App from './App';
import { demarrer } from './donnees/client';
import { charger } from './donnees/etats';
import { chercherMaj } from './donnees/maj';
import { Marque } from './ui/icones';

const racine = createRoot(document.getElementById('root')!);
const montrer = () => { if (Capacitor.isNativePlatform()) void import('@capacitor/splash-screen').then((s) => s.SplashScreen.hide()); };
/** La base ne s'ouvre pas : on le dit, on ne repart jamais d'une base vide à la place. */
const Illisible = () => <div style={{ padding: '90px 24px', display: 'grid', gap: 16, fontFamily: 'Manrope, system-ui, sans-serif' }}><Marque t={64} /><h1 style={{ fontSize: 27, margin: 0 }}>Kilo n'arrive pas à ouvrir vos données</h1><p style={{ margin: 0, lineHeight: 1.45 }}>Elles sont toujours sur ce téléphone. Fermez les autres applications, puis réessayez.</p><button type="button" className="btn plein" onClick={() => void ouvrir()}>Réessayer</button></div>;
async function ouvrir() {
  try { await demarrer(); await charger(); racine.render(<App />); void chercherMaj(); } catch (e) { console.error('Démarrage', e); await import('./ui/kilo.css'); racine.render(<Illisible />); }
  montrer();
}
void ouvrir();
