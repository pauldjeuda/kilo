import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Base } from '../../partage/base';
import type { Reglages } from './reglages';

const envoyer = async (url: string, jeton: string, corps: unknown) => { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` }, body: JSON.stringify(corps), signal: AbortSignal.timeout(15_000) }); if (!r.ok) throw new Error(`réponse ${r.status}`); return (await r.json().catch(() => ({}))) as { reference?: string }; };
export type Sms = { a: string; texte: string };
/** En essai, rien n'est envoyé : le code revient à l'application, qui l'affiche. Le contenu d'un SMS n'est jamais écrit dans les journaux. */
export async function envoyerSms(r: Reglages, l: Sms[]) { if (r.sms) for (const s of l) await envoyer(r.sms.url, r.sms.jeton, { to: s.a, message: s.texte }).catch((e: Error) => console.error('SMS non envoyé :', e.message)); }
/** Envoie au prestataire les paiements notés mais pas encore demandés. La clé évite de payer deux fois si l'envoi est répété. */
export async function demanderPaiements(r: Reglages, b: Base) {
  if (!r.paiement) return;
  for (const p of await b.liste('paiement', { etat: 'en_attente', reference: null })) try { const x = await envoyer(r.paiement.url, r.paiement.jeton, { key: p.cle, direction: p.sens === 'versement' ? 'payout' : 'collect', amount: p.montant, currency: 'XAF', operator: p.operateur, phone: p.telephone }); await b.modifier('paiement', p.id, { reference: x.reference ?? p.cle }); } catch (e) { console.error('Paiement à redemander :', p.cle, (e as Error).message); }
}
/** Le retour du prestataire n'est cru que s'il est signé avec notre secret. */
export function signatureValide(secret: string, corps: Buffer, signature: string | undefined) { const a = Buffer.from(createHmac('sha256', secret).update(corps).digest('hex')), b = Buffer.from(signature ?? ''); return a.length === b.length && timingSafeEqual(a, b); }
