// Chargement des outils de mesure APRÈS accord seulement (26/11/2026).
// Avant ce fichier, index.html chargeait Google Analytics et le pixel Meta à
// l'ouverture de la page, sans rien demander : refusé par la CNIL.
//   - mesure d'audience acceptée : Google Analytics 4 + Amplitude ;
//   - publicité acceptée : pixel Meta.
// Retrait d'un accord : on efface leurs cookies et on recharge la page, seul moyen
// sûr d'arrêter un script tiers déjà chargé.
import { lireConsentement, onChange } from './consentement';
import { initAmplitude } from './amplitude';
import { META_PIXEL_ID } from './metaPixel';

export const GA_ID = 'G-32EG21Z538';
const charges = { mesure: false, pub: false };

function ajouterScript(src) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  s.dataset.traceur = '1';
  document.head.appendChild(s);
}

/** Google Analytics avec le Consent Mode v2 : tout « refusé » par défaut, puis mis à jour. */
function chargerGoogle(c) {
  window.dataLayer = window.dataLayer || [];
  // gtag doit pousser l'objet `arguments` : une fonction fléchée ne marcherait pas.
  window.gtag = function gtag() { window.dataLayer.push(arguments); }; // eslint-disable-line prefer-rest-params
  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    analytics_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  window.gtag('consent', 'update', consentGoogle(c));
  window.gtag('js', new Date());
  window.gtag('config', GA_ID);
  ajouterScript(`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`);
}

export function consentGoogle(c) {
  const pub = c?.pub ? 'granted' : 'denied';
  return {
    analytics_storage: c?.mesure ? 'granted' : 'denied',
    ad_storage: pub,
    ad_user_data: pub,
    ad_personalization: pub,
  };
}

/** Pixel Meta (code de base de Meta, sans la balise <noscript>). */
function chargerMeta() {
  /* eslint-disable */
  !function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0';
    n.queue = []; t = b.createElement(e); t.async = !0; t.dataset.traceur = '1';
    t.src = v; s = b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t, s);
  }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  /* eslint-enable */
  window.fbq('init', META_PIXEL_ID);
  window.fbq('track', 'PageView');
}

const PREFIXES_COOKIES = ['_ga', '_gid', '_gat', '_fbp', '_fbc', 'AMP_'];

/** Efface les cookies et le stockage posés par ces outils. */
export function effacerTraces() {
  const hote = window.location.hostname;
  const domaines = ['', hote, `.${hote}`, `.${hote.replace(/^www\./, '')}`];
  document.cookie.split(';').forEach((morceau) => {
    const nom = morceau.split('=')[0].trim();
    if (!PREFIXES_COOKIES.some((p) => nom.startsWith(p))) return;
    domaines.forEach((d) => {
      document.cookie = `${nom}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`;
    });
  });
  try {
    Object.keys(window.localStorage)
      .filter((k) => k.startsWith('AMP_'))
      .forEach((k) => window.localStorage.removeItem(k));
  } catch { /* no-op */ }
}

/** Charge ce que le choix autorise ; recharge la page si un accord est retiré. */
export function appliquer(c, { recharger = () => window.location.reload() } = {}) {
  const veutMesure = c?.mesure === true;
  const veutPub = c?.pub === true;

  if ((charges.mesure && !veutMesure) || (charges.pub && !veutPub)) {
    effacerTraces();
    recharger();
    return;
  }
  if (veutMesure && !charges.mesure) {
    charges.mesure = true;
    chargerGoogle(c);
    if (import.meta.env.PROD) initAmplitude(); // pas de pollution depuis le dev local
  } else if (charges.mesure && typeof window.gtag === 'function') {
    window.gtag('consent', 'update', consentGoogle(c));
  }
  if (veutPub && !charges.pub) {
    charges.pub = true;
    chargerMeta();
  }
}

/** Au démarrage : applique le choix déjà fait, puis suit les changements. */
export function demarrerTraceurs() {
  if (typeof window === 'undefined') return;
  const c = lireConsentement();
  if (c) appliquer(c);
  onChange((nouveau) => appliquer(nouveau));
}

/** Pour les tests uniquement. */
export function _reinitialiser() {
  charges.mesure = false;
  charges.pub = false;
}
