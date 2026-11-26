// Consentement cookies (PLAN_CONFORMITE_COOKIES_LEGAL, 26/11/2026).
// Règles CNIL : rien ne part avant un accord ; refus gardé 6 mois, accord 13 mois
// au plus, puis on redemande ; retirer son accord aussi simple que le donner.
// Preuve : date, choix et version du bandeau, gardés dans le navigateur.

export const CLE_CONSENTEMENT = 'ek_consent_v1';
export const VERSION_BANDEAU = 1;
const JOUR = 24 * 60 * 60 * 1000;
export const DUREE_REFUS_MS = 182 * JOUR;   // 6 mois
export const DUREE_ACCORD_MS = 395 * JOUR;  // 13 mois

const ecouteurs = new Set();

/** Le choix a-t-il dépassé sa durée de validité (ou une ancienne version du bandeau) ? */
export function estExpire(c, maintenant = Date.now()) {
  if (!c || typeof c !== 'object' || c.version !== VERSION_BANDEAU) return true;
  const date = Date.parse(c.date);
  if (!Number.isFinite(date)) return true;
  const duree = c.mesure || c.pub ? DUREE_ACCORD_MS : DUREE_REFUS_MS;
  return maintenant - date > duree;
}

/** Le choix valide du visiteur, ou null s'il faut (re)poser la question. */
export function lireConsentement(maintenant = Date.now()) {
  try {
    const brut = window.localStorage.getItem(CLE_CONSENTEMENT);
    if (!brut) return null;
    const c = JSON.parse(brut);
    return estExpire(c, maintenant) ? null : { mesure: c.mesure === true, pub: c.pub === true, date: c.date, version: c.version };
  } catch {
    return null;
  }
}

/** Enregistre un choix ; aucune case n'est acquise par défaut. */
export function enregistrer({ mesure = false, pub = false } = {}) {
  const c = { mesure: mesure === true, pub: pub === true, date: new Date().toISOString(), version: VERSION_BANDEAU };
  try { window.localStorage.setItem(CLE_CONSENTEMENT, JSON.stringify(c)); } catch { /* navigation privée stricte */ }
  ecouteurs.forEach((cb) => { try { cb(c); } catch { /* un écouteur ne bloque pas les autres */ } });
  return c;
}

/** Appelé à chaque nouveau choix. Renvoie la fonction de désabonnement. */
export function onChange(cb) {
  ecouteurs.add(cb);
  return () => ecouteurs.delete(cb);
}

/** La publicité (pixel Meta, envoi d'achat à Meta) est-elle acceptée ? */
export function pubAcceptee() {
  return lireConsentement()?.pub === true;
}

/** Rouvre le bandeau (lien « Gérer mes cookies »). */
export const EVENEMENT_OUVRIR = 'ek:gerer-cookies';
export function ouvrirGestionCookies() {
  try { window.dispatchEvent(new Event(EVENEMENT_OUVRIR)); } catch { /* no-op */ }
}
