// Informations légales partagées par les CGU et les mentions légales (26/11/2026).
//
// 🟡 MÉDIATEUR DE LA CONSOMMATION : obligatoire (les parents sont des consommateurs),
// mais on n'écrit un nom qu'APRÈS l'adhésion de Joseph à un médiateur référencé par
// la CECMC. Afficher un médiateur auquel on n'a pas adhéré serait faux.
// Une fois adhéré, remplir l'objet ci-dessous (nom, site et adresse DU MÉDIATEUR,
// jamais ceux de l'exploitant) : les deux pages l'affichent d'elles-mêmes.
//   ex. { nom: '…', site: 'https://…', adresse: '…' }
export const MEDIATEUR = null;
// (La plateforme européenne de règlement en ligne des litiges a fermé le 20/07/2025 :
// ne plus y renvoyer.)

/** Âge en années révolues à partir d'une date AAAA-MM-JJ, ou null. */
export function ageEnAnnees(naissance, aujourdhui = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(naissance || ''));
  if (!m) return null;
  let age = aujourdhui.getFullYear() - Number(m[1]);
  const mois = aujourdhui.getMonth() + 1 - Number(m[2]);
  if (mois < 0 || (mois === 0 && aujourdhui.getDate() < Number(m[3]))) age -= 1;
  return age;
}
