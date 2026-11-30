# PLAN — Le questionnaire du parent → le bon prof dans son territoire · 30/11/2026

> Idée de Joseph (30/11) : un questionnaire, et s'il le veut le parent met le bulletin ; à la fin, on lui donne **le prof le plus adapté, dans sa ville ou son territoire**.
> Contexte de gestion : `BUISNESS/00_PILOTAGE/PLAN_ATTRACTION_GRATUIT_CONCURRENTS_30-11-2026.md` (concurrents, autocritique, méthode pirate).
> Rédigé depuis la session de gestion : **rien n'est codé ici**. La session du repo vérifie, code, teste (build + tests), commite et pousse.
> 🟡 = décision de Joseph.

## Pourquoi maintenant
- **Fait (relevé du 30/11)** : 33 comptes réels, **0 nouvel inscrit depuis le 21/11**, 0 paiement, 3 à 12 visiteurs par jour. Il y a 15 comptes élèves pour 1 parent : le site parle à ceux qui ne paient pas.
- Les bulletins et les conseils de classe du 1ᵉʳ trimestre tombent **en décembre**. Après le 20/12, la fenêtre se ferme jusqu'en mars.
- C'est le « diagnostic » de Typology ou Sephora appliqué à l'école : **la vente guidée convertit mieux qu'une liste de 23 profils.**
- **Écarté** (autocritique du 30/11) : le calculateur de moyenne seul. C'est l'outil de l'élève, et la mère connaît déjà la note (« 7 en maths »).

## Q1 — Le questionnaire (V1 : sans bulletin, sans compte)
- **Route** : `/trouver-un-prof` (et un bloc intégré dans les pages `/cours-*`). Pensé pour un téléphone.
- **6 questions, une par écran**, avec une barre de progression :
  1. Classe (6ᵉ → Terminale, puis supérieur).
  2. Matière qui pose problème (choix multiple, maths en premier).
  3. Sa moyenne à peu près dans cette matière (tranches : < 8, 8-10, 10-12, > 12).
  4. La prochaine échéance (contrôle, brevet blanc, bac blanc, brevet, bac) et sa date approximative.
  5. Territoire et ville (Guyane, Martinique, Guadeloupe, autre), pré-rempli d'après la page d'arrivée.
  6. Les créneaux possibles (soirs de semaine, mercredi, samedi) et le budget horaire (tranches).
- Le texte s'adresse **au parent** (vouvoiement) : « Votre enfant a décroché ce trimestre ? En 2 minutes, on vous propose le prof qui lui correspond. »
- **Aucune donnée nominative de l'enfant** : ni nom, ni établissement.

## Q2 — Le résultat : le prof le plus adapté
- **Vérifier d'abord** les champs réels des profs (`city`, `territoire`, `subjects`, `price_per_hour`, `availability`, `timezone`, visibilité) et ce que la session T5 a déjà livré.
- **Tri** : matière (obligatoire) → même territoire → niveau de classe enseigné → créneaux compatibles (à l'heure du visiteur, `api/_fuseaux.mjs`) → dans le budget.
- **Affichage** : 1 prof mis en avant, et 2 alternatives au maximum. Photo, matière, prix, **les 2 prochains créneaux**, un bouton « Réserver un 1er cours », et un bouton **WhatsApp « Poser une question avant »** (un humain répond).
- **Exclure** le prof de test `V0dHPX` et tout prof non réservable (0 créneau, profil masqué, 0 €).
- **Jamais de résultat vide.** S'il n'y a aucun prof qui correspond : « On vous trouve un prof sous 24 h », le WhatsApp, et la demande enregistrée dans l'admin (onglet « Demandes à placer »).

## Q3 — Récupérer le contact du parent (après le résultat, jamais avant)
- Sous le résultat : « Recevoir ce résultat par e-mail ou WhatsApp ». Le champ est facultatif, avec la case de consentement non précochée.
- Collection `demandes_parents` : réponses + contact + source (`utm_*`, référent, page) + date + statut (nouveau, contacté, placé, payé).
- **Une alerte à Joseph** à chaque demande avec contact (même mécanisme que l'alerte d'inscription de Factur'Peyi, ou celui déjà en place sur EduKaraib).
- Conservation et finalité indiquées dans `Privacy.jsx` (section existante sur les données collectées).

## Q4 — La page `/cours-maths-guyane`
- **Fait** : elle n'existe pas (routes `/cours-maths-guadeloupe` et `/cours-maths-martinique` seulement, `frontend/App.jsx` l. 290). La cible n° 1 est la mère en Guyane, et les maths sont la matière n° 1.
- La créer sur le modèle de `CoursMathsMartinique`, avec le questionnaire intégré et les profs de T5. Ajout au sitemap.

## Q5 — Prêt pour la petite pub (méthode pirate)
- 🟡 **Joseph** : 30 à 40 € de Google Ads sur le salaire du 05/12, **ciblés sur la Guyane seulement**.
  - Mots-clés : « prof de maths Cayenne », « cours particuliers Guyane », « soutien scolaire Guyane », et les noms des concurrents (« Superprof Guyane », « Acadomia Guyane »).
  - Acheter le nom d'un concurrent comme mot-clé est permis (CJUE, Google France, 2010), à condition que **l'annonce ne contienne pas sa marque**.
- **À coder** : un événement de conversion « questionnaire terminé » et « contact laissé », envoyé **seulement si l'accord « publicité » est donné** (`lib/consentement.js`, `lib/traceurs.js`, Consent Mode v2 déjà en place).
- Les URL de pub portent `utm_source=google&utm_medium=cpc`, que l'attribution existante enregistre.

## Q6 — ✅ DÉCIDÉ (Joseph, 30/11) : pas de stage, une promo de Noël
- **Joseph : « pas de stage, juste des promos pour Noël et c'est tout ».** Le stage est abandonné, ne pas le reproposer.
- **La promo** : un code de Noël (par exemple `NOEL26`), valable sur le **1er cours** et les packs, **jusqu'au 03/01/2027**.
  - 🟡 **Le montant se confirme avec Joseph avant de coder.** Proposition : −5 €/h sur un cours, −20 € sur un pack. Règle absolue du repo : la remise est prise **sur la commission** (`site_fee_cents`), jamais sur la part du prof, et elle est plafonnée par la commission.
  - Le code est affiché dans le résultat du questionnaire (« Offre de Noël : −X € sur le 1er cours, jusqu'au 3 janvier »), sur `/cours-maths-guyane` et dans la pub. C'est l'échéance qui pousse à réserver maintenant.
  - À la date de fin, le code s'arrête tout seul (`expires_at`).

## Q7 — V2, plus tard : la photo du bulletin
- Seulement **après 20 questionnaires terminés**.
- La photo est lue (les notes sont extraites et proposées au parent pour vérification), puis **supprimée immédiatement, jamais stockée**. Ce sont les données d'un mineur.
- Mention dédiée dans `Privacy.jsx`.

## Liste de diffusion, écrite AVANT la mise en ligne (règle du 30/11)
| Où | Quand | Qui |
|---|---|---|
| Google Ads Guyane (Q5) | Dès le 05/12 | Joseph |
| 5 e-mails aux rédactions de Guyane (Guyane la 1ère, RCI, France-Guyane, Radio Péyi), avec l'offre de Noël. ✅ Joseph accepte de donner son nom et son visage (30/11). Brouillon : `BUISNESS/EduKarib/01_MARKETING/PRESSE_GUYANE_30-11-2026.md` | Dès que Q1-Q4 sont en ligne | Joseph |
| Le lien du questionnaire donné par Cheikh, Anamaria et Dominique aux familles qu'ils ne peuvent pas prendre (T4) | À la mise en ligne | Joseph |
| Un mail aux comptes **parents** existants | À la mise en ligne | Session du repo |
| Les pages `/cours-*` et les guides (bloc questionnaire) | À la mise en ligne | Session du repo |

## Tests d'acceptation
1. Sur téléphone, de la page `/cours-maths-guyane` jusqu'au résultat, en moins de 2 minutes.
2. Un cas « Terminale, physique, Guyane, samedi » → un prof réel, ou le message « sous 24 h » (jamais une page vide).
3. `V0dHPX` n'apparaît jamais.
4. Une demande avec contact → la ligne dans l'admin + l'alerte reçue par Joseph.
5. Sans accord publicité : 0 requête Google Ads ou Meta. Avec accord : la conversion part.
6. Build et tests verts.

## Mesure (bilan du dimanche)
Questionnaires commencés et finis · contacts laissés · demandes WhatsApp · 1ᵉʳˢ cours réservés et payés, **par source**.

## Règles du repo à respecter (CLAUDE.md)
- Toute nouvelle page dans `frontend/pages/` est montée par `npm test` : elle ne doit **pas exiger de props**. Route dans `App.jsx`, lien dans le pied de page et dans le sitemap, puis test manuel en local.
- Toute remise éventuelle (stage, 1er cours) se prend **sur la commission** (`site_fee_cents`), jamais sur la part du prof.
- Liens sortants : toujours avec `utm_*`. La demande du questionnaire écrit `acquisition` comme les 3 chemins d'inscription.

## DÉCISIONS (Joseph, 30/11/2026) : toutes les recommandations de l'analyse acceptées
D1 promesse « en visio ou près de chez vous » · D2 fuseaux écrits quand 2 indices concordent + message aux autres · D3 5 questions (classe, matière, visio/domicile, lieu, échéance ; ni moyenne ni budget) · D4 NOEL26 −5 € 1er cours / −20 € pack, à la place du bon de bienvenue, sans cumul partenaire · D5 NOEL26 remplace le bon « 1er cours » jusqu'au 03/01 · D6 « un prof dans la journée », contact obligatoire dans ce cas · D7 WhatsApp +33 7 66 43 76 68, sans promesse « dans l'heure » · D8 Google Ads le 05/12 seulement si en ligne le 04/12, sans suivi de conversion · D9 « certifiés » et « programme de l'Académie » retirés · D10 critère au 20/12 : 20 questionnaires finis, 5 contacts, 1 cours payé. Pas de mail aux comptes parents existants (décision du 21/11).

## RÉSULTAT (30/11/2026, session du repo)
- **D2 fuseaux (prod)** : `scripts/fuseaux-profs.mjs` exige désormais 2 indices concordants (« Cayenne » seul = valeur par défaut). 7 profs écrits (Stéphane → La Réunion, Durock, Hervé, Farahdja, Cheikh → Guyane, Aurélie, Dominique → Guadeloupe) + 3 dispos alignées. Les 11 profs restants (Burkina, « en ligne », indices contraires) ont reçu un e-mail et une notification « Vérifiez votre fuseau horaire ».
- **Questionnaire** : `/trouver-un-prof` + bloc en tête des 12 pages `/cours-*` (`components/QuestionnaireParent.jsx`). Moteur pur `frontend/lib/questionnaire.js` + `api/_questionnaire.mjs` : profs réservables seulement, compte prof de Joseph exclu, niveau déclaré respecté, « local » seulement si le fuseau des dispos le prouve, domicile en Guyane par zone (île de Cayenne, Kourou, Ouest, Est), prix = tarif prof + 10 €, **créneaux utiles à l'heure du parent** (après 16 h, mercredi après-midi, week-end ; l'essai sur la prod proposait 1 h du matin et 8 h un mardi), rythme conseillé selon l'échéance, repli visio si aucun prof à domicile, jamais d'écran vide.
- **Essai sur la base réelle (30/11)** : Terminale physique Guyane → Durock, Cheikh, JANVIER ; 3ᵉ maths domicile île de Cayenne → Durock, Farahdja ; 1ʳᵉ SVT Guadeloupe → aucun (contact obligatoire).
- **Contact** : `api/questionnaire-parent.mjs` (listes fermées, piège à robots, 5/jour/IP, mail au parent écrit par le serveur seulement, 1/jour/adresse), collection `demandes_parents` (règles : admin lit et change le statut, personne d'autre), alerte à contact@ avec lien vers l'admin, purge à 12 mois dans le cron de purge quotidien. Onglet admin **« 🧭 Demandes à placer »** (nouveau → contacté → placé → payé / abandon).
- **Réserver** : `/register?express=1&role=parent&next=/profils/<uid>?reserver=1`, le calendrier du prof s'ouvre tout seul. **Bug corrigé au passage** : l'inscription par e-mail ignorait `next` (seul Google le respectait) : « Réserver » chez un prof renvoyait sur /search.
- **NOEL26** : `api/_promoNoel.mjs`, appliqué dans `create-checkout-session` (1er cours = aucun paiement held/released ; usage noté par le webhook dans `promo_usages`), pré-rempli au paiement pour un parent venu du questionnaire (`lib/promo.js`), messages clairs en cas de refus. Fin automatique le 03/01/2027 à minuit (Antilles).
- **Pages** : `/cours-maths-guyane` (prérendue, sitemap, pied de page), `/trouver-un-prof` prérendue + `llms.txt`. Affirmations retirées des 12 pages : « certifiés », « Bac+3 minimum », « première plateforme », « la référence », « connaissent le programme de l'Académie », liste de matières sans prof. « En 3 fois » gardé : Klarna est **actif** sur le compte Stripe (vérifié). Guides : le bouton mène au questionnaire. JSON-LD de recherche corrigé (`/recherche-prof` n'existait pas → `/search?subject=`). Privacy : données du questionnaire, 12 mois.
- **Mesure sans cookie** : compteur anonyme `/questionnaire/debut`, `resultat`, `aucun-prof`, `contact`, `reserver`, `whatsapp` (écran Visites de l'admin).
- **Tests** : `questionnaire.test.jsx` (21) et `promo-noel.test.js` (9, sur le vrai handler de paiement). Suite complète 408/408, build vert.

### Recette en production (30/11/2026, après déploiement de `8ac365d6`)
- `/trouver-un-prof` et `/cours-maths-guyane` : HTML prérendu avec le bon titre ; `llms.txt` liste le questionnaire ; « certifiés » absent des pages locales.
- API : demande valide → `ok` ; matière inventée → `INVALIDE_MATIERE` ; piège à robots → `ok` sans rien écrire ; GET → 405.
- Demande avec contact + vrais profs (Durock, Cheikh) → ligne `demandes_parents` (statut nouveau, expire_at 2027-12-01), alerte « Demande parent » et mail « Votre résultat » **delivered** (Resend), vers contact@ seulement. Demande sans prof → alerte « ⚠️ À placer » delivered. Les 2 demandes de test et leurs compteurs ont été supprimés.
- **Corrigé ensuite (`d73bcb27`)** : le sitemap servi vient d'`api/sitemap.mjs`, pas de `public/sitemap.xml` : `/trouver-un-prof`, `/cours-maths-guyane`, et `/mentions-legales` et `/cookies` (oubliés depuis le 26/11) y sont ajoutés. Un remboursement total rend NOEL26 à la famille (`promoARendre`).
- Non couvert, assumé : « Prochains créneaux » ne voit pas les cours déjà réservés (un visiteur sans compte ne peut pas lire les cours) ; le calendrier de réservation, lui, les bloque. Test 1 (téléphone, < 2 min) : parcours testé à l'écran par `questionnaire.test.jsx`, à refaire à la main par Joseph sur son téléphone.

### Décision de Joseph (30/11, après-midi) : tout prof de la matière est proposé
- « Si le prof n'a pas de créneau, laisser au parent la possibilité de le contacter : tout le monde doit devenir réservable. »
- Livré : le questionnaire propose désormais **tous** les profs qui enseignent la matière, au niveau et dans le mode demandés. Sont seulement écartés : un profil masqué par le prof lui-même, un tarif absent pour le mode, le compte prof de Joseph. Le filtre « photo ou avis » ne s'applique plus ici.
- Un prof sans créneau, ou sans créneau à une heure utile, a un bouton **« Contacter ce prof »** : conversation `/chat/<uid>` avec un message prérempli (« Quelles sont vos disponibilités pour un premier cours ? »). Un parent sans compte passe par l'inscription « parent », qui le ramène à la conversation. Un prof qui ne répond pas est déjà relancé par `leads-sans-reponse-cron`.
- Les profs réservables tout de suite passent devant à égalité ; on montre toujours 3 profs au plus. Compteur anonyme : `/questionnaire/contacter-prof`.
