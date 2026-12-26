"""Ce que le parcours principal ne touche pas : annulations, refus, photos, exports, profils. Puis un robot appuie sur chaque bouton de chaque écran.
Usage : comme parcours.py"""
import io, re, sys, struct, zlib
from playwright.sync_api import sync_playwright, expect
U = 'http://localhost:4173'; fautes = []; faits = []
def png(w=900, h=700):
    l = b''.join(b'\0' + bytes((x * y) % 251 for x in range(w * 3)) for y in range(h)); c = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + c(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + c(b'IDAT', zlib.compress(l)) + c(b'IEND', b'')
MDP = 'papaye-verte-9'
IMG = {'name': 'photo.png', 'mimeType': 'image/png', 'buffer': png()}
with sync_playwright() as pw:
    nav = pw.chromium.launch(); ctx = nav.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR', timezone_id='Africa/Douala', has_touch=True, accept_downloads=True); g = ctx.new_page(); g.set_default_timeout(6000)
    g.on('pageerror', lambda e: fautes.append(f'{g.url} erreur : {e}')); g.on('console', lambda m: m.type == 'error' and 'ERR_UNKNOWN_URL_SCHEME' not in m.text and fautes.append(f'{g.url} console : {m.text[:160]}'))
    P = lambda: g.locator('.ion-page.kilo:not(.ion-page-hidden)').last
    def b(t, exact=False): P().get_by_role('button', name=t, exact=exact).last.click(); g.wait_for_timeout(200)
    def lien(t): P().get_by_role('link', name=t).first.click(); g.wait_for_timeout(450)
    def champ(t, v): P().locator('input:not([type=checkbox]), textarea').and_(P().get_by_label(t)).last.fill(v)
    def titre(t): expect(P()).to_contain_text(t, timeout=6000)
    def aller(c): g.goto(U + c); g.wait_for_selector('.kilo'); g.wait_for_timeout(450)
    def ok(t): faits.append(t)
    def confirmer(email): g.evaluate("""e => localStorage.setItem('essai.comptes', JSON.stringify(JSON.parse(localStorage.getItem('essai.comptes')).map(c => c.email === e || c.futur === e ? { ...c, verifie: true, email: c.futur ?? c.email, futur: undefined } : c)))""", email)
    def autre(): aller('/comptes'); b('Ouvrir un autre compte'); titre('Connectez-vous')
    def inscrire(email): b('Créer un compte'); titre('Créez votre compte'); champ('Adresse e-mail', email); champ('Choisissez un mot de passe', MDP); P().locator('input[type=checkbox]').check(); b('Créer mon compte'); titre('Confirmez votre e-mail'); confirmer(email); b("J'ai confirmé"); g.wait_for_timeout(700)
    def google(email): g.evaluate("e => localStorage.setItem('essai.google', e)", email); b('Continuer avec Google'); g.wait_for_timeout(600)
    def message(t): expect(g.locator('.message')).to_contain_text(t)
    def compte(email, nom, quoi='Vendre et acheter', org=None):
        inscrire(email)
        P().get_by_role('radio', name=re.compile(quoi)).click(); b('Continuer'); champ('Votre nom', nom); champ('Téléphone', '691234567'); P().get_by_label('quartier').select_option('Akwa')
        if org: champ("Nom de l'entreprise", org); champ('RCCM', 'RC/1'); champ('RCCM', 'RC/DLA/1'); champ('NIU', 'M01234')
        P().locator('input[type=checkbox]').check(); b('Commencer'); g.wait_for_timeout(700)
    def changer(nom): aller('/comptes'); P().get_by_role('radio', name=re.compile(nom)).click(); g.wait_for_timeout(700)
    def vendre(photo=False, m="Sachets d'eau"):
        aller('/vendre'); b(re.compile(m)); g.wait_for_timeout(400)
        if photo: P().locator('input[type=file]').first.set_input_files(IMG); titre('Photo ajoutée')
        b('Continuer'); champ('Un repère', 'Portail vert'); b('Vérifier'); titre('Tout est bon'); b("Faire venir l'équipe"); titre('Passage prévu')
    def acheter(ref='sachet'): aller(f'/article/{ref}'); b('Ajouter au panier'); titre('Mon panier'); b('Commander', True); g.wait_for_timeout(500)
    def arret(nom): 
        aller('/tournee')
        if P().get_by_text(nom).count() == 0: b('Prochains jours')
        lien(nom)
    g.goto(U); g.wait_for_selector('.kilo'); b('Passer')
    # connexion : refus, adresse mal tapée, puis inscription
    b('Se connecter'); titre('adresse e-mail complète'); champ('Adresse e-mail', 'personne@essai.test'); b('Se connecter'); titre('Tapez votre mot de passe'); champ('Mot de passe', 'faux-mot-9'); b('Se connecter'); titre('incorrect'); titre('utilisez le bouton Google'); ok('mauvais mot de passe')
    b('Créer un compte'); b('Continuer avec Google'); message('Cochez'); champ('Adresse e-mail', 'fausse@essai.test'); champ('Choisissez un mot de passe', '12345678'); b('Créer mon compte'); titre('trop facile'); champ('Choisissez un mot de passe', MDP); P().get_by_role('button', name='Voir').click(); assert P().locator('input').and_(P().get_by_label('Choisissez un mot de passe')).get_attribute('type') == 'text'; P().locator('input[type=checkbox]').check(); b('Créer mon compte'); titre('Confirmez votre e-mail'); b("J'ai confirmé"); message('pas encore confirmée'); b("Changer d'adresse"); titre('Créez votre compte'); assert 'fausse@' not in g.evaluate("localStorage.getItem('essai.comptes')"); ok('adresse à corriger, rien ne reste')
    b('Retour'); g.wait_for_timeout(500); google('curieux@essai.test'); titre('Première visite'); b('Ne pas créer de compte'); titre('Connectez-vous'); assert 'curieux@' not in g.evaluate("localStorage.getItem('essai.comptes') + localStorage.getItem('kilo.base')"); ok('accord refusé avec Google, rien ne reste')
    # une personne de la version 1.0 (numéro de téléphone) garde tout
    compte('awa@essai.test', 'Awa Ngono'); vendre(); g.evaluate("""() => { const b = JSON.parse(localStorage.getItem('kilo.base')); const u = JSON.stringify(b).includes('awa@essai.test'); if (!u) throw new Error('base'); const vider = (x) => { if (Array.isArray(x)) x.forEach(vider); else if (x && typeof x === 'object') { if (x.email === 'awa@essai.test') { x.email = null; x.identite = null; } Object.values(x).forEach(vider); } }; vider(b); localStorage.setItem('kilo.base', JSON.stringify(b)); localStorage.setItem('essai.comptes', '[]'); localStorage.removeItem('essai.moi'); localStorage.removeItem('kilo.comptes'); }""")
    aller('/'); titre('Le numéro ne sert plus'); google('awa@essai.test'); titre('Prêt à livrer'); aller('/gains'); lien('Sachets'); titre('Passage prévu'); b('Annuler la collecte'); b('Annuler', True); titre('Collecte annulée'); ok('compte de la version 1.0 relié sans rien perdre')
    # sécurité : mot de passe créé après Google, changement d'adresse, mauvais compte Google
    aller('/securite'); b(re.compile('^Mot de passe')); google_ici = lambda: (b('Confirmer avec Google'), g.wait_for_timeout(600)); g.evaluate("localStorage.setItem('essai.google', 'autre@essai.test')"); google_ici(); titre("Ce n'est pas le compte ouvert ici"); g.evaluate("localStorage.setItem('essai.google', 'awa@essai.test')"); google_ici(); titre('Créer un mot de passe'); champ('Nouveau mot de passe', 'court'); b('Enregistrer'); titre('8 caractères'); champ('Nouveau mot de passe', MDP); b('Enregistrer'); message('Mot de passe enregistré'); ok('mot de passe ajouté à un compte Google')
    b("Changer d'adresse e-mail"); champ('mot de passe actuel', 'faux-mot-9'); b('Continuer', True); titre('incorrect'); champ('mot de passe actuel', MDP); b('Continuer', True); titre('Nouvelle adresse'); champ('Nouvelle adresse', 'awa@essai.test'); b('Envoyer le lien'); titre('déjà votre adresse'); champ('Nouvelle adresse', 'awa2@essai.test'); b('Envoyer le lien'); titre('Confirmez la nouvelle adresse'); confirmer('awa2@essai.test')
    aller('/compte'); b('Se déconnecter'); P().get_by_role('dialog').get_by_role('button', name='Se déconnecter').click(); titre('Connectez-vous'); champ('Adresse e-mail', 'awa2@essai.test'); champ('Mot de passe', MDP); b('Se connecter'); titre('Prêt à livrer'); aller('/compte'); titre('awa2@essai.test'); b(re.compile('Connexion et')) if P().get_by_role('button', name=re.compile('Connexion et')).count() else lien('Connexion et'); titre('awa2@essai.test'); b('Relier Google'); champ('mot de passe actuel', MDP); b('Continuer', True); message('déjà relié'); ok('changement d\'adresse, déconnexion, retour')
    autre(); google('admin@essai.test'); P().locator('input[type=checkbox]').check(); b('Créer mon compte'); titre('Activité'); aller('/admin/membres'); b('Ajouter un membre'); champ('Nom', 'Équipe de Bépanda'); champ('Adresse e-mail', 'equipe@essai.test'); champ('Téléphone', '670000002'); b('Ajouter', True); titre('pas encore connecté'); autre(); inscrire('equipe@essai.test'); titre('Compte'); ok('équipe préparée par e-mail')
    changer('Administration'); aller('/admin/clients'); champ('Chercher', 'awa'); g.wait_for_timeout(400); P().get_by_role('switch', name='Awa Ngono').click(); g.wait_for_timeout(300); b('Bloquer', True); message('raison'); champ('La raison', 'Essai de blocage'); b('Bloquer', True); message('bloqué'); g.wait_for_timeout(300); changer('Awa Ngono'); titre('Connectez-vous'); champ('Adresse e-mail', 'awa2@essai.test'); champ('Mot de passe', MDP); b('Se connecter'); message('fermé'); P().get_by_role('radio', name=re.compile('Administration')).click(); titre('Activité'); aller('/admin/clients'); P().get_by_role('switch', name='Awa Ngono').click(); message('rouvert'); autre(); champ('Adresse e-mail', 'awa2@essai.test'); champ('Mot de passe', MDP); b('Se connecter'); titre('Prêt à livrer'); ok('client bloqué puis rouvert')
    vendre(photo=True); b('Annuler la collecte'); b('Annuler', True); titre('Collecte annulée'); ok('collecte annulée')
    vendre(photo=True); changer('Équipe de Bépanda'); arret('Awa N.'); b("J'y vais"); b('Je pars maintenant'); titre('Avant de peser'); expect(P().get_by_alt_text('Photo envoyée')).to_be_visible(); assert P().get_by_role('button', name='Peser').is_disabled(); b('Refuser'); champ('La raison', 'Sachets mouillés'); P().get_by_role('dialog').locator('input[type=file]').first.set_input_files(IMG); g.wait_for_timeout(500); P().get_by_role('dialog').get_by_role('button', name='Refuser').click(); g.wait_for_timeout(600); changer('Awa Ngono'); aller('/gains'); lien('Sachets'); titre('Sachets mouillés'); ok('matière refusée avec photo')
    vendre(m='Canettes'); changer('Équipe de Bépanda')
    for i in range(2):
        arret('Awa N'); 
        if i == 0: b("J'y vais"); b('Je pars maintenant')
        titre('Avant de peser'); [x.check() for x in P().locator('input[type=checkbox]').all()]; b('Peser', True); g.wait_for_timeout(400); champ('Poids en kilos', '9'); assert P().get_by_role('button', name='Envoyer le poids').is_disabled(); P().locator('input[type=file]').first.set_input_files(IMG); g.wait_for_timeout(500); b('Envoyer le poids'); g.wait_for_timeout(500); changer('Awa Ngono'); aller('/gains'); lien('Canettes'); titre('Vous recevez'); b('Repeser'); b('Repeser' if i == 0 else 'Tout arrêter'); g.wait_for_timeout(600)
        if i == 0: changer('Équipe de Bépanda')
    titre('Collecte close'); ok('deux désaccords, écart avec photo')
    acheter(); b(re.compile('Ajouter une adresse')); champ("Nom de l'adresse", 'Atelier'); P().get_by_label('Quartier').select_option('Akwa'); champ('Comment vous trouver', 'Portail noir'); b("Enregistrer l'adresse"); g.wait_for_timeout(500); b('Confirmer la commande'); titre('Commande confirmée'); b('Suivre'); titre('Livraison prévue'); b('Annuler la commande'); b('Annuler', True); titre('Commande annulée'); ok('commande annulée')
    acheter('bin25'); b('Confirmer la commande'); titre('Commande confirmée'); changer('Équipe de Bépanda'); aller('/livraisons'); b('Je pars livrer'); b('Je pars maintenant'); titre("J'ai livré"); b('Client absent'); champ('La raison', 'Client absent'); b('Rapporter', True); titre('Aucune livraison'); changer('Awa Ngono'); aller('/commandes'); b('Terminées'); lien('Commande 2002'); titre('Commande annulée'); ok('livraison rapportée')
    acheter('pet'); b(re.compile('Une seule fois')); P().get_by_role('radio', name=re.compile('Chaque jour')).click(); b('Garder ce choix'); g.wait_for_timeout(400); b('Confirmer la commande'); titre('Commande confirmée'); aller('/abonnements'); b(re.compile('Changer la quantité')); champ('Kilos', '7'); b('Enregistrer', True); titre('7'); b('Sauter la prochaine'); b('Arrêter'); b('Arrêter', True); titre('Aucun abonnement'); ok('abonnement changé, sauté, arrêté')
    aller('/adresses'); b('Retirer Atelier'); titre("Nom de l'adresse"); aller('/moyens'); b('Changer le numéro MTN'); champ('Numéro MTN', '677000001'); b('Garder'); titre('6 77 00 00 01'); ok('adresse et numéro')
    aller('/donnees')
    with g.expect_download() as d: b('Recevoir une copie')
    t = open(d.value.path(), encoding='utf8').read(); assert '"nom": "Awa Ngono"' in t; ok('copie des données'); P().get_by_role('switch').first.click(); g.wait_for_timeout(400); assert P().get_by_role('switch').first.get_attribute('aria-checked') == 'false'; P().get_by_role('switch').last.click()
    aller('/informations/client'); b('Changer de profil'); titre('Vous venez pour quoi'); P().get_by_role('radio', name=re.compile('Entreprise')).click(); b('Continuer'); champ("Nom de l'entreprise", 'Pavés Wouri'); champ('RCCM', 'RC/DLA/9'); champ('NIU', 'M0099'); b('Enregistrer'); titre('Livrer à'); aller('/compte'); titre('Pavés Wouri'); ok('changement de profil')
    changer('Administration'); aller('/admin/membres'); b('Ajouter un membre'); champ('Nom', 'Serge'); champ('Adresse e-mail', 'serge@essai.test'); champ('Téléphone', '670000009'); b('Ajouter', True); titre('Serge'); P().get_by_role('switch', name='Serge').click(); g.wait_for_timeout(400); assert P().get_by_role('switch', name='Serge').get_attribute('aria-checked') == 'false'; ok('membre ajouté puis fermé')
    aller('/admin/stock'); b(re.compile('Bouchons')); champ('Kilos', '40,5'); champ('Raison', 'Inventaire'); b('Enregistrer'); titre('40,5'); ok('stock corrigé'); aller('/admin/prix'); P().get_by_label('Canettes, achat').fill(''); b('Enregistrer les prix'); expect(g.locator('.message')).to_contain_text("prix d'achat"); P().get_by_label('Canettes, achat').fill('90'); b('Enregistrer les prix'); g.wait_for_timeout(400); b(re.compile('Balance B-07')); champ("Vérifiée jusqu'au", '2020-01-01'); b('Enregistrer', True); titre('Expirée'); ok('prix et balance')
    changer('Awa Ngono'); aller('/notifications'); titre('Canettes : le prix monte'); vendre(); changer('Équipe'); arret('Pavés|Awa'.split('|')[1]); b("J'y vais"); b('Je pars maintenant'); [x.check() for x in P().locator('input[type=checkbox]').all()]; b('Peser', True); titre('Aucune balance vérifiée'); ok('balance expirée bloquée')
    # le robot : tous les écrans, tous les boutons, pour chaque rôle
    ROUTES = {'Awa Ngono': ['/accueil', '/recherche', '/explorer', '/explorer/plastique', '/explorer/metal', '/explorer/poubelle', '/article/sachet', '/article/bac120', '/article/inconnu', '/avis/bac120', '/favoris', '/panier', '/commander', '/commander/adresse', '/commander/frequence', '/commander/paiement', '/commandes', '/commande/inconnue', '/reception/x', '/abonnements', '/adresses', '/moyens', '/vendre', '/vendre/quantite', '/vendre/lieu', '/vendre/recap', '/collecte/x', '/confirmer/x', '/recu/x', '/gains', '/petrole', '/compte', '/comptes', '/notifications', '/donnees', '/aide', '/confidentialite', '/profil', '/informations/client', '/nimporte', '/securite', '/connexion', '/inscription', '/mot-de-passe', '/accord', '/confirmer-email'],
              'Équipe': ['/tournee', '/pesees', '/peser/x', '/arret/x', '/livraisons', '/compte', '/notifications', '/donnees', '/admin/activite'], 'Administration': ['/admin/activite', '/admin/permis', '/admin/permis/x', '/admin/prix', '/admin/stock', '/admin/membres', '/admin/clients', '/admin/registre', '/admin/journal', '/compte', '/donnees']}
    ETAT = "()=>{const p=[...document.querySelectorAll('.ion-page.kilo:not(.ion-page-hidden)')].pop();return location.pathname+'|'+(p?p.innerHTML:'')+'|'+(document.querySelector('.message')?.textContent??'')+'|'+(document.activeElement?.tagName??'')}"
    NON = re.compile('Supprimer mon compte|Se déconnecter|Ouvrir un autre|Recevoir une copie|Appeler|Écrire|Exporter|Passer'); n = 0
    for qui, routes in ROUTES.items():
        changer(qui); garde = g.evaluate('JSON.stringify(localStorage)')
        for r in routes:
            g.evaluate("s=>{localStorage.clear();for(const[k,v]of Object.entries(JSON.parse(s)))localStorage.setItem(k,v)}", garde); aller(r); t = P().inner_text().strip()
            if len(t) < 12: fautes.append(f'{qui} {r} : écran vide')
            if re.search(r'undefined|NaN|null|\[object|Invalid', t): fautes.append(f'{qui} {r} : texte cassé')
            L = P().locator('button:not([disabled]), a[href]'); total = L.count()
            for i in range(min(total, 26)):
                e = P().locator('button:not([disabled]), a[href]').nth(i)
                try: nom = (e.get_attribute('aria-label') or e.inner_text()).replace('\n', ' ')[:40]
                except Exception: break
                if NON.search(nom) or (e.get_attribute('href') or '').startswith(('tel:', 'sms:')) or e.get_attribute('aria-pressed') == 'true' or e.get_attribute('aria-checked') == 'true' or e.get_attribute('aria-current') == 'page': continue
                avant = g.evaluate(ETAT)
                try: e.click(timeout=2500)
                except Exception as x: fautes.append(f'{qui} {r} : « {nom} » inaccessible'); continue
                g.wait_for_timeout(170); n += 1
                if g.evaluate(ETAT) == avant:
                    g.wait_for_timeout(500)
                    if g.evaluate(ETAT) == avant: fautes.append(f'{qui} {r} : « {nom} » ne fait rien')
                if g.evaluate(ETAT) != avant:
                    g.evaluate("s=>{localStorage.clear();for(const[k,v]of Object.entries(JSON.parse(s)))localStorage.setItem(k,v)}", garde); g.goto(U + r); g.wait_for_selector('.kilo'); g.wait_for_timeout(230)
    nav.close()
print(len(faits), 'cas :', ', '.join(faits)); print(n, 'boutons essayés'); print('\n'.join(dict.fromkeys(fautes)) or 'Aucune faute'); sys.exit(bool(fautes))
