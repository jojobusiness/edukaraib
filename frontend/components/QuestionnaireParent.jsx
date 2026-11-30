import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MessageCircle, CalendarClock, MapPin } from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  CLASSES, MATIERES, MODES, TERRITOIRES, ZONES_GUYANE, ECHEANCES, DELAIS,
  rythmeConseille, resumeDemande, territoireDe,
} from '../../api/_questionnaire.mjs';
import { PROMO_NOEL, promoNoelActive } from '../../api/_promoNoel.mjs';
import { fuseauNavigateur } from '../../api/_fuseaux.mjs';
import { choisirProfs, libelleCreneau } from '../lib/questionnaire';
import { normalizeSubject } from '../lib/subjectMatch';
import { getAcquisitionRecord } from '../lib/acquisition';
import { envoyerVisite } from '../lib/visites';
import { memoriserPromoNoel } from '../lib/promo';
import { lienWhatsapp } from '../lib/contact';
import { setChatDraft } from '../lib/bacCampaign';

// Questionnaire du parent (PLAN_QUESTIONNAIRE_PARENT_30-11-2026).
// 5 questions, une par écran, puis 1 prof mis en avant + 2 autres au plus.
// Le contact est demandé APRÈS le résultat, et seulement s'il n'y a aucun prof
// il devient obligatoire (on promet un prof « dans la journée »).
// Mesure sans cookie : le compteur anonyme de visites (/questionnaire/...).

const ILE_VERS_TERRITOIRE = { guyane: 'guyane', martinique: 'martinique', guadeloupe: 'guadeloupe', 'la reunion': 'reunion', reunion: 'reunion' };
const MATIERE_DEPUIS_LIBELLE = { mathematiques: 'maths', maths: 'maths', anglais: 'anglais', francais: 'francais' };

function territoireParDefaut(ile) {
  const depuisPage = ILE_VERS_TERRITOIRE[normalizeSubject(ile)];
  if (depuisPage) return depuisPage;
  const tz = fuseauNavigateur();
  return TERRITOIRES.find((t) => t.tz === tz)?.id || '';
}

const compter = (etape) => envoyerVisite(`/questionnaire/${etape}`);

function Choix({ options, valeur, onChoisir, colonnes = 2 }) {
  return (
    <div className={`grid gap-2 ${colonnes === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChoisir(o.id)}
          className={`rounded-xl border px-3 py-3 text-left text-sm font-semibold transition ${
            valeur === o.id ? 'border-primary bg-primary/10 text-primary' : 'border-gray-200 bg-white text-gray-800 hover:border-primary'
          }`}
        >
          {o.label}
          {o.aide && <span className="block text-xs font-normal text-gray-500">{o.aide}</span>}
        </button>
      ))}
    </div>
  );
}

function CarteProf({ p, enAvant, tz, resume }) {
  const connecte = !!auth.currentUser;
  // Prof sans créneau utile (30/11/2026) : on lui écrit, il propose un horaire.
  const cible = p.reservable ? `/profils/${p.id}?reserver=1` : `/chat/${p.id}`;
  const lienAction = connecte ? cible : `/register?express=1&role=parent&next=${encodeURIComponent(cible)}`;
  const brouillon = `Bonjour, je cherche des cours pour mon enfant (${resume}). Quelles sont vos disponibilités pour un premier cours ?`;
  const lieu = p.local
    ? `Prof en ${p.territoireProf}${p.ville ? ` · ${p.ville}` : ''}`
    : p.territoireProf ? `En visio · prof en ${p.territoireProf}` : 'En visio';
  return (
    <div className={`rounded-2xl border bg-white p-4 shadow-sm ${enAvant ? 'border-primary ring-2 ring-primary/30' : ''}`}>
      {enAvant && <p className="mb-2 text-xs font-bold uppercase tracking-wide text-primary">Le plus adapté</p>}
      <div className="flex gap-3">
        {p.photo
          ? <img src={p.photo} alt="" className="h-16 w-16 shrink-0 rounded-full object-cover" />
          : <div className="h-16 w-16 shrink-0 rounded-full bg-gray-200" />}
        <div className="min-w-0">
          <p className="font-bold text-gray-900">{p.nom}</p>
          <p className="text-sm text-gray-600"><MapPin className="mr-1 inline h-3.5 w-3.5" />{lieu}</p>
          <p className="text-sm text-gray-900">
            <strong>{p.prixParent} €/h</strong> tout compris, {p.mode === 'visio' ? 'en visio' : 'à domicile'}
            {p.nbAvis > 0 && <span className="text-gray-500"> · ★ {p.note.toFixed(1)} ({p.nbAvis} avis)</span>}
          </p>
        </div>
      </div>
      {p.reservable ? (
        <p className="mt-3 text-sm text-gray-700">
          <CalendarClock className="mr-1 inline h-4 w-4" />
          Prochains créneaux : {p.prochains.map((i) => libelleCreneau(i, tz)).join(', ')}
        </p>
      ) : (
        <p className="mt-3 text-sm text-gray-700">
          <CalendarClock className="mr-1 inline h-4 w-4" />
          Pas d’horaire en ligne pour l’instant : écrivez-lui, il vous propose un créneau.
        </p>
      )}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Link
          to={lienAction}
          onClick={() => {
            if (p.reservable) return compter('reserver');
            setChatDraft(brouillon);
            compter('contacter-prof');
          }}
          className="flex-1 rounded-xl bg-primary px-4 py-2.5 text-center text-sm font-bold text-white hover:bg-primary-dark"
        >
          {p.reservable ? 'Réserver un 1ᵉʳ cours' : 'Contacter ce prof'}
        </Link>
        <a
          href={lienWhatsapp(`Bonjour, j'ai fait le questionnaire EduKaraib (${resume}). Le prof proposé : ${p.nom}. J'ai une question avant de réserver :`)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => compter('whatsapp')}
          className="flex-1 rounded-xl border border-green-600 px-4 py-2.5 text-center text-sm font-bold text-green-700 hover:bg-green-50"
        >
          <MessageCircle className="mr-1 inline h-4 w-4" />Poser une question avant
        </a>
      </div>
    </div>
  );
}

function FormulaireContact({ obligatoire, reponses, profs }) {
  const [f, setF] = useState({ prenom: '', email: '', telephone: '', offres: false, siteWeb: '' });
  const [etat, setEtat] = useState('');
  const maj = (k) => (e) => setF((x) => ({ ...x, [k]: k === 'offres' ? e.target.checked : e.target.value }));

  const envoyer = async (e) => {
    e.preventDefault();
    if (!f.email.trim() && !f.telephone.trim()) return setEtat('Indiquez un e-mail ou un numéro WhatsApp.');
    setEtat('envoi');
    try {
      const r = await fetch('/api/questionnaire-parent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reponses,
          profs: profs.map((p) => p.id),
          contact: { prenom: f.prenom, email: f.email, telephone: f.telephone },
          consentOffres: f.offres,
          siteWeb: f.siteWeb,
          page: typeof window !== 'undefined' ? window.location.pathname : '',
          acquisition: getAcquisitionRecord(),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        const msg = { INVALIDE_EMAIL: 'Cet e-mail ne semble pas valide.', INVALIDE_TELEPHONE: 'Ce numéro ne semble pas valide (avec l’indicatif, ex. +594…).', TROP_DE_DEMANDES: 'Trop de demandes aujourd’hui depuis cet appareil. Écrivez-nous sur WhatsApp.' }[d.error];
        return setEtat(msg || 'L’envoi n’a pas abouti. Réessayez, ou écrivez-nous sur WhatsApp.');
      }
      compter('contact');
      setEtat('ok');
    } catch {
      setEtat('L’envoi n’a pas abouti. Réessayez, ou écrivez-nous sur WhatsApp.');
    }
  };

  if (etat === 'ok') {
    return (
      <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
        C’est noté. {f.email ? 'Le résultat part à votre adresse e-mail. ' : ''}
        {obligatoire ? 'Nous vous proposons un professeur dans la journée.' : 'Un membre de l’équipe peut vous rappeler si vous le souhaitez.'}
      </div>
    );
  }

  return (
    <form onSubmit={envoyer} className="space-y-3 rounded-2xl border bg-white p-4">
      <p className="font-bold text-gray-900">
        {obligatoire ? 'Laissez-nous un contact : on vous trouve un prof dans la journée' : 'Recevoir ce résultat par e-mail, ou être rappelé sur WhatsApp'}
      </p>
      <input className="w-full rounded-lg border px-3 py-2 text-sm" placeholder="Votre prénom (facultatif)" value={f.prenom} onChange={maj('prenom')} maxLength={40} />
      <input className="w-full rounded-lg border px-3 py-2 text-sm" type="email" placeholder="Votre e-mail" value={f.email} onChange={maj('email')} />
      <input className="w-full rounded-lg border px-3 py-2 text-sm" type="tel" placeholder="Ou votre WhatsApp (+594…)" value={f.telephone} onChange={maj('telephone')} />
      {/* Piège à robots : invisible pour un humain */}
      <input type="text" name="site_web" tabIndex={-1} autoComplete="off" value={f.siteWeb} onChange={maj('siteWeb')} className="hidden" aria-hidden="true" />
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" className="mt-1" checked={f.offres} onChange={maj('offres')} />
        J’accepte de recevoir les offres d’EduKaraib (facultatif).
      </label>
      <button type="submit" disabled={etat === 'envoi'} className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
        {etat === 'envoi' ? 'Envoi…' : 'Envoyer'}
      </button>
      {etat && etat !== 'envoi' && <p className="text-sm text-red-600">{etat}</p>}
      <p className="text-xs text-gray-500">
        Vos réponses et votre contact servent seulement à vous proposer un professeur ; ils sont conservés 12 mois.{' '}
        <Link to="/privacy" className="underline">Confidentialité</Link>
      </p>
    </form>
  );
}

export default function QuestionnaireParent({ ile = '', matiere = '', titre = true }) {
  const matiereFixe = MATIERE_DEPUIS_LIBELLE[normalizeSubject(matiere)] || '';
  const [r, setR] = useState(() => ({
    classe: '', matiere: matiereFixe, mode: '', territoire: territoireParDefaut(ile), zone: '', echeance: '', delai: '',
  }));
  const [etape, setEtape] = useState(0);
  const [profils, setProfils] = useState(null);
  const [demarre, setDemarre] = useState(false);

  useEffect(() => {
    let actif = true;
    getDocs(query(collection(db, 'profils'), where('role', '==', 'teacher')))
      .then((s) => { if (actif) setProfils(s.docs.map((d) => ({ id: d.id, ...d.data() }))); })
      .catch(() => { if (actif) setProfils([]); });
    return () => { actif = false; };
  }, []);

  const etapes = ['classe', ...(matiereFixe ? [] : ['matiere']), 'mode', 'lieu', 'echeance', 'resultat'];
  const nom = etapes[etape];
  const besoinZone = r.territoire === 'guyane' && r.mode !== 'visio';
  const tz = territoireDe(r.territoire)?.tz || fuseauNavigateur() || 'America/Cayenne';

  const choisir = (cle, valeur, avancer = true) => {
    if (!demarre) { setDemarre(true); compter('debut'); }
    setR((x) => ({ ...x, [cle]: valeur }));
    if (avancer) setEtape((e) => e + 1);
  };

  const profs = useMemo(() => {
    if (nom !== 'resultat' || !profils) return null;
    let res = choisirProfs(profils, r, { tzVisiteur: tz });
    let repli = false;
    // À domicile sans prof proche : on propose la visio, en le disant (jamais un écran vide)
    if (!res.length && r.mode === 'domicile') {
      res = choisirProfs(profils, { ...r, mode: 'visio' }, { tzVisiteur: tz });
      repli = res.length > 0;
    }
    return { liste: res, repli };
  }, [nom, profils, r, tz]);

  useEffect(() => {
    if (!profs) return;
    compter(profs.liste.length ? 'resultat' : 'aucun-prof');
    if (promoNoelActive()) memoriserPromoNoel();
  }, [profs]);

  const resume = resumeDemande(r);
  const rythme = rythmeConseille(r);
  const progression = Math.round((Math.min(etape, etapes.length - 1) / (etapes.length - 1)) * 100);

  return (
    <div id="questionnaire" className="mx-auto w-full max-w-xl scroll-mt-20">
      {titre && nom !== 'resultat' && (
        <div className="mb-4">
          <h2 className="text-2xl font-extrabold text-gray-900">Votre enfant a décroché ce trimestre ?</h2>
          <p className="text-gray-600">En 2 minutes, on vous propose le prof qui lui correspond, avec ses prochains créneaux.</p>
        </div>
      )}
      {nom !== 'resultat' && (
        <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-gray-200" aria-hidden="true">
          <div className="h-full bg-primary transition-all" style={{ width: `${progression}%` }} />
        </div>
      )}
      {etape > 0 && (
        <button type="button" onClick={() => setEtape((e) => e - 1)} className="mb-3 inline-flex items-center gap-1 text-sm text-gray-600 hover:text-primary">
          <ArrowLeft className="h-4 w-4" /> Retour
        </button>
      )}

      {nom === 'classe' && (<><p className="mb-3 font-bold text-gray-900">En quelle classe est votre enfant ?</p><Choix options={CLASSES} valeur={r.classe} onChoisir={(v) => choisir('classe', v)} /></>)}
      {nom === 'matiere' && (<><p className="mb-3 font-bold text-gray-900">Quelle matière vous inquiète le plus ?</p><Choix options={MATIERES} valeur={r.matiere} onChoisir={(v) => choisir('matiere', v)} /></>)}
      {nom === 'mode' && (<><p className="mb-3 font-bold text-gray-900">Les cours, vous les voyez comment ?</p><Choix options={MODES} valeur={r.mode} onChoisir={(v) => choisir('mode', v)} colonnes={1} /></>)}
      {nom === 'lieu' && (
        <>
          <p className="mb-3 font-bold text-gray-900">Où habitez-vous ?</p>
          <Choix options={TERRITOIRES} valeur={r.territoire} onChoisir={(v) => choisir('territoire', v, !(v === 'guyane' && r.mode !== 'visio'))} />
          {besoinZone && (
            <div className="mt-4">
              <p className="mb-3 font-bold text-gray-900">Dans quelle commune ?</p>
              <Choix options={ZONES_GUYANE} valeur={r.zone} onChoisir={(v) => choisir('zone', v)} colonnes={1} />
            </div>
          )}
          {r.territoire && !besoinZone && (
            <button type="button" onClick={() => setEtape((e) => e + 1)} className="mt-4 w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">Continuer</button>
          )}
        </>
      )}
      {nom === 'echeance' && (
        <>
          <p className="mb-3 font-bold text-gray-900">Quelle est la prochaine échéance ?</p>
          <Choix options={ECHEANCES} valeur={r.echeance} onChoisir={(v) => choisir('echeance', v, v === 'aucune')} colonnes={1} />
          {r.echeance && r.echeance !== 'aucune' && (
            <div className="mt-4">
              <p className="mb-3 font-bold text-gray-900">C’est pour quand, à peu près ?</p>
              <Choix options={DELAIS} valeur={r.delai} onChoisir={(v) => choisir('delai', v)} colonnes={1} />
            </div>
          )}
        </>
      )}

      {nom === 'resultat' && (
        <div className="space-y-4">
          <p className="text-sm text-gray-600">{resume}</p>
          {!profs ? (
            <p className="text-gray-500">On cherche le bon prof…</p>
          ) : profs.liste.length ? (
            <>
              <h2 className="text-2xl font-extrabold text-gray-900">Le prof qui correspond à votre enfant</h2>
              {profs.repli && (
                <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                  Pas de prof à domicile près de chez vous pour l’instant : ces profs donnent cours en visio, aux mêmes horaires.
                </p>
              )}
              {profs.liste.map((p, i) => <CarteProf key={p.id} p={p} enAvant={i === 0} tz={tz} resume={resume} />)}
              <p className="text-xs text-gray-500">Horaires affichés à votre heure ({territoireDe(r.territoire)?.label || 'heure locale'}).</p>
            </>
          ) : (
            <div className="rounded-2xl border bg-white p-4">
              <h2 className="text-xl font-extrabold text-gray-900">On vous trouve un prof dans la journée</h2>
              <p className="mt-1 text-sm text-gray-700">Aucun prof ne correspond exactement pour l’instant. Laissez-nous un contact, ou écrivez-nous directement sur WhatsApp.</p>
              <a href={lienWhatsapp(`Bonjour, je cherche un prof : ${resume}.`)} target="_blank" rel="noopener noreferrer" onClick={() => compter('whatsapp')} className="mt-3 inline-block rounded-xl border border-green-600 px-4 py-2 text-sm font-bold text-green-700">
                <MessageCircle className="mr-1 inline h-4 w-4" />Écrire sur WhatsApp
              </a>
            </div>
          )}

          {profs && (
            <div className="rounded-2xl bg-sky-50 p-4 text-sm text-sky-900">
              <strong>Notre conseil :</strong> {rythme.texte}
            </div>
          )}
          {profs && promoNoelActive() && (
            <div className="rounded-2xl bg-yellow-50 p-4 text-sm text-yellow-900">
              🎄 <strong>Offre de Noël</strong> : −5 € sur le 1ᵉʳ cours ou −20 € sur un pack, avec le code <strong>{PROMO_NOEL.code}</strong>, jusqu’au {PROMO_NOEL.finAffichee}. Il sera déjà rempli au moment de payer.
            </div>
          )}
          {profs && <FormulaireContact obligatoire={!profs.liste.length} reponses={r} profs={profs.liste} />}
          <button type="button" onClick={() => setEtape(0)} className="text-sm text-gray-500 underline">Recommencer</button>
        </div>
      )}
    </div>
  );
}
