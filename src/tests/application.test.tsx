import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import App from '../App';
import { lireRelease } from '../donnees/maj';
import { csv } from '../donnees/fichiers';
import { demarrer, lireReglage } from '../donnees/client';
import { phrase, verifierSaisie } from '../donnees/identite';
import { accueil } from '../donnees/etats';

beforeAll(async () => { await demarrer(); accueil.mettre({ vu: true }); });
describe('application', () => {
  it('ouvre un compte du premier écran à l\'accueil', async () => {
    render(<App />); await screen.findByText('Connectez-vous'); fireEvent.click(screen.getByText('Créer un compte')); await screen.findByText('Créez votre compte');
    const ecrire = (n: RegExp, value: string) => fireEvent.change(screen.getAllByLabelText(n).at(-1)!, { target: { value } }); const creer = () => fireEvent.click(screen.getByText('Créer mon compte'));
    ecrire(/Adresse e-mail/, 'awa'); creer(); await screen.findByText(/adresse e-mail complète/); ecrire(/Adresse e-mail/, 'awa@essai.test'); ecrire(/Choisissez un mot/, 'court'); creer(); await screen.findByText(/8 caractères au moins\.$/);
    ecrire(/Choisissez un mot/, 'papaye-verte-9'); fireEvent.click(screen.getByRole('checkbox')); creer(); await screen.findByText('Confirmez votre e-mail');
    fireEvent.click(screen.getByText('J\'ai confirmé')); await screen.findByText(/pas encore confirmée/); expect(await lireReglage('jeton')).toBeFalsy();
    localStorage.setItem('essai.comptes', localStorage.getItem('essai.comptes')!.replace('"verifie":false', '"verifie":true')); fireEvent.click(screen.getByText('J\'ai confirmé'));
    await waitFor(async () => expect(await lireReglage('jeton')).toBeTruthy()); await screen.findByText('Vous venez pour quoi ?');
  });
});
describe('connexion', () => {
  it('traduit les erreurs de Firebase en phrases simples', () => { expect(phrase({ code: 'auth/invalid-credential', message: 'x' })).toMatch(/incorrect/); expect(phrase(new Error('auth/network-request-failed'))).toMatch(/internet/); expect(phrase({ code: 'email-already-in-use', message: '' })).toMatch(/déjà un compte/); expect(phrase(new Error('???'))).toMatch(/n'a pas abouti/); });
  it('refuse les mots de passe trop simples', () => { expect(verifierSaisie('a@b.cm', '11111111')).toMatch(/deviner/); expect(verifierSaisie('a@b.cm', 'motdepasse')).toMatch(/deviner/); expect(verifierSaisie('a@b.cm', 'papaye-verte-9')).toBe(''); });
});
describe('mise à jour', () => {
  const url = 'https://github.com/pauldjeuda/kilo/releases/download/v1.0.7/Kilo-v1.0.7.apk'; const r = { tag_name: 'v1.0.7', assets: [{ name: 'Kilo-v1.0.7.apk', browser_download_url: url, size: 9, digest: `sha256:${'a'.repeat(64)}` }] };
  it('accepte une publication complète', () => expect(lireRelease(r)).toMatchObject({ code: 7, url }));
  it('refuse un essai, une autre adresse, une empreinte absente', () => { expect(lireRelease({ ...r, prerelease: true })).toBeNull(); expect(lireRelease({ ...r, assets: [{ ...r.assets[0], browser_download_url: 'https://ailleurs.example/Kilo-v1.0.7.apk' }] })).toBeNull(); expect(lireRelease({ ...r, assets: [{ ...r.assets[0], digest: undefined }] })).toBeNull(); });
});
it('écrit un tableau sans formule cachée', () => expect(csv([{ nom: '=1+1', kg: 4.8 }])).toBe('\uFEFFnom;kg\r\n\'=1+1;4,8'));
