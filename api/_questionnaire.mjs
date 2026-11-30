// Questionnaire du parent (PLAN_QUESTIONNAIRE_PARENT_30-11-2026, décisions du 30/11).
// Module pur, partagé par la page (frontend/lib/questionnaire.js) et l'API
// (api/questionnaire-parent.mjs). Testé par frontend/test/questionnaire.test.js.
//
// D3 : 5 questions — classe, matière, visio ou domicile, lieu, échéance.
// La moyenne et le budget ont été retirés : ils ne servaient pas le résultat.

export const CLASSES = [
  { id: 'primaire', label: 'Primaire (CP → CM2)', cycle: 'Primaire' },
  { id: '6e', label: '6ᵉ', cycle: 'Collège' },
  { id: '5e', label: '5ᵉ', cycle: 'Collège' },
  { id: '4e', label: '4ᵉ', cycle: 'Collège' },
  { id: '3e', label: '3ᵉ', cycle: 'Collège' },
  { id: '2nde', label: 'Seconde', cycle: 'Lycée' },
  { id: '1re', label: 'Première', cycle: 'Lycée' },
  { id: 'terminale', label: 'Terminale', cycle: 'Lycée' },
  { id: 'superieur', label: 'Études supérieures', cycle: 'Supérieur' },
];

// `requete` passe par frontend/lib/subjectMatch.js (synonymes, accents).
export const MATIERES = [
  { id: 'maths', label: 'Maths', requete: 'Maths' },
  { id: 'physique-chimie', label: 'Physique-chimie', requete: 'Physique chimie' },
  { id: 'francais', label: 'Français', requete: 'Français' },
  { id: 'anglais', label: 'Anglais', requete: 'Anglais' },
  { id: 'espagnol', label: 'Espagnol', requete: 'Espagnol' },
  { id: 'svt', label: 'SVT', requete: 'SVT' },
  { id: 'histoire-geo', label: 'Histoire-géo', requete: 'Histoire geo' },
  { id: 'philosophie', label: 'Philosophie', requete: 'Philosophie' },
  { id: 'eco-droit', label: 'Économie, droit, gestion', requete: 'Economie droit' },
  { id: 'comptabilite', label: 'Comptabilité', requete: 'Comptabilité' },
  { id: 'informatique', label: 'Informatique, NSI', requete: 'Informatique' },
];

export const MODES = [
  { id: 'visio', label: 'En visio', aide: 'Depuis la maison, sur ordinateur ou tablette' },
  { id: 'domicile', label: 'À domicile', aide: 'Le prof vient chez vous' },
  { id: 'indifferent', label: 'Peu importe', aide: 'Le meilleur prof disponible' },
];

export const TERRITOIRES = [
  { id: 'guyane', label: 'Guyane', tz: 'America/Cayenne' },
  { id: 'martinique', label: 'Martinique', tz: 'America/Martinique' },
  { id: 'guadeloupe', label: 'Guadeloupe', tz: 'America/Guadeloupe' },
  { id: 'reunion', label: 'La Réunion', tz: 'Indian/Reunion' },
  { id: 'mayotte', label: 'Mayotte', tz: 'Indian/Mayotte' },
  { id: 'hexagone', label: 'France hexagonale', tz: 'Europe/Paris' },
  { id: 'haiti', label: 'Haïti', tz: 'America/Port-au-Prince' },
  { id: 'afrique-ouest', label: 'Afrique de l’Ouest', tz: 'Africa/Abidjan' },
  { id: 'afrique-centrale', label: 'Afrique centrale', tz: 'Africa/Douala' },
  { id: 'autre', label: 'Ailleurs', tz: null },
];

// À domicile, la Guyane n'est pas « près » : Saint-Laurent est à 250 km de Cayenne.
export const ZONES_GUYANE = [
  { id: 'ile-de-cayenne', label: 'Cayenne, Rémire, Matoury, Macouria', re: /cayenne|r[ée]mire|matoury|macouria|montsin/i },
  { id: 'kourou', label: 'Kourou, Sinnamary', re: /kourou|sinnamary|iracoubo/i },
  { id: 'ouest', label: 'Saint-Laurent, Mana, Apatou', re: /saint-laurent|mana\b|apatou|awala/i },
  { id: 'est', label: 'Roura, Régina, Saint-Georges', re: /roura|r[ée]gina|saint-georges|cacao/i },
  { id: 'autre', label: 'Une autre commune', re: null },
];

export const ECHEANCES = [
  { id: 'controle', label: 'Un contrôle ou une interrogation' },
  { id: 'brevet-blanc', label: 'Le brevet blanc' },
  { id: 'bac-blanc', label: 'Le bac blanc' },
  { id: 'brevet', label: 'Le brevet' },
  { id: 'bac', label: 'Le bac' },
  { id: 'aucune', label: 'Pas d’échéance précise : il faut remonter la moyenne' },
];

export const DELAIS = [
  { id: 'moins-2-semaines', label: 'Dans moins de 2 semaines' },
  { id: '2-6-semaines', label: 'Dans 2 à 6 semaines' },
  { id: 'plus-tard', label: 'Plus tard' },
];

export const STATUTS_DEMANDE = ['nouveau', 'contacte', 'place', 'paye', 'abandon'];
export const CONSERVATION_MOIS = 12;

const parId = (liste, id) => liste.find((x) => x.id === id) || null;
export const classeDe = (id) => parId(CLASSES, id);
export const matiereDe = (id) => parId(MATIERES, id);
export const territoireDe = (id) => parId(TERRITOIRES, id);
export const zoneGuyaneDe = (id) => parId(ZONES_GUYANE, id);

/** Territoire d'un prof d'après le fuseau de ses dispos (seul indice fiable, D1). */
export function territoireDuProf(profil) {
  const tz = profil?.availability?.fuseau || profil?.timezone || null;
  if (!tz) return null;
  return TERRITOIRES.find((t) => t.tz === tz)?.id || null;
}

/** Zone de Guyane d'une commune ('ile-de-cayenne'…), ou null. */
export function zoneGuyaneDeVille(ville) {
  const v = String(ville || '');
  return ZONES_GUYANE.find((z) => z.re && z.re.test(v))?.id || null;
}

/**
 * Le rythme conseillé jusqu'à l'échéance (D3 : l'échéance sert le résultat).
 * @returns {{ parSemaine: number, cours: number, texte: string, pack: 5|null }}
 */
export function rythmeConseille({ echeance, delai } = {}) {
  const nom = parId(ECHEANCES, echeance);
  const cible = !nom || echeance === 'aucune' ? null : nom.label.replace(/^(Un|Le) /, (m) => m.toLowerCase());
  if (delai === 'moins-2-semaines' && cible) {
    return { parSemaine: 2, cours: 4, pack: null, texte: `2 cours par semaine d’ici ${cible}, soit 4 cours : on reprend les bases utiles et on s’entraîne sur des sujets du même type.` };
  }
  if (delai === '2-6-semaines' && cible) {
    return { parSemaine: 1, cours: 5, pack: 5, texte: `1 cours par semaine d’ici ${cible}, soit environ 5 cours. Le pack de 5 h revient moins cher que 5 cours séparés.` };
  }
  return { parSemaine: 1, cours: 5, pack: 5, texte: '1 cours par semaine pour reprendre les bases et remonter la moyenne, avec un point sur les progrès après 5 cours.' };
}

const UID = /^[A-Za-z0-9]{10,40}$/;
const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,120}\.[a-z]{2,}$/i;
// Retire < > et les caractères de contrôle (saisie d'un visiteur sans compte) : voulu.
// eslint-disable-next-line no-control-regex
const propre = (v, max) => String(v ?? '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max);

/** Téléphone : chiffres seulement, avec l'indicatif ; null s'il est invalide. */
export function telephonePropre(v) {
  const brut = String(v ?? '').trim();
  if (!brut) return '';
  const chiffres = brut.replace(/[^\d]/g, '');
  if (chiffres.length < 9 || chiffres.length > 15) return null;
  return (brut.startsWith('+') || brut.startsWith('00') ? '+' : '') + chiffres.replace(/^00/, '');
}

/**
 * Vérifie une demande envoyée par un visiteur SANS compte. Tout ce qui n'est pas
 * dans les listes est refusé : rien de libre n'est stocké, sauf le prénom.
 * @returns {{ ok: true, demande: object } | { ok: false, erreur: string }}
 */
export function validerDemande(corps = {}) {
  const r = corps.reponses || {};
  if (!classeDe(r.classe)) return { ok: false, erreur: 'CLASSE' };
  if (!matiereDe(r.matiere)) return { ok: false, erreur: 'MATIERE' };
  if (!parId(MODES, r.mode)) return { ok: false, erreur: 'MODE' };
  if (!territoireDe(r.territoire)) return { ok: false, erreur: 'TERRITOIRE' };
  if (r.zone && !zoneGuyaneDe(r.zone)) return { ok: false, erreur: 'ZONE' };
  if (!parId(ECHEANCES, r.echeance)) return { ok: false, erreur: 'ECHEANCE' };
  if (r.delai && !parId(DELAIS, r.delai)) return { ok: false, erreur: 'DELAI' };

  const c = corps.contact || {};
  const email = propre(c.email, 190).toLowerCase();
  const telephone = telephonePropre(c.telephone);
  if (email && !EMAIL.test(email)) return { ok: false, erreur: 'EMAIL' };
  if (telephone === null) return { ok: false, erreur: 'TELEPHONE' };
  if (!email && !telephone) return { ok: false, erreur: 'CONTACT' };

  const profs = Array.isArray(corps.profs) ? corps.profs.filter((u) => UID.test(String(u))).slice(0, 3) : [];
  return {
    ok: true,
    demande: {
      reponses: {
        classe: r.classe, matiere: r.matiere, mode: r.mode, territoire: r.territoire,
        zone: r.zone || null, echeance: r.echeance, delai: r.delai || null,
      },
      contact: { prenom: propre(c.prenom, 40), email: email || null, telephone: telephone || null },
      consent_offres: corps.consentOffres === true,
      profs_proposes: profs,
      aucun_prof: profs.length === 0,
      page: propre(corps.page, 80).replace(/[^A-Za-z0-9/_-]/g, '') || '/trouver-un-prof',
    },
  };
}

/** Résumé d'une ligne : « Maths · 3ᵉ · Guyane (visio) ». */
export function resumeDemande(reponses = {}) {
  const parts = [matiereDe(reponses.matiere)?.label, classeDe(reponses.classe)?.label, territoireDe(reponses.territoire)?.label].filter(Boolean);
  const mode = parId(MODES, reponses.mode)?.label?.toLowerCase();
  return `${parts.join(' · ')}${mode ? ` (${mode})` : ''}`;
}
