import { stripe } from '../_stripe.mjs';
import { adminDb, verifyAuth } from '../_firebaseAdmin.mjs';
import { captureError } from '../_sentry.mjs';
import {
  PARTNERS_COLLECTION, PARTNER_USAGES_COLLECTION, isPartnerModel, needsUsageChecks,
  normalizePartnerCode, PARTNER_CODE_REGEX, isCreateur, partnerAmounts, partnerRefusalReason,
} from '../_partners.mjs';
import { fraisStripeEstimes } from '../_marge.mjs';
import { tarifsDuProf, montantProfCents, maxCoursDuPack } from '../_tarifs.mjs';
import { estCodeNoel, remiseNoel, idUsageNoel, PROMO_NOEL } from '../_promoNoel.mjs';

// -- helpers lecture corps & num
function readBody(req) {
  try {
    if (!req.body) return {};
    if (typeof req.body === 'string') return JSON.parse(req.body);
    return req.body;
  } catch { return {}; }
}

// ---- helpers ID équivalents (élève / enfant) ----
async function resolveEquivalentStudentIds(targetId) {
  const out = new Set([String(targetId)]);
  try {
    const st = await adminDb.collection('students').doc(String(targetId)).get();
    if (st.exists) {
      const d = st.data() || {};
      if (d.user_id) out.add(String(d.user_id));
      if (d.uid) out.add(String(d.uid));
    }
  } catch {}
  try {
    const q1 = await adminDb.collection('students').where('user_id', '==', String(targetId)).limit(1).get();
    if (!q1.empty) {
      const d = q1.docs[0].data() || {};
      out.add(String(q1.docs[0].id));
      if (d.uid) out.add(String(d.uid));
      if (d.user_id) out.add(String(d.user_id));
    }
  } catch {}
  try {
    const q2 = await adminDb.collection('students').where('uid', '==', String(targetId)).limit(1).get();
    if (!q2.empty) {
      const d = q2.docs[0].data() || {};
      out.add(String(q2.docs[0].id));
      if (d.uid) out.add(String(d.uid));
      if (d.user_id) out.add(String(d.user_id));
    }
  } catch {}
  return Array.from(out);
}
function anyAliasInArray(aliases, arr = []) {
  const s = new Set((arr || []).map(String));
  return aliases.find((a) => s.has(String(a))) || null;
}
function anyAliasInObjectKeys(aliases, obj = {}) {
  const keys = new Set(Object.keys(obj || {}).map(String));
  return aliases.find((a) => keys.has(String(a))) || null;
}
function resolveParticipantInLesson(lesson, aliases) {
  const pm = lesson?.participantsMap || {};
  const isGroup = Array.isArray(lesson?.participant_ids) && lesson.participant_ids.length > 0;

  if (isGroup) {
    const hitArray = anyAliasInArray(aliases, lesson.participant_ids);
    if (hitArray) return String(hitArray);
    const hitMap = anyAliasInObjectKeys(aliases, pm);
    if (hitMap) return String(hitMap);
    return null;
  }
  if (lesson.student_id && aliases.some((a) => String(a) === String(lesson.student_id))) {
    return String(lesson.student_id);
  }
  const hitMap = anyAliasInObjectKeys(aliases, pm);
  if (hitMap) return String(hitMap);
  return null;
}
function participantStatus(lesson, participantId) {
  return lesson?.participantsMap?.[participantId]?.status || null;
}
function isAlreadyPaid(lesson, participantId) {
  const pm = lesson?.participantsMap || {};
  const isGroup = Array.isArray(lesson?.participant_ids) && lesson.participant_ids.length > 0;
  if (isGroup) return !!pm?.[participantId]?.is_paid;
  if (String(lesson.student_id) === String(participantId)) return !!lesson.is_paid;
  return !!pm?.[participantId]?.is_paid;
}
function participantPackInfo(lesson, participantId) {
  const p = lesson?.participantsMap?.[participantId] || {};
  const packHours =
    Number(p.pack_hours) ||
    (String(p.pack_type || '').toLowerCase() === 'pack5' ? 5 :
     String(p.pack_type || '').toLowerCase() === 'pack10' ? 10 : 0);
  return { packHours };
}
function isPackFor(lesson, participantId) {
  return participantPackInfo(lesson, participantId).packHours > 0;
}
function isEligibleToPay(lesson, participantId) {
  const isGroup = Array.isArray(lesson?.participant_ids) && lesson.participant_ids.length > 0;
  if (isGroup) {
    const st = participantStatus(lesson, participantId);
    return st === 'accepted' || st === 'confirmed';
  }
  return lesson.status === 'confirmed' || lesson.status === 'completed';
}
function detectSourceFor(lesson, participantId) {
  const { packHours } = participantPackInfo(lesson, participantId);
  if (packHours === 5) return 'pack5';
  if (packHours === 10) return 'pack10';
  const isVisio = String(lesson.mode) === 'visio' || lesson.is_visio === true;
  return isVisio ? 'visio' : 'presentiel';
}
// Plafond de sécurité : une leçon individuelle ne peut jamais facturer plus de
// MAX_SINGLE_LESSON_HOURS heures. Empêche qu'un prof modifie `duration_hours`
// dans Firestore pour gonfler le total facturé au client (et sa propre part).
const MAX_SINGLE_LESSON_HOURS = 8;
function getBilledHoursFor(lesson, participantId) {
  const { packHours } = participantPackInfo(lesson, participantId);
  if (packHours) return packHours;
  const h = Number(lesson.duration_hours);
  if (!Number.isFinite(h) || h <= 0) return 1;
  return Math.min(Math.floor(h), MAX_SINGLE_LESSON_HOURS);
}
// 💸 23/10/2026 — Le PRIX vient du profil du prof (users/{teacher_id}), plus
// JAMAIS des champs du cours : c'est la famille qui crée le cours. Avant,
// elle pouvait y mettre price_per_hour = 1 et payer 1 € de l'heure (le prof
// touchait 1 €). Tarifs : api/_tarifs.mjs.

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }

  const auth = await verifyAuth(req, res);
  if (!auth) return;
  const payerUid = auth.uid;

  const body = readBody(req);
  const { lessonId, forStudent, packKey } = body;
  const rawCouponCodes = body.couponCodes || (body.couponCode ? [body.couponCode] : []);
  if (!lessonId) return res.status(400).json({ error: 'MISSING_LESSON_ID' });
  // Borne le nombre de codes pour éviter une avalanche de requêtes Firestore
  if (Array.isArray(rawCouponCodes) && rawCouponCodes.length > 5) {
    return res.status(400).json({ error: 'TOO_MANY_COUPONS' });
  }

  // Leçon pivot
  const snap = await adminDb.collection('lessons').doc(String(lessonId)).get();
  if (!snap.exists) return res.status(404).json({ error: 'LESSON_NOT_FOUND' });
  const lesson = { id: snap.id, ...snap.data() };

  // Participant visé (élève ou enfant)
  const rawTarget = forStudent || lesson.student_id || null;
  if (!rawTarget) return res.status(400).json({ error: 'STUDENT_NOT_RESOLVED' });
  const aliases = await resolveEquivalentStudentIds(String(rawTarget));
  const participantId = resolveParticipantInLesson(lesson, aliases);
  if (!participantId) return res.status(403).json({ error: 'NOT_PARTICIPANT' });

  // Autorisation payeur (élève lui-même ou parent lié)
  const isGroupLesson = Array.isArray(lesson?.participant_ids) && lesson.participant_ids.length > 0;
  const payerIsStudent = aliases.some((a) => String(a) === String(payerUid));
  const payerIsParent =
    (lesson.participantsMap?.[participantId]?.parent_id &&
      String(lesson.participantsMap[participantId].parent_id) === String(payerUid)) ||
    // Le fallback parent au niveau leçon ne vaut QUE pour les cours individuels.
    // Sur une leçon de groupe, l'autorisation doit être liée au participant précis,
    // sinon un parent inscrit pourrait régler pour n'importe quel élève du groupe.
    (!isGroupLesson && lesson.parent_id && String(lesson.parent_id) === String(payerUid));
  if (!payerIsStudent && !payerIsParent) {
    return res.status(403).json({ error: 'NOT_ALLOWED' });
  }

  // Regroupement PACK (si packKey envoyé ou si leçon pack)
  let lessonsToBill = [ lesson ];
  let packMode = false;
  let billedHours = 1;

  if (packKey || isPackFor(lesson, participantId)) {
    packMode = true;

    // Candidats : toutes les leçons du prof où ce participant apparaît
    const q = await adminDb.collection('lessons')
      .where('teacher_id', '==', String(lesson.teacher_id))
      .where('participant_ids', 'array-contains', String(participantId))
      .get();
    const candidates = q.docs.map(d => ({ id: d.id, ...d.data() }));

    // même clé pack (participantsMap[participantId].pack_id en priorité)
    const samePack = candidates.filter(L => {
      const pm = (L.participantsMap || {})[String(participantId)];
      const hours = Number(pm?.pack_hours || L.pack_hours || 1);
      const mode = (String(L.mode) === 'visio' || L.is_visio) ? 'visio' : 'presentiel';
      const candidateKey = String(
        pm?.pack_id || L.pack_id || `AUTO:${L.teacher_id}|${mode}|${hours}|${participantId}`
      );
      return packKey
        ? String(candidateKey) === String(packKey)
        : String(candidateKey) === String(
            pm?.pack_id || L.pack_id || `AUTO:${L.teacher_id}|${mode}|${hours}|${participantId}`
          );
    });

    // éligibles & non payées pour CE participant
    lessonsToBill = (samePack.length ? samePack : lessonsToBill)
      .filter(L => isEligibleToPay(L, participantId) && !isAlreadyPaid(L, participantId));

    // heures facturées = pack_hours du participant si dispo, sinon longueur
    const any = lessonsToBill[0] || lesson;
    const pmAny = (any.participantsMap || {})[String(participantId)] || {};
    const h = Number(pmAny.pack_hours || any.pack_hours || lessonsToBill.length || 1);
    // Plafond pack à 10h : empêche un total facturé incohérent si beaucoup de
    // leçons sont regroupées sous une même clé pack.
    billedHours = (h === 5 || h === 10) ? h : Math.min(lessonsToBill.length || 1, 10);
  } else {
    // 1 leçon
    if (!isEligibleToPay(lesson, participantId)) return res.status(400).json({ error: 'NOT_CONFIRMED' });
    if (isAlreadyPaid(lesson, participantId)) return res.status(400).json({ error: 'ALREADY_PAID' });
    billedHours = getBilledHoursFor(lesson, participantId);
  }

  // Calcul montant total — tarifs du PROFIL du prof, jamais du cours (💸 23/10/2026)
  const profSnap = await adminDb.collection('users').doc(String(lesson.teacher_id)).get();
  if (!profSnap.exists) return res.status(404).json({ error: 'TEACHER_NOT_FOUND' });
  const tarifs = tarifsDuProf(profSnap.data(), String(lesson.mode) === 'visio' || lesson.is_visio === true);

  // Un paiement de pack ne couvre jamais plus de cours que le pack n'en contient
  // (heures payées + heures offertes). Avant, une famille pouvait ranger
  // 20 cours sous la même clé de pack et n'en payer que 5.
  if (packMode && lessonsToBill.length > maxCoursDuPack(billedHours)) {
    return res.status(400).json({ error: 'PACK_TROP_DE_COURS', max: maxCoursDuPack(billedHours), trouves: lessonsToBill.length });
  }
  const teacherAmountCents = montantProfCents(tarifs, { packMode, billedHours });
  if (!(teacherAmountCents > 0)) return res.status(400).json({ error: 'TARIF_PROF_ABSENT' });

  const siteFeeCents = billedHours * 1000; // 10€ / h
  // Le coupon réduit uniquement la commission plateforme, pas le tarif du prof
  let effectiveSiteFeeCents = siteFeeCents;
  let totalCents = teacherAmountCents + siteFeeCents;
  if (!(totalCents > 0)) return res.status(400).json({ error: 'INVALID_AMOUNT' });

  // ── Réductions : partenaire + coupons nominatifs (cumul possible) ──────
  let couponDiscountCents = 0;
  let couponDocIds = [];
  let appliedCouponCodes = [];
  const couponIgnored = []; // codes partenaires refusés mais non bloquants
  let partnerUid = null;
  let partnerCommissionCents = 0;
  let partnerCreateur = false;
  let partnerLink = false; // rattacher la famille au partenaire après paiement
  let noelDemande = false;  // NOEL26 tapé (30/11/2026)
  let promoCode = '';
  const bienvenue = [];     // bons de bienvenue appliqués : NOEL26 les remplace
  let clientIp =
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    '';

  // Applique un partenaire si son code est valable. Un code refusé est IGNORÉ :
  // on encaisse sans remise ni reversement. Jamais de 400 ici — le code de
  // campagne est pré-rempli et la famille ne pourrait plus payer.
  const applyPartner = async (partnerId, partner, code) => {
    let usageSelfCount = 0;
    let ipAlreadyUsed = false;
    if (needsUsageChecks(partner)) {
      const usageSelf = await adminDb
        .collection(PARTNER_USAGES_COLLECTION)
        .where('influencer_uid', '==', partnerId)
        .where('payer_uid', '==', payerUid)
        .get();
      usageSelfCount = usageSelf.size;
      if (clientIp) {
        const usageIp = await adminDb
          .collection(PARTNER_USAGES_COLLECTION)
          .where('influencer_uid', '==', partnerId)
          .where('client_ip', '==', clientIp)
          .limit(1)
          .get();
        ipAlreadyUsed = !usageIp.empty;
      }
    }

    const refusal = partnerRefusalReason({ partner, partnerId, payerUid, usageSelfCount, ipAlreadyUsed });
    if (refusal) {
      couponIgnored.push({ code, reason: refusal });
      console.warn('partner code ignored:', code, refusal, payerUid);
      return false;
    }

    const { discountCents, commissionCents } = partnerAmounts({ partner, packMode, billedHours });
    partnerUid = partnerId;
    partnerCreateur = isCreateur(partner);
    partnerCommissionCents = commissionCents;
    couponDiscountCents += discountCents;
    couponDocIds.push(partnerId);
    appliedCouponCodes.push(code);
    return true;
  };

  // 1) Famille déjà rattachée à un partenaire : la remise s'applique toute
  //    seule, sur tous ses achats et pour tous ses enfants.
  const payerSnap = await adminDb.collection('users').doc(String(payerUid)).get();
  const linkedPartnerId = payerSnap.exists ? (payerSnap.data()?.partner_uid || null) : null;
  if (linkedPartnerId) {
    const linkedSnap = await adminDb.collection(PARTNERS_COLLECTION).doc(String(linkedPartnerId)).get();
    const linked = linkedSnap.exists ? linkedSnap.data() : null;
    if (linked?.active === true) await applyPartner(linkedSnap.id, linked, linked.code || '');
  }

  // 2) Codes saisis au paiement (ou pré-remplis par la landing)
  {
    for (const rawCode of rawCouponCodes) {
      if (!rawCode || typeof rawCode !== 'string') continue;
      const code = normalizePartnerCode(rawCode);
      if (appliedCouponCodes.includes(code)) continue;
      // Code public de Noël : jugé après les partenaires (non cumulable avec eux)
      if (estCodeNoel(code)) { noelDemande = true; continue; }

      const partnerSnap = await adminDb
        .collection(PARTNERS_COLLECTION)
        .where('code', '==', code)
        .where('active', '==', true)
        .limit(1)
        .get();

      if (!partnerSnap.empty) {
        const pDoc = partnerSnap.docs[0];
        if (pDoc.id === partnerUid) continue; // déjà appliqué (famille rattachée)
        if (partnerUid) {
          // Un seul partenaire par achat : celui de la famille garde la main.
          couponIgnored.push({ code, reason: 'ONE_PARTNER_PER_FAMILY' });
          continue;
        }
        const applied = await applyPartner(pDoc.id, pDoc.data(), code);
        if (applied && isPartnerModel(pDoc.data()) && !linkedPartnerId) partnerLink = true;
        continue;
      }

      // Coupons nominatifs (BIENVENUE-, AVIS-…) : tapés par l'utilisateur, erreur visible
      const couponSnap = await adminDb
        .collection('coupons')
        .where('code', '==', code)
        .where('user_uid', '==', payerUid)
        .where('used', '==', false)
        .limit(1)
        .get();

      if (couponSnap.empty) {
        return res.status(400).json({ error: 'COUPON_INVALID_OR_USED', code });
      }

      const couponDoc = couponSnap.docs[0];
      const coupon = couponDoc.data();
      const expiresAt = coupon.expires_at?.toDate?.() || new Date(coupon.expires_at);
      if (expiresAt && expiresAt < new Date()) {
        return res.status(400).json({ error: 'COUPON_EXPIRED', code });
      }

      const cents = Math.round((coupon.discount_eur || 0) * 100);
      couponDiscountCents += cents;
      couponDocIds.push(couponDoc.id);
      appliedCouponCodes.push(code);
      if (coupon.type === 'welcome' || /^BIENVENUE-/.test(code)) bienvenue.push({ id: couponDoc.id, code, cents });
    }

  }

  // 3) 02/11/2026 — Code gardé sur le compte. Le navigateur peut l'avoir perdu :
  //    inscription dans TikTok, paiement plus tard dans Safari. Sans ce repli, la
  //    famille payait plein tarif et le créateur n'était jamais payé. Seulement
  //    le modèle partenaire : les anciens codes gardent leurs limites d'usage.
  if (!partnerUid && payerSnap.exists) {
    const fiche = payerSnap.data() || {};
    for (const brut of [fiche.code_campagne, fiche.acquisition?.code]) {
      const code = normalizePartnerCode(brut);
      if (!PARTNER_CODE_REGEX.test(code)) continue;
      const trouve = await adminDb.collection(PARTNERS_COLLECTION)
        .where('code', '==', code).where('active', '==', true).limit(1).get();
      if (trouve.empty || !isPartnerModel(trouve.docs[0].data())) continue;
      if (await applyPartner(trouve.docs[0].id, trouve.docs[0].data(), code)) {
        partnerLink = true;
        break;
      }
    }
  }

  // 4) NOEL26 (30/11/2026) : une fois par famille, 1er cours ou pack, jusqu'au 03/01/2027.
  //    Il REMPLACE le bon de bienvenue de ce paiement (le bon reste utilisable plus tard).
  if (noelDemande) {
    const [usage, payes] = await Promise.all([
      adminDb.collection('promo_usages').doc(idUsageNoel(payerUid)).get(),
      packMode ? null : adminDb.collection('payments')
        .where('payer_uid', '==', payerUid).where('status', 'in', ['held', 'released']).limit(1).get(),
    ]);
    const r = remiseNoel({ packMode, dejaPaye: !!payes && !payes.empty, dejaUtilise: usage.exists, avecPartenaire: !!partnerUid });
    if (!r.ok) return res.status(400).json({ error: r.raison, code: PROMO_NOEL.code });
    for (const b of bienvenue) {
      couponDiscountCents -= b.cents;
      couponDocIds = couponDocIds.filter((id) => id !== b.id);
      appliedCouponCodes = appliedCouponCodes.filter((c) => c !== b.code);
    }
    couponDiscountCents += r.cents;
    appliedCouponCodes.push(PROMO_NOEL.code);
    promoCode = PROMO_NOEL.code;
  }

  if (couponDiscountCents > 0) {
    // Plafond : la remise totale ne peut JAMAIS dépasser la commission plateforme
    // (cours = 10 €, pack 5 h = 50 €, pack 10 h = 100 €) : le prof n'est jamais touché.
    // 02/11/2026 — Créateur : son barème est une promesse. S'il y a cumul avec un
    // coupon (bienvenue −5 €…), c'est la remise qui s'arrête, jamais sa part, et il
    // reste de quoi couvrir les frais Stripe : on ne paie jamais pour vendre.
    if (partnerCreateur) {
      const reserve = fraisStripeEstimes(teacherAmountCents + siteFeeCents);
      couponDiscountCents = Math.max(0, Math.min(couponDiscountCents, siteFeeCents - partnerCommissionCents - reserve));
    }
    couponDiscountCents = Math.min(couponDiscountCents, siteFeeCents);
    // …et remise + reversement partenaire non plus : EduKaraib ne paie jamais pour vendre.
    partnerCommissionCents = Math.min(partnerCommissionCents, siteFeeCents - couponDiscountCents);

    effectiveSiteFeeCents = siteFeeCents - couponDiscountCents;
    totalCents = teacherAmountCents + effectiveSiteFeeCents;
    if (totalCents < 50) totalCents = 50;
  }
  // ────────────────────────────────────────────────────────────────────

  const source = packMode ? (billedHours === 10 ? 'pack10' : 'pack5') : detectSourceFor(lesson, participantId);
  const lessonIds = lessonsToBill.map(L => String(L.id));

  const origin =
    req.headers?.origin ||
    `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}`;

  const productName = lesson.subject_id ? `Cours de ${lesson.subject_id}` : 'Cours particulier';
  const couponSuffix = couponDiscountCents > 0 ? ` · Code(s) promo -${couponDiscountCents / 100}€` : '';
  const productDesc =
    (source === 'pack5' ? 'Pack 5h · (prof 90% du total horaire) + 10€ / h site'
    : source === 'pack10' ? 'Pack 10h · (prof 90% du total horaire) + 10€ / h site'
    : source === 'visio' ? 'Visio · (prof 100% horaire) + 10€ site'
    : 'Présentiel · (prof 100% horaire) + 10€ site') + couponSuffix;

  const metadata = {
    lesson_id: String(lesson.id),
    lesson_ids: lessonIds.join(','),
    for_student: String(participantId),
    teacher_uid: String(lesson.teacher_id || ''),
    teacher_amount_cents: String(teacherAmountCents),
    site_fee_cents: String(effectiveSiteFeeCents),
    is_group: String(!!(Array.isArray(lesson?.participant_ids) && lesson.participant_ids.length > 0)),
    payer_uid: String(payerUid || ''),
    lesson_source: source,
    billed_hours: String(billedHours),
    per_hour_site_fee_cents: '1000',
    is_pack: String(packMode ? 1 : 0),
    pack_hours: String(packMode ? billedHours : ''),
    coupon_code: appliedCouponCodes.join(','),
    coupon_doc_id: couponDocIds.join(','),
    coupon_discount_cents: String(couponDiscountCents),
    partner_uid: partnerUid || '',
    partner_commission_cents: String(partnerCommissionCents),
    partner_link: partnerLink ? '1' : '', // le webhook rattache la famille au partenaire
    client_ip: clientIp,
    // Accord « publicité » du bandeau cookies : sans lui, l'achat n'est PAS signalé à Meta (26/11/2026)
    consent_pub: body.consentPub === true ? '1' : '0',
    promo_code: promoCode, // le webhook note l'usage : une fois par famille
  };

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card', 'klarna'],
      locale: 'fr',
      billing_address_collection: 'required',
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: packMode ? `${productName} — ${billedHours}h` : productName,
              description: productDesc
            },
            unit_amount: totalCents,
          },
          quantity: 1,
        },
      ],
      // ⬇️ pas de `currency` ici
      metadata,
      payment_intent_data: { metadata },
      success_url: `${origin}/pay/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/pay/cancel`,
    });
  } catch (e) {
    console.error('stripe.sessions.create error:', e?.message || e);
    captureError(e, { lesson_id: lessonId, payer_uid: payerUid });
    return res.status(400).json({ error: 'STRIPE_CREATE_SESSION_FAILED', detail: String(e?.message || e) });
  }

  // trace “pending”
  await adminDb.collection('payments').doc(session.id).set({
    session_id: session.id,
    lesson_id: String(lesson.id),
    lesson_ids: lessonIds,
    for_student: String(participantId),
    payer_uid: String(payerUid),
    teacher_uid: String(lesson.teacher_id || ''),
    lesson_source: source,
    gross_eur: totalCents / 100,
    fee_eur: effectiveSiteFeeCents / 100,
    net_to_teacher_eur: teacherAmountCents / 100,
    status: 'pending',
    created_at: new Date(),
    billed_hours: String(billedHours),
    is_pack: !!packMode,
    // Partenaire crédité sur ce paiement : un remboursement lui retire sa part
    partner_uid: partnerUid || null,
    partner_commission_eur: partnerUid ? partnerCommissionCents / 100 : 0,
    // NOEL26 : un remboursement total le rend à la famille (refund.mjs)
    promo_code: promoCode || null,
  }, { merge: true });

  return res.json(couponIgnored.length ? { url: session.url, couponIgnored } : { url: session.url });
}