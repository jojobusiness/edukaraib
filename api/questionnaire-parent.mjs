// POST /api/questionnaire-parent — un parent SANS compte laisse son contact après
// le questionnaire (PLAN_QUESTIONNAIRE_PARENT § Q3, 30/11/2026).
//
// Formulaire public, donc tout est vérifié ici :
//   - réponses dans des listes fermées, contact contrôlé (api/_questionnaire.mjs) ;
//   - piège à robots (champ caché) ; 5 demandes par jour et par adresse IP ;
//   - le mail au parent ne contient QUE ce que le serveur écrit (noms des profs lus
//     dans la base, jamais un texte venu du formulaire) et part une fois par jour
//     et par adresse : le site ne peut pas servir de relais de spam ;
//   - personne ne lit ni n'écrit `demandes_parents` depuis le navigateur (règles) :
//     seul l'admin la lit, dans l'onglet « Demandes à placer ».
// Conservation : 12 mois (expire_at), purgée par le cron quotidien.
import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { Resend } from 'resend';
import { adminDb } from './_firebaseAdmin.mjs';
import { captureError } from './_sentry.mjs';
import { acquisitionRecord } from './_acquisition.mjs';
import { ADMIN_INBOX } from './_adminInbox.mjs';
import { tagType } from './_suiviEmails.mjs';
import { tarifsDuProf } from './_tarifs.mjs';
import {
  validerDemande, resumeDemande, rythmeConseille, classeDe, matiereDe, territoireDe,
  zoneGuyaneDe, CONSERVATION_MOIS, ECHEANCES, DELAIS, MODES,
} from './_questionnaire.mjs';
import { PROMO_NOEL, promoNoelActive } from './_promoNoel.mjs';

const FROM = 'EduKaraib <notifications@edukaraib.com>';
const SITE = 'https://www.edukaraib.com';
const MAX_PAR_IP_ET_JOUR = 5;
const WHATSAPP = 'https://wa.me/33766437668';

const ech = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 32);
const jour = () => new Date().toISOString().slice(0, 10);

function lireCorps(req) {
  try {
    if (!req.body) return {};
    return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    return {};
  }
}

/** Compteur atomique : true si la limite du jour est atteinte. */
async function limiteAtteinte(cle, max) {
  const ref = adminDb.collection('limites').doc(cle);
  return adminDb.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const n = s.exists ? Number(s.data().n) || 0 : 0;
    if (n >= max) return true;
    tx.set(ref, { n: n + 1, expire_at: new Date(Date.now() + 2 * 86400000) }, { merge: true });
    return false;
  });
}

/** Les profs proposés, relus dans la base (jamais ce que dit le navigateur). */
async function profsDepuisBase(uids, mode) {
  const docs = await Promise.all(uids.map((u) => adminDb.collection('profils').doc(u).get()));
  return docs.filter((d) => d.exists && d.data()?.role === 'teacher').map((d) => {
    const p = d.data();
    const visio = mode === 'visio' || (mode === 'indifferent' && p.visio_enabled);
    const heure = tarifsDuProf(p, visio).heure;
    return { uid: d.id, nom: p.fullName || 'Professeur', prixParent: heure > 0 ? heure + 10 : null };
  });
}

const libelle = (liste, id) => liste.find((x) => x.id === id)?.label || '—';

function mailAdmin(demande, profs, resume) {
  const r = demande.reponses;
  const c = demande.contact;
  const ligne = (k, v) => `<tr><td style="padding:4px 12px 4px 0;color:#64748b">${k}</td><td style="padding:4px 0;font-weight:600">${v}</td></tr>`;
  const tel = c.telephone ? `<a href="https://wa.me/${ech(c.telephone.replace(/^\+/, ''))}">${ech(c.telephone)}</a> (WhatsApp)` : '—';
  return `<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f172a">
<p style="font-size:16px;font-weight:700">${demande.aucun_prof ? '⚠️ À PLACER : aucun prof trouvé' : 'Nouvelle demande d’un parent'}</p>
<table>${ligne('Demande', ech(resume))}${ligne('Classe', ech(classeDe(r.classe)?.label))}${ligne('Matière', ech(matiereDe(r.matiere)?.label))}
${ligne('Mode', ech(libelle(MODES, r.mode)))}${ligne('Lieu', ech(territoireDe(r.territoire)?.label) + (r.zone ? ` · ${ech(zoneGuyaneDe(r.zone)?.label)}` : ''))}
${ligne('Échéance', ech(libelle(ECHEANCES, r.echeance)) + (r.delai ? ` · ${ech(libelle(DELAIS, r.delai))}` : ''))}
${ligne('Prénom', ech(c.prenom || '—'))}${ligne('E-mail', c.email ? `<a href="mailto:${ech(c.email)}">${ech(c.email)}</a>` : '—')}${ligne('Téléphone', tel)}
${ligne('Offres', demande.consent_offres ? 'accepte' : 'non')}${ligne('Source', ech(`${demande.acquisition.source}${demande.acquisition.campaign ? ' / ' + demande.acquisition.campaign : ''}`))}
${ligne('Profs proposés', profs.length ? profs.map((p) => `<a href="${SITE}/profils/${ech(p.uid)}">${ech(p.nom)}</a>`).join(', ') : 'aucun')}</table>
<p><a href="${SITE}/admin/dashboard?tab=demandes">Ouvrir « Demandes à placer »</a>${demande.aucun_prof ? ' — promesse faite au parent : un prof <strong>dans la journée</strong>.' : ''}</p></div>`;
}

function mailParent(demande, profs) {
  const r = demande.reponses;
  const rythme = rythmeConseille(r);
  const bonjour = demande.contact.prenom ? `Bonjour ${ech(demande.contact.prenom)},` : 'Bonjour,';
  const cartes = profs.map((p) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0">
<strong>${ech(p.nom)}</strong>${p.prixParent ? ` · ${p.prixParent} €/h tout compris` : ''}<br/>
<a href="${SITE}/profils/${ech(p.uid)}?utm_source=email&utm_medium=email&utm_campaign=questionnaire" style="color:#00804B;font-weight:700">Voir son profil, ses horaires, le contacter</a></td></tr>`).join('');
  const noel = promoNoelActive() ? `<p style="background:#fef9c3;padding:10px 14px;border-radius:8px">🎄 <strong>Offre de Noël</strong> : −5 € sur le 1ᵉʳ cours ou −20 € sur un pack, avec le code <strong>${PROMO_NOEL.code}</strong>, jusqu’au ${PROMO_NOEL.finAffichee}.</p>` : '';
  return `<div style="font-family:Arial,sans-serif;font-size:15px;color:#0f172a;line-height:1.6;max-width:540px">
<p>${bonjour}</p>
<p>Voici le résultat de votre recherche : <strong>${ech(resumeDemande(r))}</strong>.</p>
${profs.length ? `<table style="width:100%;border-collapse:collapse">${cartes}</table>` : '<p><strong>Nous vous trouvons un professeur dans la journée</strong> et nous revenons vers vous.</p>'}
<p><strong>Notre conseil :</strong> ${ech(rythme.texte)}</p>
${noel}
<p>Une question avant de réserver ? <a href="${WHATSAPP}">Écrivez-nous sur WhatsApp</a> ou répondez à cet e-mail : un membre de l’équipe vous répond.</p>
<p>L’équipe EduKaraib</p>
<p style="font-size:12px;color:#94a3b8">Vous recevez ce message parce que vous l’avez demandé sur edukaraib.com. Vos réponses sont conservées ${CONSERVATION_MOIS} mois. <a href="${SITE}/privacy">Confidentialité</a></p></div>`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  const corps = lireCorps(req);

  // Piège à robots : un humain ne voit pas ce champ. On répond « ok » sans rien faire.
  if (corps.siteWeb) return res.status(200).json({ ok: true });

  const v = validerDemande(corps);
  if (!v.ok) return res.status(400).json({ error: `INVALIDE_${v.erreur}` });
  const demande = v.demande;

  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'inconnue';
  try {
    if (await limiteAtteinte(`questionnaire_${hash(`${ip}|${jour()}`)}`, MAX_PAR_IP_ET_JOUR)) {
      return res.status(429).json({ error: 'TROP_DE_DEMANDES' });
    }

    const profs = await profsDepuisBase(demande.profs_proposes, demande.reponses.mode);
    demande.profs_proposes = profs.map((p) => ({ uid: p.uid, nom: p.nom }));
    demande.aucun_prof = profs.length === 0;
    demande.acquisition = acquisitionRecord(corps.acquisition);
    const resume = resumeDemande(demande.reponses);

    const ref = await adminDb.collection('demandes_parents').add({
      ...demande,
      resume,
      statut: 'nouveau',
      created_at: FieldValue.serverTimestamp(),
      expire_at: new Date(Date.now() + CONSERVATION_MOIS * 30.5 * 86400000),
    });

    // Envois awaités : Vercel gèle la fonction dès la réponse.
    const resend = new Resend(process.env.RESEND_API_KEY);
    const envois = [resend.emails.send({
      tags: tagType('demande_parent_admin'), from: FROM, to: [ADMIN_INBOX],
      subject: `${demande.aucun_prof ? '⚠️ À placer — ' : 'Demande parent — '}${resume}`,
      html: mailAdmin(demande, profs, resume),
      ...(demande.contact.email ? { replyTo: demande.contact.email } : {}),
    })];
    if (demande.contact.email && !(await limiteAtteinte(`resultat_${hash(`${demande.contact.email}|${jour()}`)}`, 1))) {
      envois.push(resend.emails.send({
        tags: tagType('resultat_questionnaire'), from: FROM, to: [demande.contact.email],
        replyTo: ADMIN_INBOX,
        subject: 'Votre résultat EduKaraib : le prof qui correspond à votre enfant',
        html: mailParent(demande, profs),
      }));
    }
    const resultats = await Promise.allSettled(envois);
    resultats.forEach((r) => {
      if (r.status === 'rejected' || r.value?.error) console.warn('[questionnaire] mail:', r.reason?.message || r.value?.error?.message);
    });

    return res.status(200).json({ ok: true, id: ref.id });
  } catch (e) {
    captureError?.(e, { route: 'questionnaire-parent' });
    console.error('[questionnaire] erreur', e?.message);
    return res.status(500).json({ error: 'ERREUR_SERVEUR' });
  }
}
