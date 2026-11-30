# PLAN — Cookies et pages légales EduKaraib · 26/11/2026

> Demande de Joseph (26/11) : « mettre les politiques de cookies partout, que ce soit clean légalement ».
> Rédigé depuis la session de gestion : **rien n'est codé ni commité ici**. La session du repo exécute, teste (build + tests), commite et pousse.
> 🟡 = décision de Joseph.

## 1. Constat (lu dans le code le 26/11)
- `index.html` charge **Google Analytics (`G-32EG21Z538`) et le pixel Meta dès l'ouverture de la page**, sans rien demander.
- `main.jsx` lance **Amplitude** au démarrage. `App.jsx` (`PageViewTracker`, l. 88) envoie un PageView GA et Meta à chaque changement de page.
- **Aucun bandeau cookies.** `Privacy.jsx` (section 6) dit qu'on peut « désactiver via le navigateur ». C'est le modèle de l'opposition après coup (opt-out), refusé par la CNIL pour ces outils : il faut un **accord avant** (opt-in).
- Le compteur interne `analytics_daily` (`lib/visites.js`) est anonyme, sans cookie (Privacy l. 59). Il reste exempté et les chiffres de l'admin ne bougeront pas.
- **Pages existantes** : `/cgu`, `/privacy`, `/mentions-legales` (SIREN présent).
- **Manquants** :
  - **aucun médiateur de la consommation nommé** (obligatoire : les parents sont des consommateurs) ;
  - rien sur le **droit de rétractation** de 14 jours pour un cours réservé en ligne ;
  - Amplitude et Sentry ne sont pas cités dans la politique de confidentialité.

## 2. Les règles à respecter (CNIL)
1. **Avant un clic sur « Accepter », rien ne part** : ni GA, ni Meta, ni Amplitude, ni une future balise Google Ads.
2. Le 1ᵉʳ écran du bandeau propose **« Tout accepter », « Tout refuser » et « Personnaliser »**, avec le même poids visuel. Aucune case n'est précochée. Fermer avec la croix vaut un refus.
3. Le choix est retenu **6 mois** en cas de refus, **13 mois au plus** en cas d'accord, puis on redemande.
4. Un lien **« Gérer mes cookies »** dans le pied de page rouvre le bandeau : retirer son accord doit être aussi simple que le donner.
5. **Preuve** : enregistrer la date, le choix et la version du bandeau (localStorage, clé `ek_consent_v1`).
6. Sans bandeau : Firebase Auth (connexion), Stripe sur la page de paiement, Sentry (erreurs, sans enregistrement de session), le compteur `analytics_daily`.

## 3. Tickets
### C1 — Le bandeau (composant maison, 0 €)
- `frontend/components/BandeauCookies.jsx` et `frontend/lib/consentement.js` : `lireConsentement()`, `enregistrer({mesure, pub})`, `onChange(cb)`.
- 2 catégories :
  - **Mesure d'audience** : GA4, Amplitude ;
  - **Publicité** : pixel Meta, et la future balise Google Ads.
- Texte court, tutoiement non (site parent) : « On utilise des cookies pour mesurer l'audience et l'efficacité de nos publicités. Vous choisissez. »
- **Pas de lib payante** (Axeptio, Didomi). Alternative gratuite si le composant maison est trop long : `tarteaucitron.js`.
### C2 — Ne charger les outils qu'après l'accord
- **Retirer** de `index.html` les scripts GA et Meta. Les déplacer dans `lib/traceurs.js`, appelé par `consentement.onChange` :
  - mesure acceptée : charger gtag et `initAmplitude()` ;
  - pub acceptée : charger le pixel Meta.
- **Google Consent Mode v2** : avant tout chargement de gtag, appeler `gtag('consent','default',{ad_storage:'denied',analytics_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'})`, puis `update` selon le choix. Google l'exige en Europe pour mesurer les conversions Google Ads.
- `PageViewTracker` ne fait rien tant que l'outil n'est pas chargé. Il vérifie déjà `typeof window.gtag === 'function'` : à garder.
### C3 — Politique cookies
- Une section dédiée (ou une page `/cookies`), sous forme de tableau. Pour chaque outil :
  - le nom et l'éditeur ;
  - la finalité ;
  - la durée ;
  - le transfert hors UE (Google, Meta et Amplitude sont américains : cadre UE–États-Unis).
- Corriger `Privacy.jsx` section 6 : supprimer « désactiver via le navigateur » comme seul moyen et renvoyer vers « Gérer mes cookies ».
### C4 — Médiateur et rétractation
- 🟡 **Joseph : adhérer à un médiateur de la consommation** référencé par la CECMC.
  - Par exemple CM2C, annoncé autour de 48 € HT pour 3 ans (tarif à vérifier sur leur site).
  - Une adhésion pour l'EI (SIREN 105 341 036) peut couvrir EduKaraib et Belmyre : **à confirmer avec le médiateur**.
  - Ensuite, ajouter son **nom, son site et son adresse** dans les CGU et les mentions légales.
- **Rétractation** : un cours réservé à distance par un particulier ouvre 14 jours de rétractation.
  - Si le cours a lieu avant la fin de ces 14 jours, la loi demande que le parent **le demande expressément** au moment de la réservation (une case au paiement).
  - **Vérifier d'abord** le tunnel de réservation. Alternative la plus simple : accorder les 14 jours sur les cours non encore faits (c'est le choix fait par Belmyre). Les remboursements touchent `site_fee_cents` et la part du prof selon la règle existante du repo.
### C5 — Élèves mineurs
- Des élèves de 3ᵉ ont moins de 15 ans. **Vérifier** ce que `Privacy.jsx` dit des mineurs, et que l'inscription d'un élève de moins de 15 ans passe par un parent (ou mentionne son accord).

## 4. Test d'acceptation (à faire, pas à demander à Joseph)
Dans une fenêtre privée, ouvrir les outils de développement, onglet Réseau :
1. À l'arrivée : **0 requête** vers `googletagmanager.com`, `connect.facebook.net`, `amplitude.com`.
2. Clic sur « Tout refuser », puis navigation : toujours 0.
3. Clic sur « Tout accepter » : les 3 apparaissent.
4. « Gérer mes cookies » rouvre le bandeau ; un refus arrête les envois.
5. Build et tests verts.

## 5. Ce que ça change
GA4 et Meta mesureront **moins de visiteurs** (une partie refusera). C'est normal. Le compteur de l'admin (`analytics_daily`), lui, ne change pas.

## RÉSULTAT (26/11/2026, session du repo)

### Vérifié avant de coder : ce que le plan ne disait pas
- **L'achat était envoyé à Meta depuis le serveur, sans accord** : `META_CAPI_TOKEN` est bien posé sur Vercel (Production). À chaque paiement, l'e-mail chiffré du payeur partait vers Meta. Corrigé : le front transmet `consentPub`, le paiement porte `consent_pub`, et le webhook n'envoie rien sans `'1'` (`capiAutorise`, `api/_metaCapi.mjs`).
- **Sentry filmait 5 % des sessions** (`replaysSessionSampleRate: 0.05`), et 100 % des sessions en erreur, **sans masquer le texte** (`maskAllText: false`). Messages et noms étaient donc enregistrés, alors que la politique de confidentialité promet qu'on ne lit pas les messages. L'enregistrement est retiré : Sentry ne garde que les erreurs.
- `Privacy.jsx` disait « aucune donnée n'est utilisée à des fins publicitaires », ce qui était faux avec le pixel Meta. Corrigé.
- La plateforme européenne RLL a fermé le 20/07/2025 : on n'y renvoie pas.
- Le « nom, site et adresse » du ticket C4 sont **ceux du médiateur**, pas ceux de l'exploitant. Rien de personnel n'a été ajouté.

### Livré
- `lib/consentement.js` : clé `ek_consent_v1`, refus 6 mois, accord 13 mois, version 1.
- `lib/traceurs.js` : GA4 avec Consent Mode v2 (refusé par défaut, puis mis à jour), Amplitude en prod, Meta. Le retrait d'un accord efface les cookies `_ga` / `_fbp` / `AMP_` puis recharge la page.
- `components/BandeauCookies.jsx` : 3 boutons au même style, croix = refus, cases non cochées, rouvert par « Gérer mes cookies » (pied de page, `/cookies`, `/privacy`).
- `index.html` : GA et Meta retirés. `main.jsx` : `demarrerTraceurs()` remplace `initAmplitude()`.
- `/cookies` (page, route, pied de page, sitemap). `Privacy.jsx` :
  - sections 6 (cookies) et 7 (mineurs) ;
  - bases légales, sous-traitants (Sentry, GA, Amplitude, Meta), transferts hors UE ;
  - date fixe (avant : la date du jour, à chaque affichage).
- `CGU.jsx` :
  - 4.5 rétractation 14 jours : cours non réalisés remboursés en entier, commission comprise, sans justificatif ;
  - 7.6 cookies ;
  - 13 : médiation et juge du consommateur (R. 631-3). Le titre est corrigé, il contenait « au Caraïbe française ».
- `MentionRetractation` affichée au moment de payer (paiements parent et élève, reprise après annulation).
- Inscription d'un élève de moins de 15 ans : une case « un de mes parents est d'accord » est obligatoire.
- `lib/legal.js` : `MEDIATEUR = null`. Une fois l'adhésion faite, remplir l'objet : CGU et mentions l'affichent d'eux-mêmes.
- Tests `frontend/test/cookies.test.jsx` : 13 tests, dont le test d'acceptation du §4 automatisé. Suite complète : 378/378. Build vert, aucun HTML de `dist/` ne contient gtag ni fbevents.

### Reste à Joseph (🟡)
- **Médiateur** : adhérer, puis donner le nom, le site et l'adresse DU MÉDIATEUR à la session du repo (une ligne dans `lib/legal.js`). Tant que c'est vide, les CGU disent seulement qu'un médiateur peut être saisi : l'obligation n'est pas remplie.
- **Rétractation** : il n'y a pas de case à cocher au paiement, seulement la mention près du bouton, pour ne pas freiner le paiement. Risque restant : un parent qui se rétracte après un cours fait pendant les 14 jours pourrait ne rien devoir. Pour un risque nul, il faut une case obligatoire avant « Payer » (petit ticket).
- **Zone grise assumée** : la source d'arrivée (utm, référent) reste gardée 90 jours sans accord et écrite sur le compte à l'inscription. Elle sert seulement à nos statistiques internes et figure sur `/cookies`. Pour être strict à 100 %, il faudrait la mettre derrière l'accord « mesure », et on perdrait alors l'origine des inscrits qui refusent.

- **DÉCIDÉ (Joseph, 26/11) : on garde la mention seule, pas de case obligatoire.** Rien à coder.
