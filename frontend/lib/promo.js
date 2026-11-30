// Code de Noël vu dans le résultat du questionnaire : pré-rempli au paiement (30/11/2026).
// Gardé à part du code partenaire (bacCampaign) : il ne doit ni écraser un code
// partenaire, ni passer pour une source d'acquisition.
import { PROMO_NOEL, promoNoelActive, MESSAGES_PROMO } from '../../api/_promoNoel.mjs';

const CLE = 'edk_promo';

export function memoriserPromoNoel() {
  try { localStorage.setItem(CLE, JSON.stringify({ code: PROMO_NOEL.code, exp: PROMO_NOEL.finMs })); } catch { /* sans gravité */ }
}

/** Le code à pré-remplir au paiement, ou null. */
export function promoMemorisee(maintenant = Date.now()) {
  try {
    const p = JSON.parse(localStorage.getItem(CLE) || 'null');
    if (!p?.code || !(maintenant < p.exp) || !promoNoelActive(maintenant)) return null;
    return p.code;
  } catch {
    return null;
  }
}

/** Message lisible pour une erreur de paiement PROMO_…, ou null. */
export function messagePromo(erreur) {
  const m = String(erreur || '').match(/PROMO_[A-Z_]+/);
  return m ? (MESSAGES_PROMO[m[0]] || 'Ce code ne peut pas s’appliquer à ce paiement.') : null;
}
