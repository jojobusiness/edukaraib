// Promo de Noël (PLAN_QUESTIONNAIRE_PARENT § Q6, décisions D4 et D5 du 30/11/2026).
//
// Le code public NOEL26 vaut UNE fois par famille (par payeur), jusqu'au 03/01/2027 inclus :
//   - −5 € sur un cours, seulement s'il s'agit du 1er cours payé de la famille ;
//   - −20 € sur un pack (5 h ou 10 h).
// Il remplace le bon de bienvenue (−5 €) dans le même paiement : jamais les deux.
// Il ne se cumule pas avec un code partenaire : la famille rattachée garde sa remise.
// Règle absolue du repo : la remise ne touche que la commission (site_fee_cents),
// jamais la part du prof, et le plafond de la commission s'applique au total.
// Module pur, testé par frontend/test/promo-noel.test.js.

export const PROMO_NOEL = Object.freeze({
  code: 'NOEL26',
  // Fin du 03/01/2027 à minuit, heure des Antilles (UTC−4) : la plus tardive des DOM d'Amérique.
  finMs: Date.parse('2027-01-04T04:00:00Z'),
  finAffichee: '3 janvier',
  remiseCoursCents: 500,
  remisePackCents: 2000,
});

export const estCodeNoel = (code) => String(code || '').trim().toUpperCase() === PROMO_NOEL.code;
export const promoNoelActive = (maintenant = Date.now()) => maintenant < PROMO_NOEL.finMs;

/** Identifiant du document qui prouve qu'une famille a déjà utilisé le code. */
export const idUsageNoel = (payerUid) => `${PROMO_NOEL.code}_${String(payerUid)}`;

/**
 * La remise NOEL26 pour un paiement, ou la raison du refus.
 * @returns {{ ok: true, cents: number } | { ok: false, raison: string }}
 */
export function remiseNoel({ maintenant = Date.now(), packMode = false, dejaPaye = false, dejaUtilise = false, avecPartenaire = false } = {}) {
  if (!promoNoelActive(maintenant)) return { ok: false, raison: 'PROMO_EXPIREE' };
  if (dejaUtilise) return { ok: false, raison: 'PROMO_DEJA_UTILISEE' };
  if (avecPartenaire) return { ok: false, raison: 'PROMO_AVEC_PARTENAIRE' };
  if (!packMode && dejaPaye) return { ok: false, raison: 'PROMO_PAS_PREMIER_COURS' };
  return { ok: true, cents: packMode ? PROMO_NOEL.remisePackCents : PROMO_NOEL.remiseCoursCents };
}

/** Remboursement TOTAL d'un paiement fait avec NOEL26 : la famille peut le réutiliser. */
export function promoARendre(pay, refundAmountEur) {
  return estCodeNoel(pay?.promo_code) && !!pay?.payer_uid && Number(refundAmountEur) >= Number(pay.gross_eur || 0) - 0.005;
}

/** Message affiché à la famille pour chaque refus. */
export const MESSAGES_PROMO = {
  PROMO_EXPIREE: 'L’offre de Noël est terminée.',
  PROMO_DEJA_UTILISEE: 'Le code NOEL26 a déjà été utilisé par votre famille.',
  PROMO_AVEC_PARTENAIRE: 'Votre remise partenaire s’applique déjà : elle ne se cumule pas avec NOEL26.',
  PROMO_PAS_PREMIER_COURS: 'NOEL26 vaut pour un 1er cours ou pour un pack de 5 h ou 10 h.',
};
