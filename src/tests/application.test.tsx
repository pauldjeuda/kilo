import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import App from '../App';
import { lireRelease } from '../donnees/maj';
import { csv } from '../donnees/fichiers';
import { demarrer, lireReglage } from '../donnees/client';
import { accueil } from '../donnees/etats';

beforeAll(async () => { await demarrer(); accueil.mettre({ vu: true }); });
describe('application', () => {
  it('ouvre un compte du premier écran à l\'accueil', async () => {
    render(<App />); await screen.findByText('Entrez votre numéro'); fireEvent.click(screen.getByText('Recevoir le code')); await screen.findByText(/9 chiffres/);
    fireEvent.change(screen.getByLabelText(/Téléphone/), { target: { value: '691234567' } }); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByText('Recevoir le code'));
    const code = (await screen.findByText(/Votre code : \d{4}/)).textContent!.slice(-4); fireEvent.change(screen.getByLabelText('Code à 4 chiffres'), { target: { value: code } });
    await waitFor(async () => expect(await lireReglage('jeton')).toBeTruthy()); await screen.findByText('Vous venez pour quoi ?');
  });
});
describe('mise à jour', () => {
  const url = 'https://github.com/pauldjeuda/kilo/releases/download/v1.0.7/Kilo-v1.0.7.apk'; const r = { tag_name: 'v1.0.7', assets: [{ name: 'Kilo-v1.0.7.apk', browser_download_url: url, size: 9, digest: `sha256:${'a'.repeat(64)}` }] };
  it('accepte une publication complète', () => expect(lireRelease(r)).toMatchObject({ code: 7, url }));
  it('refuse un essai, une autre adresse, une empreinte absente', () => { expect(lireRelease({ ...r, prerelease: true })).toBeNull(); expect(lireRelease({ ...r, assets: [{ ...r.assets[0], browser_download_url: 'https://ailleurs.example/Kilo-v1.0.7.apk' }] })).toBeNull(); expect(lireRelease({ ...r, assets: [{ ...r.assets[0], digest: undefined }] })).toBeNull(); });
});
it('écrit un tableau sans formule cachée', () => expect(csv([{ nom: '=1+1', kg: 4.8 }])).toBe('\uFEFFnom;kg\r\n\'=1+1;4,8'));
