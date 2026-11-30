// Questionnaire du parent (30/11/2026). Profils inspirés de la base réelle :
// l'essai sur la prod proposait 1 h du matin (prof à La Réunion), 8 h un mardi,
// et un prof de Saint-Laurent « à domicile » à un parent de Cayenne.
import { describe, it, expect } from 'vitest';
import { choisirProfs, heureUtile, prochainsCreneaux, EXCLUS_SUGGESTIONS } from '../lib/questionnaire';
import { validerDemande, rythmeConseille, telephonePropre, territoireDuProf, zoneGuyaneDeVille } from '../../api/_questionnaire.mjs';

// Lundi 30/11/2026, 12 h à Cayenne
const MAINTENANT = Date.parse('2026-11-30T15:00:00Z');
const SOIRS = { Lun: [17, 18], Mar: [17, 18], Mer: [14, 15], Jeu: [17, 18], Ven: [17, 18], Sam: [10, 11], Dim: [] };
const prof = (id, extra = {}) => ({
  id, role: 'teacher', fullName: id, avatarUrl: 'x.jpg', subjects: 'Maths', price_per_hour: 20,
  visio_enabled: true, visio_same_rate: true, presentiel_enabled: true,
  teaching_levels: ['Collège', 'Lycée'], availability: { modele: SOIRS, fuseau: 'America/Cayenne' }, city: 'Matoury', ...extra,
});
const BASE = { classe: '3e', matiere: 'maths', mode: 'indifferent', territoire: 'guyane', echeance: 'brevet-blanc', delai: '2-6-semaines' };
const ids = (liste) => liste.map((p) => p.id);

describe('choix du prof', () => {
  it('jamais le compte prof de Joseph ni un profil masqué ; le prof sans créneau est proposé à contacter, après', () => {
    const profils = [prof([...EXCLUS_SUGGESTIONS][0]), prof('sansCreneau', { availability: {}, avatarUrl: null }), prof('masque', { offer_enabled: false }), prof('ok')];
    const res = choisirProfs(profils, BASE, { maintenant: MAINTENANT });
    expect(ids(res)).toEqual(['ok', 'sansCreneau']);
    expect(res.map((p) => p.reservable)).toEqual([true, false]);
    expect(res[1].prochains).toEqual([]);
  });

  it('un niveau déclaré qui ne couvre pas la classe exclut le prof', () => {
    const profils = [prof('primaire', { teaching_levels: ['Primaire'] }), prof('college')];
    expect(ids(choisirProfs(profils, BASE, { maintenant: MAINTENANT }))).toEqual(['college']);
  });

  it('« local » seulement si le territoire est sûr : une ville « Cayenne » seule ne suffit pas', () => {
    const [p] = choisirProfs([prof('villeSeule', { availability: { modele: SOIRS }, city: 'Cayenne' })], BASE, { maintenant: MAINTENANT });
    expect(p.local).toBe(false);
    expect(p.ville).toBe('');
    expect(p.mode).toBe('visio');
  });

  it('à domicile en Guyane : même zone seulement (Saint-Laurent n’est pas près de Cayenne)', () => {
    const profils = [prof('stLaurent', { city: 'Saint-Laurent-du-Maroni' }), prof('matoury', { city: 'Matoury' })];
    const res = choisirProfs(profils, { ...BASE, mode: 'domicile', zone: 'ile-de-cayenne' }, { maintenant: MAINTENANT });
    expect(ids(res)).toEqual(['matoury']);
    expect(res[0].mode).toBe('domicile');
  });

  it('commune inconnue : pas de domicile promis, la visio est proposée', () => {
    const [p] = choisirProfs([prof('matoury')], BASE, { maintenant: MAINTENANT });
    expect(p.mode).toBe('visio');
  });

  it('prix montré = prix payé par la famille (prof + 10 €), tarif visio séparé compris', () => {
    const [p] = choisirProfs([prof('visio35', { price_per_hour: 0, presentiel_enabled: false, visio_same_rate: false, visio_price_per_hour: 35 })], { ...BASE, mode: 'visio' }, { maintenant: MAINTENANT });
    expect(p.prixParent).toBe(45);
  });

  it('prof à La Réunion dont les heures tombent la nuit en Guyane : aucun créneau proposé, « à contacter »', () => {
    const reunion = prof('reunion', { availability: { modele: SOIRS, fuseau: 'Indian/Reunion' } });
    const [p] = choisirProfs([reunion], { ...BASE, mode: 'visio' }, { maintenant: MAINTENANT });
    expect(p.reservable).toBe(false);
    expect(p.prochains).toEqual([]);
  });

  it('matière : « Maths » trouve « Mathématiques », NSI trouve « Informatique »', () => {
    const profils = [prof('math', { subjects: 'Mathématiques' }), prof('nsi', { subjects: 'NSI, Python' })];
    expect(ids(choisirProfs(profils, BASE, { maintenant: MAINTENANT }))).toEqual(['math']);
    expect(ids(choisirProfs(profils, { ...BASE, matiere: 'informatique' }, { maintenant: MAINTENANT }))).toEqual(['nsi']);
  });

  it('3 profs au plus, le local d’abord', () => {
    const profils = ['a', 'b', 'c', 'd'].map((id) => prof(id, { availability: { modele: SOIRS } }));
    profils.push(prof('local'));
    const res = choisirProfs(profils, BASE, { maintenant: MAINTENANT });
    expect(res).toHaveLength(3);
    expect(res[0].id).toBe('local');
  });
});

describe('créneaux utiles, à l’heure du parent', () => {
  it('jours d’école après 16 h, mercredi après-midi, week-end en journée', () => {
    const cay = (iso) => new Date(Date.parse(`${iso}-03:00`));
    expect(heureUtile(cay('2026-12-01T08:00:00'), 'America/Cayenne', 'Collège')).toBe(false); // mardi 8 h
    expect(heureUtile(cay('2026-12-01T17:00:00'), 'America/Cayenne', 'Collège')).toBe(true);
    expect(heureUtile(cay('2026-12-02T14:00:00'), 'America/Cayenne', 'Lycée')).toBe(true);    // mercredi
    expect(heureUtile(cay('2026-12-05T10:00:00'), 'America/Cayenne', 'Collège')).toBe(true);  // samedi
    expect(heureUtile(cay('2026-12-01T10:00:00'), 'America/Cayenne', 'Supérieur')).toBe(true);
  });

  it('jamais dans les 12 h qui viennent', () => {
    const [premier] = prochainsCreneaux({ modele: { Lun: [17], Mar: [17] }, fuseau: 'America/Cayenne' }, { maintenant: MAINTENANT, tzVisiteur: 'America/Cayenne' });
    expect(premier.toISOString()).toBe('2026-12-01T20:00:00.000Z'); // mardi 17 h, pas lundi 17 h (5 h après)
  });
});

describe('territoires et zones', () => {
  it('le territoire vient du fuseau des dispos', () => {
    expect(territoireDuProf({ availability: { fuseau: 'America/Guadeloupe' } })).toBe('guadeloupe');
    expect(territoireDuProf({ city: 'Cayenne' })).toBeNull();
    expect(zoneGuyaneDeVille('Rémire-Montjoly')).toBe('ile-de-cayenne');
    expect(zoneGuyaneDeVille('Saint-Laurent-du-Maroni')).toBe('ouest');
  });
});

describe('le conseil de rythme', () => {
  it('suit l’échéance', () => {
    expect(rythmeConseille({ echeance: 'brevet-blanc', delai: 'moins-2-semaines' }).texte).toMatch(/2 cours par semaine d’ici le brevet blanc/);
    expect(rythmeConseille({ echeance: 'bac', delai: '2-6-semaines' })).toMatchObject({ parSemaine: 1, pack: 5 });
    expect(rythmeConseille({ echeance: 'aucune' }).texte).toMatch(/remonter la moyenne/);
  });
});

describe('demande envoyée sans compte (API)', () => {
  const ok = { reponses: { classe: '3e', matiere: 'maths', mode: 'visio', territoire: 'guyane', echeance: 'aucune' }, contact: { email: 'Parent@Exemple.fr' } };
  it('accepte une demande propre, e-mail en minuscules', () => {
    const v = validerDemande(ok);
    expect(v.ok).toBe(true);
    expect(v.demande.contact.email).toBe('parent@exemple.fr');
  });
  it('refuse toute valeur hors liste, et une demande sans contact', () => {
    expect(validerDemande({ ...ok, reponses: { ...ok.reponses, matiere: '<script>' } })).toEqual({ ok: false, erreur: 'MATIERE' });
    expect(validerDemande({ ...ok, contact: {} })).toEqual({ ok: false, erreur: 'CONTACT' });
    expect(validerDemande({ ...ok, contact: { email: 'pas-un-mail' } })).toEqual({ ok: false, erreur: 'EMAIL' });
  });
  it('nettoie le prénom, garde 3 profs au plus, jette les identifiants douteux', () => {
    const v = validerDemande({ ...ok, contact: { prenom: '<b>Marie</b>', telephone: '+594 694 12 34 56' }, profs: ['abcdefghij1', '../x', 'abcdefghij2', 'abcdefghij3', 'abcdefghij4'] });
    expect(v.demande.contact.prenom).toBe('bMarie/b');
    expect(v.demande.contact.telephone).toBe('+594694123456');
    expect(v.demande.profs_proposes).toEqual(['abcdefghij1', 'abcdefghij2', 'abcdefghij3']);
  });
  it('téléphone', () => {
    expect(telephonePropre('0694 12 34 56')).toBe('0694123456');
    expect(telephonePropre('12')).toBeNull();
    expect(telephonePropre('')).toBe('');
  });
});

// Parcours à l'écran (Firestore simulé vide : c'est le cas « aucun prof »).
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import QuestionnaireParent from '../components/QuestionnaireParent';

describe('écran du questionnaire', () => {
  it('5 réponses → jamais un écran vide : « un prof dans la journée » + contact obligatoire', async () => {
    render(<MemoryRouter><QuestionnaireParent /></MemoryRouter>);
    expect(screen.getByText('Votre enfant a décroché ce trimestre ?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '3ᵉ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Maths' }));
    fireEvent.click(screen.getByRole('button', { name: /En visio/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Martinique' }));
    fireEvent.click(screen.getByRole('button', { name: /Pas d’échéance précise/ }));
    await waitFor(() => expect(screen.getByText('On vous trouve un prof dans la journée')).toBeTruthy());
    expect(screen.getByText('Laissez-nous un contact : on vous trouve un prof dans la journée')).toBeTruthy();
    expect(screen.getByText(/Notre conseil/)).toBeTruthy();
  });

  it('page Guyane à domicile : la commune est demandée avant de continuer', () => {
    render(<MemoryRouter><QuestionnaireParent ile="Guyane" matiere="Mathématiques" /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Seconde' }));
    fireEvent.click(screen.getByRole('button', { name: /À domicile/ })); // la matière est déjà fixée par la page
    expect(screen.getByText('Dans quelle commune ?')).toBeTruthy();
  });
});

describe('prof sans créneau (décision du 30/11 après-midi)', () => {
  it('la carte propose « Contacter ce prof » au lieu des créneaux', async () => {
    const { getDocs } = await import('firebase/firestore');
    getDocs.mockResolvedValueOnce({ docs: [{ id: 'profSansCreneau', data: () => { const { id: _id, ...d } = prof('x', { availability: {}, fullName: 'Prof Sans Créneau' }); return d; } }] });
    render(<MemoryRouter><QuestionnaireParent /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: '3ᵉ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Maths' }));
    fireEvent.click(screen.getByRole('button', { name: /En visio/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guyane' }));
    fireEvent.click(screen.getByRole('button', { name: /Pas d’échéance précise/ }));
    await waitFor(() => expect(screen.getByText('Prof Sans Créneau')).toBeTruthy());
    const lien = screen.getByRole('link', { name: 'Contacter ce prof' });
    // connecté : /chat/<uid> ; sinon inscription « parent » qui ramène à la conversation
    expect(lien.getAttribute('href')).toMatch(/^\/chat\/profSansCreneau$|role=parent.*%2Fchat%2FprofSansCreneau/);
    expect(screen.getByText(/Pas d’horaire en ligne pour l’instant/)).toBeTruthy();
  });
});
