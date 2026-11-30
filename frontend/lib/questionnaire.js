// Le choix du prof pour le questionnaire du parent (30/11/2026).
// Pur (aucun appel réseau) : la page passe les profils publics déjà chargés.
//
// Règles (décisions du 30/11) :
//   - TOUS les profs qui enseignent la matière (décision de Joseph, 30/11 après-midi) :
//     un prof sans créneau (ou sans créneau à une heure utile) est proposé quand
//     même, avec « Contacter ce prof » à la place des créneaux (`reservable: false`).
//     Seuls sont écartés : le profil masqué par le prof lui-même, un tarif absent
//     pour le mode demandé, et le compte prof de Joseph ;
//   - un niveau déclaré qui ne couvre pas la classe exclut le prof ;
//   - « local » seulement si le territoire du prof est SÛR (fuseau de ses dispos) :
//     on ne promet jamais « près de chez vous » sur la foi d'une ville seule (D1) ;
//   - à domicile en Guyane : même zone (Saint-Laurent n'est pas « près » de Cayenne) ;
//   - le prix montré est celui que paie la famille : tarif du prof + 10 €/h.
import { subjectMatches } from './subjectMatch';
import { tarifsDuProf } from '../../api/_tarifs.mjs';
import { heuresLe, fuseauDispos, aujourdhui } from '../../api/_dispos.mjs';
import { instantLocal, ajouterJours, fuseauValide, partiesLocales } from '../../api/_fuseaux.mjs';
import { classeDe, matiereDe, territoireDe, territoireDuProf, zoneGuyaneDeVille } from '../../api/_questionnaire.mjs';

export const COMMISSION_EUR = 10;
// Compte prof personnel de Joseph : jamais proposé à une famille (plan, Q2).
export const EXCLUS_SUGGESTIONS = new Set(['V0dHPXjnGjPSnOoXwxqHqn1C8HR2']);
const DELAI_MIN_MS = 12 * 60 * 60 * 1000; // un créneau proposé laisse au moins 12 h

const texteMatieres = (p) => [p.subjects, p.subject, p.subjectsLabel, p.main_subject]
  .flat().filter(Boolean).join(' ');

/**
 * Une heure qu'un élève peut vraiment prendre, à l'heure de chez lui (30/11/2026) :
 * l'essai sur la base réelle proposait 1 h du matin (prof à La Réunion) et 8 h un
 * mardi (heures de classe). Après 16 h les jours d'école, le mercredi après-midi,
 * le week-end en journée. Études supérieures : de 8 h à 21 h, tous les jours.
 */
export function heureUtile(instant, tz, cycle) {
  const { jourIdx, heure } = partiesLocales(instant, fuseauValide(tz) ? tz : 'America/Cayenne');
  if (cycle === 'Supérieur') return heure >= 8 && heure <= 21;
  if (jourIdx === 2) return heure >= 12 && heure <= 20;      // mercredi
  if (jourIdx === 5) return heure >= 8 && heure <= 19;       // samedi
  if (jourIdx === 6) return heure >= 9 && heure <= 19;       // dimanche
  return heure >= 16 && heure <= 20;                         // lundi, mardi, jeudi, vendredi
}

/** Les n prochains créneaux libres du prof, à l'heure du visiteur. */
export function prochainsCreneaux(avail, { n = 2, maintenant = Date.now(), tzVisiteur = 'America/Cayenne', cycle = null } = {}) {
  if (!avail || typeof avail !== 'object' || Array.isArray(avail)) return [];
  const tzProf = fuseauDispos(avail) || tzVisiteur;
  const debut = aujourdhui(maintenant, tzProf);
  const res = [];
  for (let i = 0; i < 21 && res.length < n; i += 1) {
    const date = ajouterJours(debut, i);
    for (const h of heuresLe(avail, date)) {
      const instant = instantLocal(date, h, tzProf);
      if (instant.getTime() - maintenant < DELAI_MIN_MS) continue;
      if (cycle && !heureUtile(instant, tzVisiteur, cycle)) continue;
      res.push(instant);
      if (res.length >= n) break;
    }
  }
  return res;
}

/** « mar. 2 déc. · 17 h » à l'heure du visiteur. */
export function libelleCreneau(instant, tz) {
  const zone = fuseauValide(tz) ? tz : 'America/Cayenne';
  const jour = new Intl.DateTimeFormat('fr-FR', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short' }).format(instant);
  const heure = new Intl.DateTimeFormat('fr-FR', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(instant)
    .replace(':00', ' h').replace(':', ' h ');
  return `${jour} · ${heure}`;
}

/**
 * Les profs à proposer, du plus adapté au moins adapté (3 au plus).
 * @param {object[]} profils  documents de `profils` ({ id, ...champs })
 * @param {object}   reponses { classe, matiere, mode, territoire, zone, echeance, delai }
 */
export function choisirProfs(profils, reponses, { maintenant = Date.now(), tzVisiteur, max = 3 } = {}) {
  const matiere = matiereDe(reponses?.matiere);
  const classe = classeDe(reponses?.classe);
  if (!matiere || !classe) return [];
  const territoire = reponses.territoire;
  const tz = tzVisiteur || territoireDe(territoire)?.tz || 'America/Cayenne';
  const mode = reponses.mode || 'indifferent';

  const candidats = [];
  for (const p of profils || []) {
    if (!p?.id || EXCLUS_SUGGESTIONS.has(p.id) || p.role !== 'teacher') continue;
    if (p.offer_enabled === false) continue; // masqué par le prof lui-même
    if (!subjectMatches(matiere.requete, texteMatieres(p))) continue;

    const niveaux = Array.isArray(p.teaching_levels) ? p.teaching_levels : [];
    if (niveaux.length && !niveaux.includes(classe.cycle)) continue;

    const terrProf = territoireDuProf(p);
    const local = !!terrProf && terrProf === territoire;
    const prixVisio = p.visio_enabled ? tarifsDuProf(p, true).heure : 0;
    const prixDomicile = p.presentiel_enabled !== false ? tarifsDuProf(p, false).heure : 0;
    let domicileOk = local && prixDomicile > 0;
    // Guyane : à domicile seulement dans la même zone, et seulement si on la connaît
    if (domicileOk && territoire === 'guyane') {
      domicileOk = !!reponses.zone && reponses.zone !== 'autre' && zoneGuyaneDeVille(p.city) === reponses.zone;
    }
    const visioOk = prixVisio > 0;

    let modeRetenu = null;
    if (mode === 'visio') modeRetenu = visioOk ? 'visio' : null;
    else if (mode === 'domicile') modeRetenu = domicileOk ? 'domicile' : null;
    else modeRetenu = domicileOk ? 'domicile' : (visioOk ? 'visio' : null);
    if (!modeRetenu) continue;

    const prochains = prochainsCreneaux(p.availability, { n: 2, maintenant, tzVisiteur: tz, cycle: classe.cycle });
    const reservable = prochains.length > 0;

    const nbAvis = Number(p.reviewsCount) || 0;
    const score = (reservable ? 30 : 0) // réservable tout de suite : devant, à égalité
      + (local ? 30 : 0)
      + (niveaux.length ? 20 : 0)
      + (modeRetenu === 'domicile' ? 10 : 0)
      + Math.min(10, nbAvis * 2)
      + (p.avatarUrl ? 5 : 0)
      // Le plus tôt disponible passe devant à égalité (jusqu'à 7 points sur une semaine)
      + (reservable ? Math.max(0, 7 - Math.floor((prochains[0].getTime() - maintenant) / 86400000)) : 0);

    const prixProf = modeRetenu === 'visio' ? prixVisio : prixDomicile;
    candidats.push({
      id: p.id,
      nom: p.fullName || [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Professeur',
      photo: p.avatarUrl || p.photoURL || null,
      ville: local ? (p.city || '') : '',
      territoireProf: terrProf ? territoireDe(terrProf)?.label : null,
      local,
      mode: modeRetenu,
      prixParent: prixProf + COMMISSION_EUR,
      nbAvis,
      note: Number(p.avgRating) || 0,
      niveaux,
      prochains,
      reservable,
      score,
    });
  }
  return candidats.sort((a, b) => b.score - a.score || a.prixParent - b.prixParent).slice(0, max);
}
