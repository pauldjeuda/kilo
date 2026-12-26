"""Parcourt Kilo comme une vraie personne, dans un navigateur, et signale tout ce qui déborde ou échoue.
Usage : npm run build:essai && npx vite preview --outDir dist-essai --port 4173 &  puis  python3 scripts/parcours.py [largeur] [hauteur] [dossier des captures]"""
import re, sys, pathlib
from playwright.sync_api import sync_playwright, expect
L, H = int((sys.argv + [390])[1]) if len(sys.argv) > 1 else 390, int(sys.argv[2]) if len(sys.argv) > 2 else 844
S = pathlib.Path(sys.argv[3] if len(sys.argv) > 3 else '/tmp/kilo'); S.mkdir(parents=True, exist_ok=True)
U = 'http://localhost:4173'; fautes = []; vus = []
MDP = 'papaye-verte-9'
PDF = {'name': 'permis.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4 essai'}
CONTROLE = """() => { const p=[...document.querySelectorAll('.ion-page.kilo')].filter(e=>!e.classList.contains('ion-page-hidden')&&e.offsetParent!==null).pop(); if(!p) return ['page vide']; const W=innerWidth,r=[]; const R=p.getBoundingClientRect();
 for(const e of p.querySelectorAll('*')){ const b=e.getBoundingClientRect(); if(!b.width||!b.height||e.closest('.puces')||e.closest('.surgit')||e.tagName==='IMG'||e.closest('svg')) continue; if(b.right>R.right+1.5||b.left<R.left-1.5) r.push('déborde : '+(e.className||e.tagName)+' '+(e.textContent||'').slice(0,30)); }
 for(const e of p.querySelectorAll('button,a')){ const b=e.getBoundingClientRect(); if(b.width&&(b.height<27||b.width<30)&&!e.closest('p')&&!e.closest('label')) r.push('trop petit : '+(e.textContent||e.ariaLabel).slice(0,30)+' '+Math.round(b.width)+'x'+Math.round(b.height)); if(!(e.textContent||'').trim()&&!e.ariaLabel) r.push('sans nom : '+e.outerHTML.slice(0,80)); if(e.scrollWidth>e.clientWidth+2&&!e.closest('.surgit')&&getComputedStyle(e).overflow!=='hidden') r.push('texte coupé : '+e.textContent.slice(0,40)); }
 for(const i of p.querySelectorAll('img')) if(i.complete&&!i.naturalWidth) r.push('image absente : '+i.src.slice(0,80));
 return [...new Set(r)]; }"""
with sync_playwright() as pw:
    nav = pw.chromium.launch(); ctx = nav.new_context(viewport={'width': L, 'height': H}, device_scale_factor=2, locale='fr-FR', timezone_id='Africa/Douala', has_touch=True); g = ctx.new_page(); g.set_default_timeout(6000)
    g.on('pageerror', lambda e: fautes.append(f'erreur : {e}')); g.on('console', lambda m: m.type == 'error' and fautes.append(f'console : {m.text[:200]}'))
    P = lambda: g.locator('.ion-page.kilo:not(.ion-page-hidden)').last
    def vue(nom):
        g.wait_for_timeout(650); g.screenshot(path=str(S / f'{len(vus):02d}-{nom}.png')); vus.append(nom); r = g.evaluate(CONTROLE)
        for x in r: fautes.append(f'{nom} : {x}')
    def b(t, exact=False): P().get_by_role('button', name=t, exact=exact).last.click(); g.wait_for_timeout(120)
    def lien(t): P().get_by_role('link', name=t).first.click(); g.wait_for_timeout(450)
    def champ(t, v): P().locator('input:not([type=checkbox]), textarea').and_(P().get_by_label(t)).last.fill(v)
    def titre(t): expect(P()).to_contain_text(t, timeout=6000)
    def confirmer(email): g.evaluate("""e => localStorage.setItem('essai.comptes', JSON.stringify(JSON.parse(localStorage.getItem('essai.comptes')).map(c => c.email === e || c.futur === e ? { ...c, verifie: true, email: c.futur ?? c.email, futur: undefined } : c)))""", email)
    def compte(email, nom=None, quoi='Vendre et acheter', org=None, num='691234567'):
        b('Créer un compte'); titre('Créez votre compte'); champ('Adresse e-mail', email); champ('Choisissez un mot de passe', MDP); P().locator('input[type=checkbox]').check()
        if len(vus) < 12: vue('Inscription')
        b('Créer mon compte'); titre('Confirmez votre e-mail')
        if len(vus) < 12: vue('ConfirmerEmail')
        confirmer(email); b("J'ai confirmé"); titre('Vous venez pour quoi' if nom else 'Compte')
        if nom:
            P().get_by_role('radio', name=re.compile(quoi)).click(); vue('Profil'); b('Continuer'); champ('Votre nom', nom); champ('Téléphone', num); P().get_by_label('quartier').select_option('Bépanda')
            if org: champ("Nom de l'entreprise", org); champ('RCCM', 'RC/DLA/2026/B/042'); champ('NIU', 'M0123456789')
            P().locator('input[type=checkbox]').check(); vue('Informations'); b('Commencer'); g.wait_for_timeout(600)
    def changer(nom):
        g.goto(U + '/compte'); g.wait_for_selector('.kilo'); g.wait_for_timeout(450); lien('Changer de compte'); P().get_by_role('radio', name=re.compile(nom)).click(); g.wait_for_timeout(700)
    def autre(): aller('/comptes'); b('Ouvrir un autre compte'); titre('Connectez-vous')
    def aller(c): g.goto(U + c); g.wait_for_selector('.kilo'); g.wait_for_timeout(450)

    g.goto(U); g.wait_for_selector('.kilo'); vue('Decouvrir1'); b('Continuer'); vue('Decouvrir2'); b('Continuer'); vue('Decouvrir3'); b('Continuer'); vue('Connexion'); b('Mot de passe oublié'); vue('MotDePasseOublie'); champ('Adresse e-mail', 'awa@essai.test'); b('Recevoir le lien'); titre('Regardez vos e-mails'); vue('MotDePasseEnvoye'); b('Se connecter'); titre('Connectez-vous'); b('Créer un compte'); lien('En savoir plus'); vue('Confidentialite'); b('Retour'); g.wait_for_timeout(500); b('Retour'); g.wait_for_timeout(500)
    compte('awa@essai.test', 'Awa Ngono'); titre('Prêt à livrer'); vue('Accueil')
    # l'application rouverte : le menu doit répondre tout de suite
    aller('/'); titre('Prêt à livrer'); lien('Compte'); titre('Awa Ngono'); lien('Accueil'); titre('Prêt à livrer'); lien('Panier'); titre('Rien ici'); lien('Accueil'); titre('Prêt à livrer')
    # vendre
    lien('Vendre'); vue('Vendre'); P().get_by_role('button', name=re.compile("Sachets d'eau")).click(); g.wait_for_timeout(500); vue('VendreQuantite'); b('Continuer'); titre('Où et quand'); b('Vérifier'); titre('repère'); champ('Un repère', 'Après la pharmacie, portail vert'); vue('VendreLieu'); b('Vérifier'); titre('Tout est bon'); vue('VendreRecap'); b("Faire venir l'équipe"); titre('Passage prévu'); vue('Collecte')
    # l'administration prépare l'équipe, qui se connecte ensuite avec son adresse
    autre(); titre('Déjà ouverts ici'); vue('ConnexionComptes'); g.evaluate("localStorage.setItem('essai.google', 'admin@essai.test')"); b('Continuer avec Google'); titre('Première visite'); vue('Accord'); P().locator('input[type=checkbox]').check(); b('Créer mon compte'); titre('Activité')
    aller('/admin/membres'); b('Ajouter un membre'); champ('Nom', 'Équipe de Bépanda'); champ('Adresse e-mail', 'equipe@essai.test'); champ('Téléphone', '670000002'); vue('MembreNouveau'); b('Ajouter', True); titre('pas encore connecté')
    autre(); compte('equipe@essai.test')
    changer('Équipe de Bépanda'); vue('Tournee')
    if P().get_by_text('Awa N.').count() == 0: b('Prochains jours'); g.wait_for_timeout(300)
    lien('Awa N.'); vue('Arret'); b("J'y vais"); vue('Depart'); b('Je pars maintenant'); titre('Avant de peser'); [c.check() for c in P().locator('input[type=checkbox]').all()]; vue('ArretPret'); b('Peser', True); titre('kg lus'); champ('Poids en kilos', '8'); titre('prenez la balance en photo'); vue('PeserEcart'); champ('Poids en kilos', '4,8'); vue('Peser'); b('Envoyer le poids'); g.wait_for_timeout(500)
    changer('Awa Ngono'); vue('AccueilNotif'); P().get_by_role('button', name=re.compile('Notifications')).click(); vue('Notifications'); b(re.compile('à confirmer')); titre('Vous recevez'); vue('Confirmer'); b('Repeser'); vue('Litige'); b('Repeser'); g.wait_for_timeout(500); vue('CollecteRepeser')
    changer('Équipe de Bépanda'); aller('/pesees'); vue('Pesees'); lien('Awa Ngono'); titre('conteste'); vue('ArretConteste'); [c.check() for c in P().locator('input[type=checkbox]').all()]; b('Peser', True); g.wait_for_timeout(500); champ('Poids en kilos', '4,9'); b('Envoyer le poids'); g.wait_for_timeout(500)
    changer('Awa Ngono'); aller('/gains'); vue('GainsEnCours'); lien('Sachets'); titre('294'); b("D'accord"); titre('Reçu sur'); vue('Recu'); b('Voir mes gains'); titre('294'); vue('Gains')
    # acheter
    aller('/explorer'); vue('Explorer'); b('Trier et filtrer'); vue('Filtres'); b('Moins cher'); b(re.compile('Voir')); b('Plastiques', True); g.wait_for_timeout(400); vue('Plastiques'); aller('/explorer/metal'); vue('Metaux'); aller('/explorer/poubelle'); vue('Poubelles'); aller('/recherche'); champ('Chercher un produit', 'bouteil'); vue('Recherche')
    aller('/article/sachet'); P().get_by_label('Quantité').fill('5'); P().get_by_label('Quantité').blur(); vue('FicheSachet'); b('Ajouter au panier'); titre('Mon panier'); vue('Panier'); b('Commander', True); titre('Ajouter une adresse'); vue('Commander'); b(re.compile('Ajouter une adresse')); champ("Nom de l'adresse", 'Atelier Pavés Wouri'); P().get_by_label('Quartier').select_option('Bonabéri'); champ('Comment vous trouver', 'Derrière le marché, portail noir'); vue('AdresseNouvelle'); b("Enregistrer l'adresse"); g.wait_for_timeout(600); titre('Atelier'); b(re.compile('Une seule fois')); P().get_by_role('radio', name=re.compile('Chaque jour')).click(); titre('Économisez'); vue('Frequence'); b('Regrouper'); g.wait_for_timeout(300); titre('30 kg'); b('Garder ce choix'); g.wait_for_timeout(500); b(re.compile('MTN|Orange')); vue('Paiement'); b(re.compile('Choisir')); g.wait_for_timeout(500); vue('CommanderPret'); b('Confirmer la commande'); titre('Commande confirmée'); vue('Validee'); b('Suivre la livraison'); titre('Livraison prévue'); vue('Suivi')
    aller('/abonnements'); titre('Prochaines livraisons'); vue('Abonnements'); b(re.compile('Changer le jour')); vue('AboJour'); g.keyboard.press('Escape'); g.evaluate("dispatchEvent(new Event('kilo:retour'))"); g.wait_for_timeout(300); assert P().get_by_role('dialog').count() == 0
    aller('/article/bac120'); b('Bleu', True); vue('FicheBac'); b('Favori'); b('Ajouter au panier'); titre('Mon panier'); b('Retirer Bac 120 litres'); vue('Retirer'); b('Retirer', True); titre('Rien ici'); vue('PanierVide'); aller('/favoris'); vue('Favoris')
    changer('Équipe de Bépanda'); aller('/livraisons'); titre('Je pars livrer'); vue('LivraisonsCharger'); b('Je pars livrer'); b('Je pars maintenant'); titre("J'ai livré"); vue('LivraisonsRoute')
    changer('Awa Ngono'); aller('/commandes'); vue('Commandes'); lien('Commande 2001'); titre('Arrivée prévue'); vue('SuiviRoute'); changer('Équipe de Bépanda'); aller('/livraisons'); b('En route'); b("J'ai livré"); titre('Paiement reçu')
    changer('Awa Ngono'); aller('/commandes'); lien('Commande 2001'); titre('À payer'); vue('Reception'); b('Un problème'); champ('Expliquez', 'Il manque un sac'); vue('Probleme'); b('Envoyer', True); titre('Il manque un sac'); b(re.compile('Payer')); titre('Terminée et payée'); P().get_by_role('radio', name='5 sur 5').click(); vue('SuiviAvis'); b('Publier'); titre('Merci'); aller('/avis/sachet'); titre('Awa N.'); vue('Avis')
    # pétrole
    aller('/petrole'); vue('Petrole'); aller('/lots'); g.wait_for_timeout(300); assert '/accueil' in g.url, 'un particulier a vu les lots'
    def nouveau(email, nom, org): autre(); compte(email, nom, 'pétrole', org)
    nouveau('paul@essai.test', 'Paul Mbarga', 'Dépôt Bassa'); titre('Mon permis'); vue('Permis'); aller('/ceder'); champ('Quantité', '8'); P().get_by_label('Quartier').select_option('Bonabéri'); champ('Lieu précis', 'Quai 3, porte B'); P().locator('input[type=checkbox]').check(); vue('Ceder'); b('Publier le lot'); titre('Aucune offre'); vue('LotMien')
    nouveau('rose@essai.test', 'Rose Etame', 'Sahel Énergie'); champ('Numéro du permis', 'PE-2026-0187'); champ('Valable', '2028-05-01'); P().locator('input[type=file]').first.set_input_files(PDF); g.wait_for_timeout(300); vue('PermisRempli'); b('Envoyer pour contrôle'); titre('En cours de contrôle'); vue('PermisAttente'); aller('/lots'); titre('Permis en cours'); vue('LotsFermes')
    changer('Administration'); vue('Activite'); aller('/admin/permis'); vue('AdminPermis'); b(re.compile('Sahel')); [c.check() for c in P().locator('input[type=checkbox]').all()]; champ('Second avis', 'Jean Mbida'); vue('AdminPermisUn'); b("Ouvrir l'accès"); titre('Vérifié'); aller('/admin/prix'); P().get_by_label("Sachets d'eau, achat").fill('65'); vue('AdminPrix'); b('Enregistrer les prix'); g.wait_for_timeout(300); b('Ajouter', True); vue('Balance'); g.evaluate("dispatchEvent(new Event('kilo:retour'))")
    for c, n in (('/admin/stock', 'Stock'), ('/admin/membres', 'Membres'), ('/admin/clients', 'Clients'), ('/admin/registre', 'Registre'), ('/admin/journal', 'Journal')): aller(c); vue(n)
    titre('Journal intact')
    changer('Rose Etame'); aller('/lots'); titre('Boues de pétrole'); vue('Lots'); lien('Boues'); vue('Lot'); assert 'Quai 3' not in P().inner_text(); b('Faire une offre'); champ('Montant', '250000'); champ("Date d'enlèvement", '2027-06-08'); vue('Offre'); b("Envoyer l'offre"); titre('Votre offre')
    changer('Paul Mbarga'); aller('/manifestes'); vue('MesLots'); lien('Boues'); titre('Offres reçues'); vue('LotOffres'); b('Accepter'); titre('Numéro du manifeste'); champ('Numéro du manifeste', 'MT-2027-0042'); vue('ManifesteVide'); b('Enregistrer le numéro'); titre('Délivré'); b('Signer la remise'); titre('À signer par Sahel'); vue('Manifeste')
    changer('Rose Etame'); aller('/manifestes'); lien('Boues'); b('Signer le chargement'); titre('Signer la réception'); b('Signer la réception'); g.wait_for_timeout(500); vue('ManifesteFini')
    aller('/compte'); vue('Compte'); aller('/comptes'); vue('Comptes'); aller('/donnees'); vue('Donnees'); aller('/securite'); vue('Securite'); b(re.compile('^Mot de passe')); vue('SecuritePreuve'); champ('mot de passe actuel', MDP); b('Continuer', True); titre('Nouveau mot de passe'); vue('SecuriteMotDePasse'); g.evaluate("dispatchEvent(new Event('kilo:retour'))"); aller('/aide'); vue('Aide'); aller('/moyens'); vue('Moyens')
    g.reload(); g.wait_for_selector('.kilo'); aller('/manifestes'); titre('Reçu')
    aller('/donnees'); b('Supprimer mon compte'); vue('Supprimer'); champ('mot de passe actuel', MDP); P().get_by_role('dialog').get_by_role('button', name='Supprimer mon compte').click(); titre('Connectez-vous'); assert 'rose@essai.test' not in g.evaluate("localStorage.getItem('essai.comptes') + localStorage.getItem('kilo.base')"), 'adresse encore gardée'; nav.close()
print(len(vus), 'écrans vus à', L, 'x', H); print('\n'.join(dict.fromkeys(fautes)) or 'Aucune faute'); sys.exit(bool(fautes))
