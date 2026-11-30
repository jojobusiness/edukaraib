import React, { useEffect, useState } from 'react';
import { collection, doc, getDocs, limit, orderBy, query, updateDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../../lib/firebase';
import {
  STATUTS_DEMANDE, classeDe, matiereDe, territoireDe, zoneGuyaneDe, ECHEANCES, DELAIS, MODES, rythmeConseille,
} from '../../../api/_questionnaire.mjs';

// Onglet admin « Demandes à placer » (30/11/2026, PLAN_QUESTIONNAIRE_PARENT § Q2-Q3).
// Une ligne par parent qui a laissé un contact après le questionnaire. Joseph y
// suit chaque demande : nouveau → contacté → placé → payé (ou abandon).
// Promesse faite au parent quand aucun prof ne correspond : un prof dans la journée.

const LIBELLES = { nouveau: 'Nouveau', contacte: 'Contacté', place: 'Placé', paye: 'Payé', abandon: 'Abandon' };
const COULEURS = { nouveau: 'bg-red-100 text-red-800', contacte: 'bg-amber-100 text-amber-800', place: 'bg-sky-100 text-sky-800', paye: 'bg-green-100 text-green-800', abandon: 'bg-gray-100 text-gray-600' };
const libelle = (liste, id) => liste.find((x) => x.id === id)?.label || '—';

function depuis(ts) {
  const d = ts?.toDate?.() || (ts ? new Date(ts) : null);
  if (!d) return '';
  const h = Math.round((Date.now() - d.getTime()) / 3600000);
  if (h < 1) return 'à l’instant';
  if (h < 48) return `il y a ${h} h`;
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export default function DemandesParents() {
  const [demandes, setDemandes] = useState(null);
  const [filtre, setFiltre] = useState('a-traiter');

  useEffect(() => {
    getDocs(query(collection(db, 'demandes_parents'), orderBy('created_at', 'desc'), limit(200)))
      .then((s) => setDemandes(s.docs.map((d) => ({ id: d.id, ...d.data() }))))
      .catch((e) => { toast.error('Lecture impossible : ' + (e?.message || '')); setDemandes([]); });
  }, []);

  const changerStatut = async (d, statut) => {
    try {
      await updateDoc(doc(db, 'demandes_parents', d.id), { statut, statut_at: new Date() });
      setDemandes((liste) => liste.map((x) => (x.id === d.id ? { ...x, statut } : x)));
    } catch (e) {
      toast.error('Statut non enregistré : ' + (e?.message || ''));
    }
  };

  if (!demandes) return <p className="text-gray-500">Chargement…</p>;
  const aTraiter = demandes.filter((d) => ['nouveau', 'contacte'].includes(d.statut));
  const liste = filtre === 'a-traiter' ? aTraiter : demandes;
  const compte = (s) => demandes.filter((d) => d.statut === s).length;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-white p-4">
        <h2 className="text-lg font-bold text-gray-900">Demandes à placer</h2>
        <p className="text-sm text-gray-600">
          Parents qui ont laissé un contact après le questionnaire (/trouver-un-prof et pages /cours-*).
          Sans prof trouvé, on leur a promis un prof <strong>dans la journée</strong>.
        </p>
        <p className="mt-2 text-sm text-gray-700">
          {demandes.length} demande(s) · {STATUTS_DEMANDE.map((s) => `${LIBELLES[s]} ${compte(s)}`).join(' · ')}
        </p>
        <div className="mt-3 flex gap-2">
          {[['a-traiter', `À traiter (${aTraiter.length})`], ['toutes', 'Toutes']].map(([id, txt]) => (
            <button key={id} type="button" onClick={() => setFiltre(id)} className={`rounded-lg border px-3 py-1.5 text-sm ${filtre === id ? 'border-primary bg-primary text-white' : 'bg-white'}`}>{txt}</button>
          ))}
        </div>
      </div>

      {!liste.length && <p className="text-gray-500">Aucune demande {filtre === 'a-traiter' ? 'à traiter' : 'pour l’instant'}.</p>}

      {liste.map((d) => {
        const r = d.reponses || {};
        const c = d.contact || {};
        const tel = c.telephone ? c.telephone.replace(/^\+/, '') : '';
        return (
          <div key={d.id} className="rounded-xl border bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-gray-900">
                {d.aucun_prof && <span className="mr-2 rounded bg-red-600 px-2 py-0.5 text-xs text-white">AUCUN PROF</span>}
                {d.resume || matiereDe(r.matiere)?.label}
              </p>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${COULEURS[d.statut] || ''}`}>{LIBELLES[d.statut] || d.statut}</span>
            </div>
            <p className="mt-1 text-sm text-gray-600">
              {classeDe(r.classe)?.label} · {matiereDe(r.matiere)?.label} · {libelle(MODES, r.mode)} · {territoireDe(r.territoire)?.label}
              {r.zone ? ` (${zoneGuyaneDe(r.zone)?.label})` : ''} · {libelle(ECHEANCES, r.echeance)}{r.delai ? `, ${libelle(DELAIS, r.delai).toLowerCase()}` : ''}
              {' · '}{depuis(d.created_at)}
            </p>
            <p className="mt-1 text-sm text-gray-500">Conseil donné : {rythmeConseille(r).texte}</p>
            <p className="mt-2 text-sm">
              <strong>{c.prenom || 'Parent'}</strong>
              {c.email && <> · <a className="text-sky-700 underline" href={`mailto:${c.email}`}>{c.email}</a></>}
              {tel && <> · <a className="text-green-700 underline" href={`https://wa.me/${tel}`} target="_blank" rel="noopener noreferrer">WhatsApp {c.telephone}</a></>}
              {d.consent_offres ? ' · accepte les offres' : ''}
            </p>
            <p className="mt-1 text-sm text-gray-700">
              Profs proposés : {(d.profs_proposes || []).length
                ? d.profs_proposes.map((p, i) => <React.Fragment key={p.uid}>{i > 0 && ', '}<a className="text-primary underline" href={`/profils/${p.uid}`} target="_blank" rel="noopener noreferrer">{p.nom}</a></React.Fragment>)
                : 'aucun'}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Source : {d.acquisition?.source || 'inconnu'}{d.acquisition?.campaign ? ` / ${d.acquisition.campaign}` : ''} · page {d.page}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {STATUTS_DEMANDE.map((s) => (
                <button key={s} type="button" disabled={d.statut === s} onClick={() => changerStatut(d, s)} className={`rounded-lg border px-3 py-1 text-xs ${d.statut === s ? 'border-gray-300 bg-gray-100 text-gray-400' : 'bg-white hover:border-primary'}`}>
                  {LIBELLES[s]}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
