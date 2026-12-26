"""Ce que le parcours principal ne touche pas : annulations, refus, photos, exports, profils. Puis un robot appuie sur chaque bouton de chaque écran.
Usage : comme parcours.py"""
import io, re, sys, struct, zlib
from playwright.sync_api import sync_playwright, expect
U = 'http://localhost:4173'; fautes = []; faits = []
def png(w=900, h=700):
    l = b''.join(b'\0' + bytes((x * y) % 251 for x in range(w * 3)) for y in range(h)); c = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + c(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + c(b'IDAT', zlib.compress(l)) + c(b'IEND', b'')
IMG = {'name': 'photo.png', 'mimeType': 'image/png', 'buffer': png()}
with sync_playwright() as pw:
    nav = pw.chromium.launch(); ctx = nav.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR', timezone_id='Africa/Douala', has_touch=True, accept_downloads=True); g = ctx.new_page(); g.set_default_timeout(6000)
    g.on('pageerror', lambda e: fautes.append(f'{g.url} erreur : {e}')); g.on('console', lambda m: m.type == 'error' and 'ERR_UNKNOWN_URL_SCHEME' not in m.text and fautes.append(f'{g.url} console : {m.text[:160]}'))
    P = lambda: g.locator('.ion-page.kilo:not(.ion-page-hidden)').last
    def b(t, exact=False): P().get_by_role('button', name=t, exact=exact).last.click(); g.wait_for_timeout(200)
    def lien(t): P().get_by_role('link', name=t).first.click(); g.wait_for_timeout(450)
    def champ(t, v): P().get_by_label(t, exact=False).last.fill(v)
    def titre(t): expect(P()).to_contain_text(t, timeout=6000)
    def aller(c): g.goto(U + c); g.wait_for_selector('.kilo'); g.wait_for_timeout(450)
    def ok(t): faits.append(t)
    def compte(num, nom, quoi='Vendre et acheter', org=None):
        champ('Téléphone', num); P().locator('input[type=checkbox]').check(); b('Recevoir le code'); titre('Votre code'); code = re.search(r'Votre code : (\d{4})', P().inner_text()).group(1); P().get_by_label('Code à 4 chiffres').fill(code); g.wait_for_timeout(700)
        P().get_by_role('radio', name=re.compile(quoi)).click(); b('Continuer'); champ('Votre nom', nom); P().get_by_label('quartier').select_option('Akwa')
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
    # mauvais code, puis retour et nouvel envoi trop rapide
    champ('Téléphone', '12'); P().locator('input[type=checkbox]').check(); b('Recevoir le code'); titre('9 chiffres'); champ('Téléphone', '691234567'); b('Recevoir le code'); titre('Votre code'); c = re.search(r'Votre code : (\d{4})', P().inner_text()).group(1); P().get_by_label('Code à 4').fill('0000' if c != '0000' else '1111'); expect(g.locator('.message')).to_contain_text('pas le bon'); b('Retour'); g.wait_for_timeout(500); b('Recevoir le code'); expect(g.locator('.message')).to_contain_text('Attendez'); ok('mauvais code, envoi trop rapide')
    g.evaluate("localStorage.clear()"); g.goto(U); g.wait_for_selector('.kilo'); b('Passer'); compte('691234567', 'Awa Ngono')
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
    changer('Administration'); aller('/admin/membres'); b('Ajouter un membre'); champ('Nom', 'Serge'); champ('Téléphone', '670000009'); b('Ajouter', True); titre('Serge'); P().get_by_role('switch', name='Serge').click(); g.wait_for_timeout(400); assert P().get_by_role('switch', name='Serge').get_attribute('aria-checked') == 'false'; ok('membre ajouté puis fermé')
    aller('/admin/stock'); b(re.compile('Bouchons')); champ('Kilos', '40,5'); champ('Raison', 'Inventaire'); b('Enregistrer'); titre('40,5'); ok('stock corrigé'); aller('/admin/prix'); P().get_by_label('Canettes, achat').fill(''); b('Enregistrer les prix'); expect(g.locator('.message')).to_contain_text("prix d'achat"); P().get_by_label('Canettes, achat').fill('90'); b('Enregistrer les prix'); g.wait_for_timeout(400); b(re.compile('Balance B-07')); champ("Vérifiée jusqu'au", '2020-01-01'); b('Enregistrer', True); titre('Expirée'); ok('prix et balance')
    changer('Awa Ngono'); aller('/notifications'); titre('Canettes : le prix monte'); vendre(); changer('Équipe'); arret('Pavés|Awa'.split('|')[1]); b("J'y vais"); b('Je pars maintenant'); [x.check() for x in P().locator('input[type=checkbox]').all()]; b('Peser', True); titre('Aucune balance vérifiée'); ok('balance expirée bloquée')
    # le robot : tous les écrans, tous les boutons, pour chaque rôle
    ROUTES = {'Awa Ngono': ['/accueil', '/recherche', '/explorer', '/explorer/plastique', '/explorer/metal', '/explorer/poubelle', '/article/sachet', '/article/bac120', '/article/inconnu', '/avis/bac120', '/favoris', '/panier', '/commander', '/commander/adresse', '/commander/frequence', '/commander/paiement', '/commandes', '/commande/inconnue', '/reception/x', '/abonnements', '/adresses', '/moyens', '/vendre', '/vendre/quantite', '/vendre/lieu', '/vendre/recap', '/collecte/x', '/confirmer/x', '/recu/x', '/gains', '/petrole', '/compte', '/comptes', '/notifications', '/donnees', '/aide', '/confidentialite', '/profil', '/informations/client', '/nimporte'],
              'Équipe': ['/tournee', '/pesees', '/peser/x', '/arret/x', '/livraisons', '/compte', '/notifications', '/donnees', '/admin/activite'], 'Administration': ['/admin/activite', '/admin/permis', '/admin/permis/x', '/admin/prix', '/admin/stock', '/admin/membres', '/admin/registre', '/admin/journal', '/compte', '/donnees']}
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
