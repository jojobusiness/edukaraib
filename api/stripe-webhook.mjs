import { stripe } from './_stripe.mjs';
import { adminDb, rawBody } from './_firebaseAdmin.mjs';
import { Resend } from 'resend';
import { captureError } from './_sentry.mjs';
import { sendCapiEvent, capiAutorise } from './_metaCapi.mjs';
import { estCodeNoel, idUsageNoel } from './_promoNoel.mjs';
import { PARTNERS_COLLECTION, PARTNER_USAGES_COLLECTION, linkFamilyToPartner } from './_partners.mjs';
import { tagType } from './_suiviEmails.mjs';
import { dateHeureLongue } from './_fuseaux.mjs';
import { debutDuCours } from './_coursHoraire.mjs';

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    const buf = await rawBody(req);
    event = stripe.webhooks.constructEvent(
      buf,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        if (session.mode === 'subscription') {
          await handleSubscriptionCreated(session);
        } else {
          await markPaymentHeldAndUpdateLesson({ sessionId: session.id, paymentIntentId: session.payment_intent }, session.metadata);
          // await OBLIGATOIRE : Vercel gele la fonction des que la reponse part,
          // un envoi fire-and-forget n'est jamais execute
          await sendPaymentConfirmationEmail(session.metadata, session.amount_total || 0, session.id).catch(e =>
            console.warn('[webhook] confirmation email error:', e?.message)
          );
          // Meta CAPI — Achat côté serveur, SEULEMENT si le payeur a accepté la publicité
          // dans le bandeau cookies (26/11/2026 ; avant, il partait sans accord).
          // eventId identique au pixel navigateur (Success.jsx) → déduplication automatique.
          if (capiAutorise(session.metadata)) await sendCapiEvent({
            eventName: 'Purchase',
            eventId: 'purchase_' + session.id,
            value: (session.amount_total || 0) / 100,
            currency: (session.currency || 'eur').toUpperCase(),
            email: session.customer_details?.email || session.metadata?.payer_email,
            eventSourceUrl: 'https://www.edukaraib.com/pay/success',
          }).catch(e => console.warn('[webhook] Meta CAPI error:', e?.message));
        }
        break;
      }
      case 'payment_intent.succeeded': {
        const pi = event.data.object;
        // Skip si le PI vient d'un Checkout : déjà traité par checkout.session.completed
        if (pi.metadata?.lesson_id || pi.metadata?.lessonId) break;
        await markPaymentHeldAndUpdateLesson({ sessionId: null, paymentIntentId: pi.id }, pi.metadata);
        break;
      }
      case 'invoice.payment_succeeded': {
        const invoice = event.data.object;
        if (invoice.subscription && invoice.billing_reason === 'subscription_cycle') {
          await handleSubscriptionRenewal(invoice);
        }
        break;
      }
      case 'customer.subscription.deleted': {
        const stripeSub = event.data.object;
        await adminDb.collection('subscriptions').doc(stripeSub.id).set(
          { status: 'cancelled', cancelled_at: new Date() },
          { merge: true }
        );
        break;
      }
      default:
        break;
    }
    res.json({ received: true });
  } catch (e) {
    console.error('webhook handler error:', e);
    captureError(e, { event_type: event?.type });
    res.status(500).json({ error: 'webhook_error' });
  }
}

async function markPaymentHeldAndUpdateLesson(refs, metadata) {
  // Idempotence : si le paiement est déjà traité, on sort immédiatement
  const paymentDocId = refs.sessionId || refs.paymentIntentId;
  if (paymentDocId) {
    const existingSnap = await adminDb.collection('payments').doc(paymentDocId).get();
    if (existingSnap.exists) {
      const st = existingSnap.data()?.status;
      if (st === 'held' || st === 'released') {
        console.log(`[webhook] payment ${paymentDocId} already ${st}, skipping`);
        return;
      }
    }
  }

  // Récup métadonnées robustes
  const md = metadata || {};
  const lessonId  = md.lesson_id || md.lessonId;

  // ⚠️ DÉFINIR AVANT TOUT USAGE
  const forStudent = md.for_student || md.student_id || md.studentId || null;
  const payerUid   = md.payer_uid || md.payerUid || null;
  const teacherUid = md.teacher_uid || md.teacher_id || null;

  // ✅ Support des packs : plusieurs leçons dans metadata.lesson_ids
  const lessonIds = (md.lesson_ids || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

  if (lessonIds.length > 1) {
    console.log(`Webhook: paiement pack détecté (${lessonIds.length} leçons)`);

    for (const id of lessonIds) {
      const ref  = adminDb.collection('lessons').doc(String(id));
      const snap = await ref.get();
      if (!snap.exists) continue;

      if (forStudent) {
        await ref.set({
          participantsMap: {
            [String(forStudent)]: {
              ...(snap.data()?.participantsMap?.[String(forStudent)] || {}),
              is_paid: true,
              paid_at: new Date(),
              paid_by: payerUid || null,
            },
          },
        }, { merge: true });
      } else {
        await ref.set({
          is_paid: true,
          paid_at: new Date(),
          paid_by: payerUid || null,
        }, { merge: true });
      }
    }
  }

  const teacherAmountCents = Number(md.teacher_amount_cents || 0);
  const siteFeeCents = Number(md.site_fee_cents || 0);
  const isGroup = String(md.is_group || '') === 'true';

  if (!lessonId) return; // rien à faire sans leçon

  // Récupérer le PaymentIntent complet (pour charge / montants exacts)
  let pi = null;
  if (refs.paymentIntentId) {
    pi = await stripe.paymentIntents.retrieve(refs.paymentIntentId, { expand: ['latest_charge.balance_transaction'] });
  }
  // ⚠️ `pi.charges` n'existe plus depuis l'API 2022-11-15 (« Removes the charges
  // attribute from the PaymentIntent object ») et on tourne en 2024-06-20 :
  // on lisait donc toujours `null`, et `stripe_charge_id` n'était jamais posé.
  // Le remplaçant est `latest_charge`, déjà développé par le `expand` ci-dessus.
  const charge = typeof pi?.latest_charge === 'object' ? pi.latest_charge : null;
  const grossCents = pi?.amount_received ?? pi?.amount ?? 0;

  // Frais Stripe RÉELS de cette transaction, pour savoir ce que le paiement
  // nous laisse une fois le prof payé à 100 % (relevé « 💶 Marge » de l'admin).
  // balance_transaction.fee : « Fees (in the smallest currency unit) paid for
  // this transaction ». Absent sur un moyen de paiement encore en cours de
  // règlement — dans ce cas l'admin estime et l'affiche comme estimé.
  const bt = typeof charge?.balance_transaction === 'object' ? charge.balance_transaction : null;
  const stripeFeeCents = typeof bt?.fee === 'number' ? bt.fee : null;
  const paymentMethodType = charge?.payment_method_details?.type || null;

  // 1) Mettre à jour la leçon pivot — skip si pack (déjà traité dans la boucle ci-dessus)
  const lessonRef = adminDb.collection('lessons').doc(String(lessonId));
  const lessonSnap = lessonIds.length <= 1 ? await lessonRef.get() : null;
  if (lessonSnap?.exists) {
    if (isGroup && forStudent) {
      await lessonRef.set({
        participantsMap: {
          [String(forStudent)]: {
            // Données existantes d'abord, puis on force is_paid: true par-dessus —
            // sinon un participantsMap pré-existant écrasait le paiement.
            ...(lessonSnap.data()?.participantsMap?.[String(forStudent)] || {}),
            is_paid: true,
            paid_at: new Date(),
            paid_by: payerUid || null,
          }
        }
      }, { merge: true });
    } else {
      await lessonRef.set({
        is_paid: true,
        paid_at: new Date(),
        paid_by: payerUid || null,
        total_amount: (grossCents || 0) / 100,
        payment_intent_id: pi?.id || null,
        stripe_charge_id: charge?.id || null,
      }, { merge: true });
    }
  }

  // 2) Marquer le paiement "held" côté payments (en attente de versement prof)
  // (paymentDocId déjà calculé en début de fonction pour le check d'idempotence)
  if (paymentDocId) {
    await adminDb.collection('payments').doc(paymentDocId).set({
      status: 'held',                  // ✅ argent encaissé par la plateforme, pas encore versé au prof
      updated_at: new Date(),
      lesson_id: String(lessonId),
      for_student: forStudent ? String(forStudent) : null,
      teacher_uid: teacherUid || null,
      gross_eur: (grossCents || 0) / 100,
      fee_eur: (siteFeeCents || 0) / 100,
      net_to_teacher_eur: Math.max(0, teacherAmountCents) / 100,
      payment_intent_id: pi?.id || refs.paymentIntentId || null,
      stripe_charge_id: charge?.id || null,
      // Coût réel de l'encaissement : il sort de notre commission, jamais de
      // la part du prof. Null = pas encore connu, l'admin estimera.
      stripe_fee_cents: stripeFeeCents,
      payment_method_type: paymentMethodType,
      // Tu pourras plus tard compléter lors du "release" avec transfer_id, released_at, etc.
    }, { merge: true });
  }

  // 3) Marquer les coupons comme utilises (supporte le cumul)
  // `influencer_*` : métadonnées des sessions créées avant la refonte partenaires (15/09/2026)
  const partnerUid = md.partner_uid || md.influencer_uid;
  const couponDocIdStr = md.coupon_doc_id || '';
  const couponDocIds = couponDocIdStr.split(',').map(s => s.trim()).filter(Boolean);
  for (const docId of couponDocIds) {
    if (docId === partnerUid) continue;
    try {
      await adminDb.collection('coupons').doc(docId).update({
        used: true,
        used_at: new Date(),
        used_for_lesson: String(lessonId),
        used_by: payerUid || null,
      });
    } catch (e) {
      console.warn('[webhook] coupon update failed:', docId, e?.message);
    }
  }

  // 3 bis) NOEL26 (30/11/2026) : une fois par famille, noté au paiement (pas au clic)
  if (estCodeNoel(md.promo_code) && payerUid) {
    try {
      await adminDb.collection('promo_usages').doc(idUsageNoel(payerUid)).set({
        code: String(md.promo_code).toUpperCase(), payer_uid: String(payerUid),
        lesson_id: String(lessonId), payment_id: paymentDocId || null, used_at: new Date(),
      }, { merge: true });
    } catch (e) {
      console.warn('[webhook] promo usage failed:', e?.message);
    }
  }

  // 4) Créditer le reversement du partenaire si un code partenaire était appliqué
  const partnerCommissionCents = Number(md.partner_commission_cents || md.influencer_commission_cents || 0);
  const isPack = String(md.is_pack) === '1';
  const billedHoursWh = Number(md.billed_hours || 1);

  if (partnerUid && partnerCommissionCents > 0) {
    const partnerRef = adminDb.collection(PARTNERS_COLLECTION).doc(partnerUid);
    try {
      await adminDb.runTransaction(async (tx) => {
        const partnerSnap = await tx.get(partnerRef);
        if (!partnerSnap.exists) return;
        const data = partnerSnap.data() || {};
        const newPending = (data.pendingPayout || 0) + partnerCommissionCents / 100;
        const newTotal   = (data.totalEarned  || 0) + partnerCommissionCents / 100;
        const newCount   = (data.usageCount   || 0) + 1;

        const conversionEntry = {
          lesson_id:    lessonId || null,
          payer_uid:    payerUid || null,
          amount_eur:   partnerCommissionCents / 100,
          type:         !isPack ? 'unitaire' : billedHoursWh === 10 ? 'pack10' : 'pack5',
          paid_at:      new Date(),
          session_id:   refs.sessionId || null,
        };

        tx.update(partnerRef, {
          pendingPayout: newPending,
          totalEarned:   newTotal,
          usageCount:    newCount,
          conversions:   [...(data.conversions || []), conversionEntry],
        });
      });

      // Historique des usages (sert aussi aux limites des anciens codes)
      const clientIp = md.client_ip || '';
      await adminDb.collection(PARTNER_USAGES_COLLECTION).add({
        influencer_uid:  partnerUid,
        payer_uid:       payerUid || null,
        client_ip:       clientIp,
        is_pack:         isPack,
        lesson_id:       lessonId || null,
        commission_eur:  partnerCommissionCents / 100,
        created_at:      new Date(),
      });

      // Rattache la famille au partenaire : ses prochains achats auront la
      // remise automatiquement, pour tous ses enfants.
      if (md.partner_link === '1' && payerUid) {
        await linkFamilyToPartner(adminDb, String(payerUid), partnerUid);
      }

      // Mail au partenaire — await obligatoire : Vercel gèle la fonction après
      // la réponse, un envoi non attendu ne part jamais.
      await sendPartnerConversionEmail(partnerUid, {
        commissionEur: partnerCommissionCents / 100,
        totalCents: grossCents || Number(md.teacher_amount_cents || 0) + Number(md.site_fee_cents || 0),
        type: !isPack ? 'cours' : billedHoursWh === 10 ? 'pack de 10 h' : 'pack de 5 h',
      }).catch(e => console.warn('[webhook] partner email failed:', e?.message));

    } catch (e) {
      console.warn('[webhook] partner commission credit failed:', e?.message);
    }
  }

  // 4) Déclencher les primes de parrainage si le prof est un filleul
  if (teacherUid) {
    try {
      const source = md.lesson_source || '';
      const paymentType =
        source === 'pack5'  ? 'pack5'  :
        source === 'pack10' ? 'pack10' :
        'course';

      const BASE_URL = process.env.APP_BASE_URL || 'https://www.edukaraib.com';
      await fetch(`${BASE_URL}/api/trigger-referral-bonus`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-key': process.env.INTERNAL_API_SECRET || '',
        },
        body: JSON.stringify({
          teacherUid,
          paymentType,
          lessonId: lessonId || null,
          amount: (Number(md.teacher_amount_cents || 0) / 100),
        }),
      }).catch(e => console.warn('[webhook] trigger-referral-bonus failed:', e?.message));
    } catch (e) {
      console.warn('[webhook] referral bonus error:', e?.message);
    }
  }

  // 5) Parrainage étudiant — coupon -10€ pour les deux au premier paiement
  // await OBLIGATOIRE : fire-and-forget jamais execute sur Vercel (fonction gelee apres la reponse)
  if (payerUid) {
    await triggerStudentReferralReward(payerUid).catch(e =>
      console.warn('[webhook] student referral reward error:', e?.message)
    );
  }
}

async function triggerStudentReferralReward(payerUid) {
  const userRef = adminDb.collection('users').doc(payerUid);

  // Lecture initiale rapide pour éviter une transaction inutile
  const userSnap = await userRef.get();
  if (!userSnap.exists) return;
  const user = userSnap.data();
  if (user.studentReferralRewardSent || !user.studentReferredBy) return;

  // Vérifie que c'est bien le premier paiement de cet utilisateur
  const prevPayments = await adminDb.collection('payments')
    .where('payer_uid', '==', payerUid)
    .where('status', 'in', ['held', 'released'])
    .limit(2)
    .get();
  if (prevPayments.size > 1) return;

  // Transaction atomique pour éviter le double-reward sur retry Stripe
  let alreadySent = false;
  await adminDb.runTransaction(async (tx) => {
    const freshSnap = await tx.get(userRef);
    if (freshSnap.data()?.studentReferralRewardSent) {
      alreadySent = true;
      return;
    }
    tx.set(userRef, { studentReferralRewardSent: true }, { merge: true });
  });
  if (alreadySent) return;

  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const genCode = (prefix) => {
    let s = prefix;
    for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  };

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 90);

  // Coupon pour le filleul (payeur actuel) — préfixe FILLEUL- distinct
  const filleulCode = genCode('FILLEUL-');
  await adminDb.collection('coupons').add({
    code: filleulCode,
    type: 'student_referral_filleul',
    discount_eur: 10,
    used: false,
    used_at: null,
    user_uid: payerUid,
    created_at: new Date(),
    expires_at: expiresAt,
  });

  // Coupon pour le parrain
  const parrainUid = user.studentReferredBy;
  const parrainCode = genCode('FILLEUL-');
  await adminDb.collection('coupons').add({
    code: parrainCode,
    type: 'student_referral_parrain',
    discount_eur: 10,
    used: false,
    used_at: null,
    user_uid: parrainUid,
    created_at: new Date(),
    expires_at: expiresAt,
  });

  // Notifier le parrain par email
  const parrainSnap = await adminDb.collection('users').doc(parrainUid).get();
  if (parrainSnap.exists && parrainSnap.data()?.email && process.env.RESEND_API_KEY) {
    const p = parrainSnap.data();
    const resend = new Resend(process.env.RESEND_API_KEY);
    const prenom = p.firstName || p.displayName?.split(' ')[0] || 'là';
    const filleulName = user.firstName || user.displayName?.split(' ')[0] || 'Votre filleul';
    const APP_BASE_URL = process.env.APP_BASE_URL || 'https://edukaraib.com';
    await resend.emails.send({ tags: tagType('paiement'),
      from: 'EduKaraib <notifications@edukaraib.com>',
      to: [p.email],
      subject: '🎉 Votre filleul a effectué son premier paiement — voici votre bon de -10 €',
      html: `<div style="font-family:Inter,system-ui,sans-serif;background:#f5f7fb;padding:24px;">
<table width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:auto;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;">
<tr><td style="background:#00804B;padding:18px 24px;"><span style="color:#fff;font-weight:700;font-size:17px;">EduKaraib</span></td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 12px;font-size:22px;color:#0f172a;">Bonne nouvelle, ${prenom} ! 🎉</h1>
<p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 20px;">
<strong>${filleulName}</strong> a effectué son premier paiement sur EduKaraib grâce à votre code de parrainage.<br><br>
En récompense, vous recevez <strong>-10 € de réduction</strong> sur votre prochain cours !
</p>
<div style="background:#f0fdf4;border:2px dashed #22c55e;border-radius:12px;padding:18px;text-align:center;margin-bottom:24px;">
<div style="font-size:13px;color:#166534;font-weight:600;margin-bottom:6px;">Votre code de réduction</div>
<div style="font-size:28px;font-weight:900;letter-spacing:4px;color:#15803d;">${parrainCode}</div>
<div style="font-size:13px;color:#166534;margin-top:6px;">-10 € · Valable 90 jours</div>
</div>
<p style="color:#64748b;font-size:13px;text-align:center;">Saisissez ce code au moment du paiement de votre prochain cours.</p>
<div style="text-align:center;margin-top:20px;">
<a href="${APP_BASE_URL}/search" style="background:#facc15;color:#111827;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:12px;display:inline-block;">Trouver un cours →</a>
</div>
</td></tr>
<tr><td style="padding:12px 28px 20px;color:#94a3b8;font-size:12px;border-top:1px solid #f1f5f9;">
EduKaraib · <a href="mailto:contact@edukaraib.com" style="color:#00804B;">contact@edukaraib.com</a>
</td></tr>
</table>
</div>`,
    }).catch(e => console.warn('[webhook] referral reward email failed:', e?.message));
  }
}

// ── Email de confirmation de paiement ────────────────────────────────────────
async function sendPaymentConfirmationEmail(md, amountTotalCents, sessionId = null) {
  if (!process.env.RESEND_API_KEY) return;

  const payerUid   = md.payer_uid  || md.payerUid  || null;
  const teacherUid = md.teacher_uid || md.teacher_id || null;
  const lessonId   = md.lesson_id  || md.lessonId  || null;
  if (!payerUid) return;

  // Lookup en parallèle : payeur, prof, leçon
  const [payerSnap, teacherSnap, lessonSnap] = await Promise.all([
    adminDb.collection('users').doc(payerUid).get(),
    teacherUid ? adminDb.collection('users').doc(teacherUid).get() : Promise.resolve(null),
    lessonId   ? adminDb.collection('lessons').doc(lessonId).get() : Promise.resolve(null),
  ]);

  if (!payerSnap.exists) return;
  const payer = payerSnap.data();
  const email = payer.email;
  if (!email) return;

  const payerFirstName = payer.firstName || payer.displayName?.split(' ')[0] || 'là';

  let teacherName = 'votre professeur';
  if (teacherSnap?.exists) {
    const t = teacherSnap.data();
    teacherName = [t.firstName, t.lastName].filter(Boolean).join(' ') || t.displayName || teacherName;
  }

  let subjectLabel = 'Cours particulier';
  let lessonDateStr = '';
  if (lessonSnap?.exists) {
    const l = lessonSnap.data();
    if (l.subject_id) subjectLabel = `Cours de ${l.subject_id}`;
    const raw = l.scheduled_at || l.date || l.start_time || null;
    const debut = debutDuCours(l);
    if (debut) {
      // 16/11/2026 : jour ET heure, dans le fuseau du payeur
      lessonDateStr = dateHeureLongue(debut, payer.timezone);
    } else if (raw) {
      const d = raw?.toDate ? raw.toDate() : new Date(raw);
      lessonDateStr = d.toLocaleDateString('fr-FR', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      });
    }
  }

  const isPack        = String(md.is_pack) === '1';
  const packHours     = Number(md.pack_hours || 0);
  const totalEur      = (amountTotalCents || 0) / 100;
  const discountEur   = Number(md.coupon_discount_cents || 0) / 100;
  const typeLabel     = isPack ? `Pack ${packHours}h` : subjectLabel;
  const modeLabel     = String(md.lesson_source || '').includes('visio') ? 'Visio' : 'Présentiel';

  const APP_BASE_URL = process.env.APP_BASE_URL || 'https://edukaraib.com';

  const html = `
<div style="font-family:Inter,system-ui,Arial,sans-serif;background:#f5f7fb;padding:24px;">
<table width="100%" cellspacing="0" cellpadding="0" style="max-width:660px;margin:auto;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;">
  <!-- Header -->
  <tr>
    <td style="background:#00804B;padding:20px 24px;">
      <table width="100%" cellspacing="0" cellpadding="0"><tr>
        <td style="vertical-align:middle;width:40px;">
          <img src="https://edukaraib.com/edukaraib_logo.png" alt="EduKaraib" style="width:40px;height:40px;border-radius:8px;background:#fff;display:block;" />
        </td>
        <td style="vertical-align:middle;padding-left:12px;color:#fff;font-weight:700;font-size:17px;">EduKaraib</td>
        <td align="right" style="color:#bbf7d0;font-size:13px;font-weight:600;">Confirmation de paiement</td>
      </tr></table>
    </td>
  </tr>

  <!-- Body -->
  <tr><td style="padding:28px 28px 0;">
    <p style="margin:0 0 6px;font-size:22px;font-weight:700;color:#0f172a;">✅ Paiement confirmé !</p>
    <p style="margin:0 0 20px;color:#475569;font-size:15px;">Bonjour ${esc(payerFirstName)}, votre réservation est enregistrée.</p>

    <!-- Récapitulatif -->
    <table width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0;margin-bottom:20px;">
      <tr><td style="padding:16px 18px;">
        <p style="margin:0 0 12px;font-weight:700;color:#0f172a;font-size:14px;">Récapitulatif de votre commande</p>
        ${row('Type',        typeLabel)}
        ${row('Matière',     subjectLabel)}
        ${row('Professeur',  teacherName)}
        ${lessonDateStr ? row('Date',  lessonDateStr) : ''}
        ${!isPack && modeLabel ? row('Mode', modeLabel) : ''}
        ${discountEur > 0 ? row('Remise appliquée', `<span style="color:#16a34a;font-weight:600;">-${fmt(discountEur)} €</span>`) : ''}
        <tr><td colspan="2" style="padding:8px 0 0;border-top:1px solid #e2e8f0;"></td></tr>
        ${row('Total payé', `<span style="font-weight:700;font-size:16px;color:#0f172a;">${fmt(totalEur)} €</span>`)}
      </td></tr>
    </table>

    <!-- CTA -->
    <div style="text-align:center;margin-bottom:28px;">
      ${sessionId ? `<a href="${APP_BASE_URL}/facture/${sessionId}" style="display:inline-block;background:#00804B;color:#ffffff;text-decoration:none;font-weight:700;padding:13px 28px;border-radius:12px;font-size:15px;margin:0 6px 10px;">📄 Télécharger ma facture</a>` : ''}
      <a href="${APP_BASE_URL}/smart-dashboard" style="display:inline-block;background:#facc15;color:#111827;text-decoration:none;font-weight:700;padding:13px 28px;border-radius:12px;font-size:15px;margin:0 6px 10px;">Voir mes cours →</a>
    </div>
  </td></tr>

  <!-- Footer -->
  <tr><td style="padding:0 28px 24px;color:#94a3b8;font-size:12px;border-top:1px solid #f1f5f9;">
    <p style="margin:12px 0 4px;font-weight:600;color:#64748b;">L'équipe EduKaraib</p>
    <p style="margin:0;"><a href="mailto:contact@edukaraib.com" style="color:#00804B;text-decoration:none;">contact@edukaraib.com</a> · <a href="${APP_BASE_URL}" style="color:#00804B;text-decoration:none;">edukaraib.com</a></p>
  </td></tr>
</table>
</div>`;

  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({ tags: tagType('paiement'),
    from: 'EduKaraib <notifications@edukaraib.com>',
    to: [email],
    subject: `✅ Paiement confirmé — ${typeLabel} avec ${teacherName}`,
    html,
  });
}

// ── Abonnement : creation ────────────────────────────────────────────────────
async function handleSubscriptionCreated(session) {
  const md = session.metadata || {};
  const stripeSubId = session.subscription;
  if (!stripeSubId) return;

  await adminDb.collection('subscriptions').doc(stripeSubId).set({
    stripe_subscription_id: stripeSubId,
    stripe_customer_id: session.customer || null,
    teacher_id: md.teacher_id || null,
    student_id: md.student_id || null,
    payer_uid: md.payer_uid || null,
    slot_day: md.slot_day || null,
    slot_hour: Number(md.slot_hour || 0),
    mode: md.mode || 'presentiel',
    subscription_rate: Number(md.subscription_rate || 0),
    per_lesson_cents: Number(md.per_lesson_cents || 0),
    status: 'active',
    last_booked_period: '',
    created_at: new Date(),
  }, { merge: true });

  await bookSubscriptionLessons(stripeSubId, {
    teacher_id: md.teacher_id,
    student_id: md.student_id,
    payer_uid: md.payer_uid,
    slot_day: md.slot_day,
    slot_hour: Number(md.slot_hour || 0),
    mode: md.mode || 'presentiel',
    subscription_rate: Number(md.subscription_rate || 0),
  });
}

// ── Abonnement : renouvellement mensuel ─────────────────────────────────────
async function handleSubscriptionRenewal(invoice) {
  const stripeSubId = invoice.subscription;
  const subSnap = await adminDb.collection('subscriptions').doc(stripeSubId).get();
  if (!subSnap.exists) return;

  const sub = subSnap.data();
  if (sub.status !== 'active' && sub.status !== 'cancelling') return;

  await bookSubscriptionLessons(stripeSubId, sub);
}

// ── Booking 4 lecons (premier mois ou renouvellement) ───────────────────────
async function bookSubscriptionLessons(stripeSubId, sub) {
  const { teacher_id, student_id, slot_day, slot_hour, mode, subscription_rate, payer_uid } = sub;
  if (!teacher_id || !student_id || !slot_day || slot_hour == null) return;

  const DAY_MAP = { Lun: 1, Mar: 2, Mer: 3, Jeu: 4, Ven: 5, Sam: 6, Dim: 0 };
  const targetDayNum = DAY_MAP[slot_day];
  if (targetDayNum === undefined) return;

  // Periode courante (YYYY-MM) pour eviter le double-booking
  const now = new Date();
  const periodKey = now.toISOString().slice(0, 7);

  const subRef = adminDb.collection('subscriptions').doc(stripeSubId);
  const fresh = await subRef.get();
  if (fresh.exists && fresh.data().last_booked_period === periodKey) return; // deja book

  // Calculer les 4 prochaines occurrences du creneau
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);
  while (cursor.getDay() !== targetDayNum) {
    cursor.setDate(cursor.getDate() + 1);
  }

  const dates = [];
  for (let i = 0; i < 4; i++) {
    const d = new Date(cursor);
    d.setHours(Number(slot_hour), 0, 0, 0);
    dates.push(d);
    cursor.setDate(cursor.getDate() + 7);
  }

  const batch = adminDb.batch();
  for (const d of dates) {
    const dateStr = d.toISOString().slice(0, 10);
    const monday = new Date(d);
    monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const weekStr = monday.toISOString().slice(0, 10);

    const lessonRef = adminDb.collection('lessons').doc();
    batch.set(lessonRef, {
      teacher_id: String(teacher_id),
      student_id: null,
      participant_ids: [String(student_id)],
      participantsMap: {
        [String(student_id)]: {
          status: 'confirmed',
          is_paid: true,
          paid_at: new Date(),
          booked_by: String(payer_uid || student_id),
          parent_id: payer_uid && payer_uid !== student_id ? String(payer_uid) : null,
        },
      },
      slot_day: String(slot_day),
      slot_hour: Number(slot_hour),
      date: dateStr,
      week: weekStr,
      startAt: d,
      mode: mode || 'presentiel',
      is_group: false,
      capacity: 1,
      is_subscription: true,
      subscription_id: String(stripeSubId),
      price_per_hour: Number(subscription_rate || 0),
      status: 'confirmed',
      is_paid: true,
      created_at: new Date(),
    });
  }
  await batch.commit();

  await subRef.set({ last_booked_period: periodKey }, { merge: true });
}

function esc(s) { return String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function fmt(n) { return Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function row(label, value) {
  return `<tr>
    <td style="padding:5px 0;color:#64748b;font-size:13px;width:45%;">${esc(label)}</td>
    <td style="padding:5px 0;color:#0f172a;font-size:13px;font-weight:500;">${value}</td>
  </tr>`;
}

// ── Mail au partenaire après chaque achat d'une de ses familles ─────────────
async function sendPartnerConversionEmail(partnerUid, data) {
  if (!process.env.RESEND_API_KEY) return;

  const partnerSnap = await adminDb.collection(PARTNERS_COLLECTION).doc(partnerUid).get();
  if (!partnerSnap.exists) return;
  const partner = partnerSnap.data();
  const email = partner.email;
  if (!email) return;

  const who = partner.name || 'votre structure';
  const familyPaidEur = fmt(data.totalCents / 100);
  const commissionEur = fmt(data.commissionEur);
  const pendingTotal = fmt(partner.pendingPayout || 0);

  const APP_BASE_URL = process.env.APP_BASE_URL || 'https://edukaraib.com';
  const resend = new Resend(process.env.RESEND_API_KEY);

  // Resend v6 renvoie { data, error } au lieu de lever une exception
  const { error } = await resend.emails.send({ tags: tagType('paiement'),
    from: 'EduKaraib <notifications@edukaraib.com>',
    to: [email],
    subject: `Une famille vient de payer un ${data.type} : +${commissionEur} € pour ${who}`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;background:#f5f7fb;padding:24px;">
<table width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:auto;background:#fff;border-radius:16px;border:1px solid #e2e8f0;">
  <tr><td style="background:#00804B;padding:18px 24px;border-radius:16px 16px 0 0;">
    <span style="color:#fff;font-weight:700;font-size:17px;">EduKaraib</span>
  </td></tr>
  <tr><td style="padding:26px;color:#334155;font-size:15px;line-height:1.65;">
    <h1 style="margin:0 0 12px;font-size:20px;color:#0f172a;">Nouvel achat d’une de vos familles</h1>
    <p style="margin:0 0 18px;">Une famille vient de payer un <strong>${esc(data.type)}</strong> avec le code <strong>${esc(partner.code)}</strong>.</p>
    <table width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border-radius:10px;border:1px solid #e2e8f0;margin-bottom:18px;font-size:14px;">
      <tr>
        <td style="padding:10px 14px;color:#64748b;">Payé par la famille (remise déduite)</td>
        <td style="padding:10px 14px;text-align:right;font-weight:700;color:#0f172a;">${familyPaidEur} €</td>
      </tr>
      <tr>
        <td style="padding:10px 14px;color:#0f172a;font-weight:700;border-top:1px solid #e2e8f0;">Pour ${esc(who)}</td>
        <td style="padding:10px 14px;text-align:right;font-weight:800;font-size:18px;color:#15803d;border-top:1px solid #e2e8f0;">+${commissionEur} €</td>
      </tr>
    </table>
    <table width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:18px;"><tr>
      <td style="background:#f0fdf4;border:2px solid #22c55e;border-radius:12px;padding:14px;text-align:center;">
        <div style="font-size:13px;color:#166534;font-weight:600;">Total à vous reverser</div>
        <div style="font-size:26px;font-weight:800;color:#15803d;">${pendingTotal} €</div>
      </td>
    </tr></table>
    <p style="margin:0 0 18px;font-size:13px;color:#64748b;">Ce montant vous est reversé automatiquement, 7 jours après le paiement, sur le compte bancaire connecté dans votre espace. Les packs de 10 h rapportent le plus : 20 € pour votre structure à chaque pack.</p>
    <table cellspacing="0" cellpadding="0"><tr><td style="background:#00804B;border-radius:10px;">
      <a href="${APP_BASE_URL}/partenaire/espace" style="display:inline-block;padding:12px 22px;color:#fff;text-decoration:none;font-weight:700;font-size:15px;">Voir mon espace partenaire</a>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:12px 26px 20px;color:#94a3b8;font-size:12px;border-top:1px solid #f1f5f9;">
    EduKaraib · <a href="mailto:contact@edukaraib.com" style="color:#00804B;">contact@edukaraib.com</a>
  </td></tr>
</table>
</div>`,
  });
  if (error) throw new Error(error.message || String(error));
}