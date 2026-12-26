import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Body, Catch, Controller, Get, Headers, HttpCode, HttpException, Inject, Module, Param, Post, Req, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { rateLimit } from 'express-rate-limit';
import type { Response } from 'express';
import helmet from 'helmet';
import { z } from 'zod';
import type { Base } from '../../partage/base';
import { preparer } from '../../partage/catalogue';
import { executer, Refus, type Contexte } from '../../partage/noyau';
import { echeances, nettoyer, paiementRecu, personne, REGLES, type Nom } from '../../partage/regles';
import { basePg, migrer, type Source } from './base';
import { demanderPaiements, signatureValide } from './exterieur';
import { verificateur, type Verifier } from './identite';
import type { Reglages } from './reglages';

/** Le lien entre les règles partagées et le monde réel. Les paiements partent après l'enregistrement, jamais pendant. */
export class Kilo {
  constructor(readonly base: Base, readonly reglages: Reglages, readonly heure: () => Date = () => new Date(), private readonly verifier: Verifier = verificateur(reglages.projet)) {}
  contexte(): Contexte {
    return { base: this.base, maintenant: this.heure, id: randomUUID, verifier: this.verifier, estAdmin: (e) => e === this.reglages.admin, paiementReel: !!this.reglages.paiement, payer: async () => ({ etat: this.reglages.paiement ? 'en_attente' : 'confirme', reference: null }) };
  }
  async appeler(nom: string, entree: unknown, jeton: string | null, cle?: string) {
    if (!Object.hasOwn(REGLES, nom)) throw new Refus('introuvable', 'Cette action n\'existe pas.');
    const c = this.contexte(); const regle = REGLES[nom as Nom]; const r = await executer(c, await personne(c, jeton), regle as never, entree, cle);
    if (regle.ecrit) void demanderPaiements(this.reglages, this.base); return r;
  }
  async entretien() { await echeances(this.contexte()); await nettoyer(this.contexte()); await demanderPaiements(this.reglages, this.base); }
}

const CODES: Record<Refus['code'], number> = { connexion: 401, interdit: 403, introuvable: 404, invalide: 400, etat: 409 };
@Catch()
class Erreurs implements ExceptionFilter {
  catch(e: unknown, h: ArgumentsHost) {
    const r = h.switchToHttp().getResponse<Response>(); if (e instanceof Refus) return void r.status(CODES[e.code]).json({ code: e.code, message: e.message });
    const s = e instanceof HttpException ? e.getStatus() : (e as { status?: number }).status ?? 500; if (s >= 500) console.error('Erreur', e instanceof Error ? e.stack : e); // le détail reste ici, jamais dans la réponse
    r.status(s).json({ message: s === 413 ? 'Ce fichier est trop lourd.' : s >= 500 ? 'Kilo a un problème. Réessayez dans un instant.' : 'Demande refusée.' });
  }
}
const zRetour = z.object({ key: z.string().max(200), status: z.enum(['success', 'failed']), reference: z.string().max(200).optional() });
@Controller()
class Api {
  constructor(@Inject(Kilo) private kilo: Kilo) {}
  @Get('sante') async sante() { await this.kilo.base.liste('compteur', {}, { limite: 1 }); return { etat: 'ok' }; }
  @Post('api/:nom') @HttpCode(200) async appeler(@Param('nom') nom: string, @Body() entree: unknown, @Headers('authorization') a?: string, @Headers('x-cle') cle?: string) {
    return { valeur: (await this.kilo.appeler(nom, entree, a?.startsWith('Bearer ') ? a.slice(7) : null, cle?.slice(0, 80))) ?? null };
  }
  @Post('paiement/retour') @HttpCode(200) async retour(@Req() q: { rawBody?: Buffer }, @Body() corps: unknown, @Headers('x-signature') s?: string) {
    const p = this.kilo.reglages.paiement; if (!p || !q.rawBody || !signatureValide(p.secret, q.rawBody, s)) throw new Refus('interdit', 'Signature refusée.');
    const r = zRetour.parse(corps); await paiementRecu(this.kilo.contexte(), { cle: r.key, etat: r.status === 'success' ? 'confirme' : 'echec', reference: r.reference ?? null }); return { recu: true };
  }
}
export async function creer(source: Source, reglages: Reglages, heure?: () => Date, verifier?: Verifier) {
  await migrer(source); const kilo = new Kilo(basePg(source), reglages, heure, verifier);
  await preparer(kilo.base, { stock: false, membres: [] }, new Date().toISOString());
  @Module({ controllers: [Api], providers: [{ provide: Kilo, useValue: kilo }] }) class Racine {}
  const app = await NestFactory.create<NestExpressApplication>(Racine, { rawBody: true, logger: ['error', 'warn'] });
  app.set('trust proxy', 1); app.use(helmet()); app.enableCors({ origin: reglages.origines, methods: ['GET', 'POST'], allowedHeaders: ['Content-Type', 'Authorization', 'X-Cle'], maxAge: 86400 }); app.useBodyParser('json', { limit: '3mb' });
  // au Cameroun, beaucoup de téléphones partagent la même adresse internet : les essais de mot de passe sont limités par Firebase, cette limite arrête les robots
  const limite = (minutes: number, limit: number) => rateLimit({ windowMs: minutes * 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Trop de demandes. Patientez une minute.' } });
  app.use('/api/ouvrir', limite(10, 120)); app.use('/api', limite(1, 1200)); app.useGlobalFilters(new Erreurs()); app.enableShutdownHooks();
  return { app, kilo };
}
