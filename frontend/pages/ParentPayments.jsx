import React, { useEffect, useMemo, useRef, useState } from 'react';
import { auth, db } from '../lib/firebase';
import {
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
  doc,
  getDoc,
} from 'firebase/firestore';
import DashboardLayout from '../components/DashboardLayout';
import RefundRequestModal from '../components/RefundRequestModal';
import fetchWithAuth from '../utils/fetchWithAuth';
import { getCampaignCode } from '../lib/bacCampaign';
import { instantaneEleve } from '../lib/profils';
import { toast } from 'sonner';
import { requeteMesCours, concerneUnDe } from '../lib/mesCours';
import { pubAcceptee } from '../lib/consentement';
import { promoMemorisee, messagePromo } from '../lib/promo';
import MentionRetractation from '../components/pay/MentionRetractation';

// Codes à remise fixe -5€ (front) — les autres (codes partenaires) sont validés côté serveur
const FIXED5_PREFIX = /^(BIENVENUE|AVIS|FILLEUL|PARRAIN)-/;
const GENERIC_CODE = /^[A-Z0-9-]{4,20}$/;

// Convertit slot_day + slot_hour + date/start_datetime en objet Date complet
const buildStartDate = (lesson) => {
  const hour = Number(lesson.slot_hour ?? 0);

  // 1) Prend start_datetime Firestore si présent
  const ts = lesson.start_datetime || lesson.startAt;
  if (ts?.toDate) {
    const d = ts.toDate();
    d.setHours(hour, 0, 0, 0);
    return d;
  }
  if (typeof ts?.seconds === 'number') {
    const d = new Date(ts.seconds * 1000);
    d.setHours(hour, 0, 0, 0);
    return d;
  }

  // 2) Prend la date "YYYY-MM-DD" (pour semaines futures)
  if (lesson.date) {
    const d = new Date(`${lesson.date}T00:00:00`);
    d.setHours(hour, 0, 0, 0);
    return d;
  }

  return null;
};

// Format final : "📅 Lun 24/11 • 10:00"
const formatFullDate = (lesson) => {
  const d = buildStartDate(lesson);
  if (!d) return '—';

  const weekday = d
    .toLocaleDateString('fr-FR', { weekday: 'short' })
    .replace('.', ''); // lun → lun

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const time = d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return `📅 ${weekday} ${day}/${month} • ${time}`;
};

const fmtDateTime = (start_datetime, slot_day, slot_hour) => {
  if (start_datetime?.toDate) { try { return start_datetime.toDate().toLocaleString('fr-FR'); } catch {} }
  if (typeof start_datetime?.seconds === 'number') return new Date(start_datetime.seconds * 1000).toLocaleString('fr-FR');
  if (slot_day && (slot_hour || slot_hour === 0)) return `${slot_day} • ${String(slot_hour).padStart(2, '0')}:00`;
  return '—';
};

const isPaidForStudent = (lesson, studentId) => {
  if (!lesson) return false;
  if (lesson.participantsMap && studentId) {
    const ent = lesson.participantsMap[studentId];
    if (ent && (ent.is_paid === true || !!ent.paid_at)) return true;
  }
  if (lesson.student_id === studentId && (lesson.is_paid === true || !!lesson.paid_at)) return true;
  return false;
};

// --- le prof doit avoir validé (pas "pending_teacher"/"booked"/"pending")
const notPendingTeacher = (row) => {
  const l = row?.lesson;
  const sid = row?.forStudent;
  if (!l) return false;

  if (l.is_group) {
    const st = l?.participantsMap?.[sid]?.status || '';
    return !['pending_teacher', 'requested', 'pending', 'booked'].includes(String(st));
  }

  const st = String(l.status || '');
  return !['pending_teacher', 'requested', 'pending', 'booked'].includes(st);
};

// --- Helpers d'étiquette ---
const lessonMode = (l) => (String(l.mode) === 'visio' || l.is_visio === true ? 'visio' : 'presentiel');
const labelMode = (l) => (lessonMode(l) === 'visio' ? 'Visio' : 'Présentiel');
const detectSource = (l) => {
  const modeLabel = labelMode(l);
  const packType = String(l.pack_type || l.booking_kind || l.type || '').toLowerCase();
  if (packType === 'pack5' || String(l.pack_hours) === '5' || l.is_pack5 === true) return `Pack 5h · ${modeLabel}`;
  if (packType === 'pack10' || String(l.pack_hours) === '10' || l.is_pack10 === true) return `Pack 10h · ${modeLabel}`;
  return modeLabel;
};

// ==== Helpers par élève (participant) ====
const entryFor = (l, sid) => l?.participantsMap?.[sid] || null;

const packHoursFor = (l, sid) => {
  const e = entryFor(l, sid);
  if (!e) return 1;
  if (e.is_pack10 === true || String(e.pack?.hours) === '10') return 10;
  if (e.is_pack5 === true  || String(e.pack?.hours) === '5')  return 5;
  if (String(e.pack_hours) === '10') return 10;
  if (String(e.pack_hours) === '5')  return 5;
  return 1;
};

const detectSourceFor = (l, sid) => {
  if (isPackForChild(l, sid)) {
    return packHoursFor(l, sid) === 10
      ? 'Pack 10h · ' + (String(l.mode)==='visio'||l.is_visio?'Visio':'Présentiel')
      : 'Pack 5h · '   + (String(l.mode)==='visio'||l.is_visio?'Visio':'Présentiel');
  }
  return (String(l.mode) === 'visio' || l.is_visio === true) ? 'Visio' : 'Présentiel';
};

// == Helpers pack/étiquettes par ENFANT ==
const entryForChild = (l, sid) => l?.participantsMap?.[sid] || null;

const isFreeHourForChild = (l, sid) => {
  if (!l) return false;
  if (l.is_free_hour) return true;
  if (sid && l?.participantsMap?.[sid]?.is_free_hour) return true;
  return false;
};

const isPackForChild = (l, sid) => {
  const e = entryForChild(l, sid);
  return !!e && (
    e.is_pack5 === true || e.is_pack10 === true ||
    String(e.pack_hours) === '5' || String(e.pack_hours) === '10' ||
    (e.pack?.enabled === true)
  );
};

const packHoursForChild = (l, sid) => {
  const e = entryForChild(l, sid);
  if (!e) return 1;
  if (e.is_pack10 === true || String(e.pack_hours) === '10' || String(e.pack?.hours) === '10') return 10;
  if (e.is_pack5 === true  || String(e.pack_hours) === '5'  || String(e.pack?.hours) === '5')  return 5;
  return 1;
};

const packKeyForChild = (l, sid) => {
  if (!isPackForChild(l, sid)) return `lesson:${l.id}:${sid}`;
  // Deux packs identiques (meme prof/mode/heures) ne doivent JAMAIS fusionner :
  // on groupe par pack_id quand il existe. Valeur BRUTE obligatoire : l'API
  // create-checkout-session compare packKey au pack_id pour retrouver les lecons.
  const pid = entryForChild(l, sid)?.pack_id || l.pack_id;
  if (pid) return String(pid);
  const hours = packHoursForChild(l, sid);
  const mode  = (String(l.mode) === 'visio' || l.is_visio) ? 'visio' : 'presentiel';
  return `STABLE:${l.teacher_id}|${sid}|${mode}|${hours}`;
};

const isEligibleForChildPayment = (lesson, sid) => {
  if (isFreeHourForChild(lesson, sid)) return false;
  if (lesson?.is_group) {
    const st = lesson?.participantsMap?.[sid]?.status;
    return st === 'accepted' || st === 'confirmed';
  }
  return ['confirmed','completed','scheduled'].includes(lesson?.status);
};

// affichage montant PAR ENFANT (applique -10% pack + frais plateforme)
const toNumber = (v) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v);
  return Number.isFinite(n) ? n : 0;
};
const getDisplayAmountForChild = (l, childId) => {
  if (isFreeHourForChild(l, childId)) return 0;
  const isVisio = String(l.mode) === 'visio' || l.is_visio === true;
  const baseRate = isVisio && l.visio_enabled && l.visio_same_rate === false
    ? toNumber(l.visio_price_per_hour)
    : toNumber(l.price_per_hour);

  const hours = packHoursForChild(l, childId) > 1
    ? packHoursForChild(l, childId)
    : (Number(l.duration_hours) > 0 ? Math.floor(Number(l.duration_hours)) : 1);

  const isPack = isPackForChild(l, childId);
  const base = isPack ? Number((baseRate * hours * 0.9).toFixed(2))
                      : (toNumber(l.total_amount) || toNumber(l.total_price) || toNumber(l.amount) || baseRate);

  const fee = hours * 10; // 10€ / h
  return (base || 0) + fee;
};

// --- Helpers paiements pack (par PARTICIPANT) ---
const pmFor = (lesson, uid) => {
  const pm = lesson?.participantsMap || {};
  if (Array.isArray(lesson?.participant_ids)) return pm?.[uid] || null;        // groupe
  if (lesson?.student_id && String(lesson.student_id) === String(uid)) {
    return pm?.[uid] || { is_paid: !!lesson.is_paid, status: lesson.status };
  }
  return pm?.[uid] || null;
};

export default function ParentPayments() {
  const [toPay, setToPay] = useState([]);   // [{ lesson, forStudent, teacherName, childName, __slots? }]
  const [paid, setPaid] = useState([]);
  const [loading, setLoading] = useState(true);

  const [payingKey, setPayingKey] = useState(null);
  const [refundingKey, setRefundingKey] = useState(null);
  const [invoiceLoadingKey, setInvoiceLoadingKey] = useState(null);
  const [couponCodes, setCouponCodes] = useState({}); // { "lessonId:studentId": "CODE" }
  const [couponErrors, setCouponErrors] = useState({});
  const [couponValid, setCouponValid] = useState({}); // { rowKey: true } quand appliqué

  // Pré-remplit le code campagne (/bac?code=XXX) sur les lignes sans code — le parent ne tape rien
  useEffect(() => {
    const campaignCode = getCampaignCode() || promoMemorisee();
    if (!campaignCode || !toPay.length) return;
    setCouponCodes(prev => {
      const next = { ...prev };
      let changed = false;
      toPay.forEach((r) => {
        const rk = `${r.lesson.id}:${r.forStudent}`;
        if (!next[rk]) { next[rk] = campaignCode; changed = true; }
      });
      if (changed) {
        setCouponValid(pv => {
          const v = { ...pv };
          toPay.forEach((r) => {
            const rk = `${r.lesson.id}:${r.forStudent}`;
            if (next[rk] === campaignCode) v[rk] = true;
          });
          return v;
        });
      }
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toPay]);

  const teacherCacheRef = useRef(new Map());
  const childNameCacheRef = useRef(new Map());

  const teacherNameOf = async (uid) => {
    if (!uid) return 'Professeur';
    const cache = teacherCacheRef.current;
    if (cache.has(uid)) return cache.get(uid);
    try {
      const s = await getDoc(doc(db, 'profils', uid));
      let name = uid;
      if (s.exists()) {
        const d = s.data();
        name = d.fullName || d.name || d.displayName || uid;
      }
      cache.set(uid, name);
      return name;
    } catch { return uid; }
  };
  const childNameOf = async (idOrUid) => {
    if (!idOrUid) return 'Enfant';
    const cache = childNameCacheRef.current;
    if (cache.has(idOrUid)) return cache.get(idOrUid);
    try {
      const s = await instantaneEleve(idOrUid);
      if (s.exists()) {
        const d = s.data(); const nm = d.full_name || d.name || idOrUid;
        cache.set(idOrUid, nm); return nm;
      }
    } catch {}
    try {
      const s = await getDoc(doc(db, 'profils', idOrUid));
      if (s.exists()) {
        const d = s.data(); const nm = d.fullName || d.name || d.displayName || idOrUid;
        cache.set(idOrUid, nm); return nm;
      }
    } catch {}
    cache.set(idOrUid, idOrUid);
    return idOrUid;
  };

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) { setLoading(false); return; }
    setLoading(true);

    let unsubscribers = [];

    (async () => {
      // 1) Enfants du parent
      const kidsSnap = await getDocs(query(collection(db, 'students'), where('parent_id', '==', user.uid)));
      const kids = kidsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

      // IDs suivis = enfants + le parent lui-même
      const childIds = Array.from(
        new Set(
          [user.uid, ...kids.flatMap(k => [k.id, k.user_id, k.uid])]
            .filter(Boolean)
            .map(String)
        )
      );

      // 2) Abonnements live
      const chunks = []; for (let i = 0; i < childIds.length; i += 10) chunks.push(childIds.slice(i, i + 10));
      let combined = new Map();
      const parentUid = user.uid;

      let rebuildTimer = null;
      const debouncedRebuild = () => {
        clearTimeout(rebuildTimer);
        rebuildTimer = setTimeout(rebuildRows, 80);
      };

      const rebuildRows = async () => {
        const lessons = Array.from(combined.values());
        const rows = [];

        // -- Construire d'abord rows --
        for (const l of lessons) {
          const presentIds = new Set();
          if (l.student_id && childIds.includes(String(l.student_id))) presentIds.add(String(l.student_id));
          if (Array.isArray(l.participant_ids)) {
            l.participant_ids.forEach((id) => {
              const sid = String(id);
              if (childIds.includes(sid)) presentIds.add(sid);
            });
          }
          for (const sid of presentIds) {
            const [teacherName, childNameResolved] = await Promise.all([
              teacherNameOf(l.teacher_id),
              sid === parentUid ? Promise.resolve('Moi (parent)') : childNameOf(sid),
            ]);
            rows.push({ lesson: l, forStudent: sid, teacherName, childName: childNameResolved });
          }
        }

        // -- Ensuite, construire la map des créneaux PAR pack/enfant --
        const slotsByKey = new Map();
        for (const r of rows) {
          const key = packKeyForChild(r.lesson, r.forStudent);
          if (!slotsByKey.has(key)) slotsByKey.set(key, []);

          const d = buildStartDate(r.lesson);
          if (!d) continue;

          slotsByKey.get(key).push({
            ts: d.getTime(),
            label: formatFullDate(r.lesson),
            isGift: isFreeHourForChild(r.lesson, r.forStudent),
          });
        }
        // (optionnel) dédoublonner + tri
        for (const [k, arr] of slotsByKey) {
          // dédoublonnage par timestamp + tri
          const map = new Map();
          arr.forEach((x) => map.set(x.ts, x));
          const uniq = Array.from(map.values()).sort((a, b) => a.ts - b.ts);
          slotsByKey.set(k, uniq);
        }

        // --- Regroupement pack : 1 bloc pack par enfant ---
        const groupMap = new Map();
        for (const r of rows) {
          const key = packKeyForChild(r.lesson, r.forStudent);
          const isPack = isPackForChild(r.lesson, r.forStudent);
          if (!groupMap.has(key)) {
            groupMap.set(key, { ...r, __groupCount: isPack ? 1 : 0, __slots: slotsByKey.get(key) || [] });
          } else if (isPack) {
            const rep = groupMap.get(key);
            rep.__groupCount += 1;
            groupMap.set(key, rep);
          }
        }
        const groupedRows = Array.from(groupMap.values());

        const paidEligible = groupedRows.filter(r => isPaidForStudent(r.lesson, r.forStudent));

        const unpaid = groupedRows.filter(r =>
          isEligibleForChildPayment(r.lesson, r.forStudent) &&
          !isPaidForStudent(r.lesson, r.forStudent) &&
          notPendingTeacher(r)
        );

        const getTs = (r) =>
          (r.lesson.start_datetime?.toDate?.() && r.lesson.start_datetime.toDate().getTime()) ||
          (r.lesson.start_datetime?.seconds && r.lesson.start_datetime.seconds * 1000) || 0;

        setToPay(unpaid.sort((a, b) => getTs(a) - getTs(b)));
        setPaid(paidEligible.sort((a, b) => getTs(b) - getTs(a)));
        setLoading(false);
      };

      // 🔒 23/10/2026 : cours où je figure (acces), filtrés sur mes enfants + moi
      {
        const unsub = onSnapshot(requeteMesCours(db, user.uid), (snap) => {
          snap.docs.forEach((d) => {
            const l = { id: d.id, ...d.data() };
            if (concerneUnDe(l, childIds)) combined.set(d.id, l);
          });
          debouncedRebuild();
        }, (e) => { console.error(e); setLoading(false); });
        unsubscribers.push(unsub);
      }
    })();

    return () => {
      unsubscribers.forEach((u) => u && u());
    };
  }, []);

  const totals = useMemo(() => {
    const sum = (arr) =>
      arr.reduce((acc, r) => acc + getDisplayAmountForChild(r.lesson, r.forStudent), 0);
    return { due: sum(toPay), paid: sum(paid) };
  }, [toPay, paid]);

  const handlePay = async (row) => {
    const key = `${row.lesson.id}:${row.forStudent}`;
    try {
      setPayingKey(key);

      const diag = await fetchWithAuth('/api/pay/diag', {
        method: 'POST',
        body: JSON.stringify({ lessonId: row.lesson.id, forStudent: row.forStudent }),
      });
      if (!diag?.ok) {
        toast.error('Diagnostic paiement : ' + (diag?.error || 'inconnu'));
        setPayingKey(null);
        return;
      }

      const data = await fetchWithAuth('/api/pay/create-checkout-session', {
        method: 'POST',
        body: JSON.stringify({
          lessonId: row.lesson.id,
          forStudent: row.forStudent,
          packKey: isPackForChild(row.lesson, row.forStudent) ? packKeyForChild(row.lesson, row.forStudent) : null,
          couponCode: couponCodes[`${row.lesson.id}:${row.forStudent}`] || undefined,
          consentPub: pubAcceptee(),
        }),
      });

      if (!data?.url) throw new Error('Lien de paiement introuvable.');
      window.location.href = data.url;
    } catch (e) {
      if (e.message?.includes('COUPON_INVALID_OR_USED')) {
        setCouponErrors(prev => ({ ...prev, [key]: 'Code invalide ou déjà utilisé' }));
        setCouponValid(prev => ({ ...prev, [key]: false }));
      } else if (e.message?.includes('COUPON_EXPIRED')) {
        setCouponErrors(prev => ({ ...prev, [key]: 'Code expiré' }));
        setCouponValid(prev => ({ ...prev, [key]: false }));
      } else if (messagePromo(e.message)) {
        setCouponErrors(prev => ({ ...prev, [key]: messagePromo(e.message) }));
        setCouponValid(prev => ({ ...prev, [key]: false }));
      } else {
        toast.error(e.message || 'Impossible de démarrer le paiement.');
      }
    } finally {
      setPayingKey(null);
    }
  };

  // --- Remboursement ---
  const resolvePaymentId = async (lessonId, forStudent) => {
    try {
      // 🔒 19/10/2026 : les règles ne laissent lire un paiement qu'à celui qui
      // l'a payé. La requête doit donc contenir `payer_uid == moi`, sinon
      // Firestore la refuse en entier. Filtres d'égalité seuls (aucun index
      // composite à créer), le reste est trié ici.
      const payerUid = auth.currentUser?.uid;
      if (!payerUid) return null;
      const snap = await getDocs(query(
        collection(db, 'payments'),
        where('payer_uid', '==', payerUid),
        where('lesson_id', '==', String(lessonId)),
      ));
      const millis = (v) => (v?.toMillis ? v.toMillis() : new Date(v || 0).getTime());
      const trouve = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => String(p.for_student) === String(forStudent) && ['held', 'released'].includes(p.status))
        .sort((a, b) => millis(b.created_at) - millis(a.created_at))[0];
      return trouve ? trouve.id : null;
    } catch (e) {
      console.error('resolvePaymentId error', e);
      return null;
    }
  };

  const handleInvoice = async (row) => {
    const key = `${row.lesson.id}:${row.forStudent}`;
    setInvoiceLoadingKey(key);
    try {
      const paymentId = await resolvePaymentId(row.lesson.id, row.forStudent);
      if (!paymentId) { toast.error('Facture introuvable.'); return; }
      // Navigation directe : window.open apres un await = bloque par les
      // navigateurs mobiles (popup hors geste utilisateur)
      window.location.assign(`/facture/${paymentId}`);
    } finally {
      setInvoiceLoadingKey(null);
    }
  };

  // Ouvre la modal de demande (motif + justificatif) — le remboursement
  // n'est plus direct : il est validé par l'admin (anti-abus)
  const [refundModalRow, setRefundModalRow] = useState(null);
  const handleRefund = (row) => setRefundModalRow(row);

  return (
    <DashboardLayout role="parent">
      <div className="max-w-2xl mx-auto">
        <h2 className="text-2xl font-bold text-primary mb-6">💳 Paiements (Parent)</h2>

        {/* À régler */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-bold text-secondary">Paiements à effectuer</h3>
            {!loading && (
              <span className="text-xs text-gray-600">
                Total à régler :{' '}
                {Object.keys(couponValid).some(k => couponValid[k] && FIXED5_PREFIX.test(couponCodes[k] || '')) ? (
                  <>
                    <span className="line-through text-gray-400 mr-1">
                      {toPay.reduce((acc, r) => acc + getDisplayAmountForChild(r.lesson, r.forStudent), 0).toFixed(2)} €
                    </span>
                    <span className="text-green-600 font-semibold">
                      {toPay.reduce((acc, r) => {
                        const rk = `${r.lesson.id}:${r.forStudent}`;
                        const base = getDisplayAmountForChild(r.lesson, r.forStudent);
                        const fixed5 = couponValid[rk] && FIXED5_PREFIX.test(couponCodes[rk] || '');
                        return acc + Math.max(0, base - (fixed5 ? 5 : 0));
                      }, 0).toFixed(2)} €
                    </span>
                  </>
                ) : (
                  <span>{totals.due.toFixed(2)} €</span>
                )}
              </span>
            )}
          </div>

          {loading ? (
            <div className="bg-white p-6 rounded-xl shadow text-gray-500 text-center">Chargement…</div>
          ) : toPay.length === 0 ? (
            <div className="bg-white p-6 rounded-xl shadow text-gray-500 text-center">Aucun paiement en attente !</div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              <MentionRetractation />
              {toPay.map((r) => {
                const rowKey = `${r.lesson.id}:${r.forStudent}`;
                return (
                  <div
                    key={rowKey}
                    className="bg-white p-5 rounded-xl shadow border flex flex-col md:flex-row md:items-center gap-4 justify-between"
                  >
                    <div>
                      <div className="font-bold text-primary flex items-center flex-wrap gap-2">
                        {r.lesson.subject_id || 'Matière'}
                        {getDisplayAmountForChild(r.lesson, r.forStudent) ? (
                          couponValid[rowKey] && couponCodes[rowKey] && FIXED5_PREFIX.test(couponCodes[rowKey]) ? (
                            <span className="flex items-center gap-1">
                              <span className="text-gray-400 line-through text-xs font-normal">
                                {getDisplayAmountForChild(r.lesson, r.forStudent).toFixed(2)} €
                              </span>
                              <span className="text-green-600 text-sm font-bold animate-pulse">
                                {Math.max(0, getDisplayAmountForChild(r.lesson, r.forStudent) - 5).toFixed(2)} €
                              </span>
                              <span className="text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full font-semibold">-5€</span>
                            </span>
                          ) : (
                            <span className="text-gray-600 text-xs font-normal">
                              {getDisplayAmountForChild(r.lesson, r.forStudent).toFixed(2)} €
                            </span>
                          )
                        ) : null}
                      </div>
                      <div className="text-xs text-gray-500">Professeur : {r.teacherName || r.lesson.teacher_id}</div>
                      <div className="text-xs text-gray-500">
                        {r.forStudent === auth.currentUser?.uid ? 'Parent' : 'Enfant'} : {r.childName || r.forStudent}
                      </div>
                      <div className="text-xs text-gray-500">Type : {detectSourceFor(r.lesson, r.forStudent)}</div>
                      
                      {isPackForChild(r.lesson, r.forStudent) ? (
                        r.__slots?.length > 0 && (
                          <div className="text-xs text-gray-600 mt-1">
                              Horaires du pack :
                              <ul className="ml-2 mt-1 space-y-1">
                                {(r.__slots || []).map((x) => (
                                  <li key={x.ts}>
                                    {x.isGift ? '🎁 ' : ''}{x.label}
                                  </li>
                                ))}
                              </ul>
                          </div>
                        )
                      ) : (
                        <div className="text-xs text-gray-500">
                          {formatFullDate(r.lesson)}
                        </div>
                      )}
                    </div>

                    {/* Champ coupon */}
                    <div className="flex flex-col gap-1 mt-1">
                      <div className="flex items-center gap-2">
                        <div className="relative">
                          <input
                            type="text"
                            placeholder="Code promo"
                            value={couponCodes[rowKey] || ''}
                            onChange={e => {
                              const val = e.target.value.toUpperCase();
                              setCouponCodes(prev => ({ ...prev, [rowKey]: val }));
                              setCouponErrors(prev => ({ ...prev, [rowKey]: '' }));
                              setCouponValid(prev => ({ ...prev, [rowKey]: false }));
                            }}
                            className={`border rounded-lg px-3 py-1.5 text-sm w-40 uppercase tracking-wider transition-all
                              ${couponValid[rowKey] ? 'border-green-400 bg-green-50 text-green-700' : ''}
                              ${couponErrors[rowKey] ? 'border-red-400 bg-red-50' : ''}
                              ${!couponValid[rowKey] && !couponErrors[rowKey] ? 'border-gray-300' : ''}
                            `}
                            maxLength={20}
                          />
                          {couponValid[rowKey] && (
                            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-green-500 text-sm">✓</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const code = couponCodes[rowKey]?.trim();
                            if (!code) return;
                            // Accepte les coupons -5€ ET les codes partenaires (ex: APEL973)
                            // La vraie validation se fait côté serveur au checkout
                            if (FIXED5_PREFIX.test(code) || GENERIC_CODE.test(code)) {
                              setCouponValid(prev => ({ ...prev, [rowKey]: true }));
                              setCouponErrors(prev => ({ ...prev, [rowKey]: '' }));
                            } else {
                              setCouponErrors(prev => ({ ...prev, [rowKey]: 'Format invalide' }));
                              setCouponValid(prev => ({ ...prev, [rowKey]: false }));
                            }
                          }}
                          className="text-xs px-2 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 border border-gray-300 transition"
                        >
                          Appliquer
                        </button>
                      </div>
                      {couponValid[rowKey] && (
                        <div className="flex items-center gap-1 text-xs text-green-600 font-medium">
                          <span>🎟️</span>
                          {FIXED5_PREFIX.test(couponCodes[rowKey] || '')
                            ? '-5 € sur la commission appliqués'
                            : `Code ${couponCodes[rowKey]} appliqué — remise calculée au paiement`}
                        </div>
                      )}
                      {couponErrors[rowKey] && (
                        <span className="text-xs text-red-500">{couponErrors[rowKey]}</span>
                      )}
                    </div>

                    <button
                      className="bg-green-600 hover:bg-green-700 text-white px-5 py-2 rounded font-semibold shadow disabled:opacity-60"
                      onClick={() => handlePay(r)}
                      disabled={payingKey === rowKey}
                      aria-busy={payingKey === rowKey}
                    >
                      {payingKey === rowKey ? 'Redirection…' : 'Payer maintenant'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Historique */}
        <div className="bg-white p-6 rounded-xl shadow border">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-primary">Historique des paiements</h3>
            {!loading && <span className="text-xs text-gray-600">Total payé : {totals.paid.toFixed(2)} €</span>}
          </div>

          {loading ? (
            <div className="text-gray-500">Chargement…</div>
          ) : paid.length === 0 ? (
            <div className="text-gray-400 text-sm">Aucun paiement effectué.</div>
          ) : (
            <div className="flex flex-col gap-3">
              {paid.map((r) => {
                const rowKey = `${r.lesson.id}:${r.forStudent}`;
                return (
                  <div
                    key={rowKey}
                    className="border rounded-lg px-4 py-3 flex flex-col gap-2 bg-gray-50"
                  >
                    <div className="flex flex-col md:flex-row md:items-center gap-2">
                      <span className="font-bold text-primary">{r.lesson.subject_id || 'Matière'}</span>
                      <span className="text-xs text-gray-600">{fmtDateTime(r.lesson.start_datetime, r.lesson.slot_day, r.lesson.slot_hour)}</span>
                      <span className="text-xs text-gray-600">
                        {r.forStudent === auth.currentUser?.uid ? 'Parent' : 'Enfant'} : {r.childName || r.forStudent}
                      </span>
                      <span className="text-xs text-gray-600">Type : {detectSource(r.lesson)}</span>
                      <span className="text-xs text-gray-600">Prof : {r.teacherName || r.lesson.teacher_id}</span>
                      <span className="text-green-600 text-xs font-semibold md:ml-auto">Payé</span>
                    </div>

                    <div className="flex justify-end gap-2 flex-wrap">
                      <button
                        className="text-sm px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                        onClick={() => handleInvoice(r)}
                        disabled={invoiceLoadingKey === rowKey}
                      >
                        {invoiceLoadingKey === rowKey ? '…' : '📄 Facture'}
                      </button>
                      <button
                        className="text-sm px-3 py-1.5 rounded border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-60"
                        onClick={() => handleRefund(r)}
                        disabled={refundingKey === rowKey}
                      >
                        {refundingKey === rowKey ? 'Demande en cours…' : 'Demander un remboursement'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <RefundRequestModal
        open={!!refundModalRow}
        onClose={() => setRefundModalRow(null)}
        resolvePaymentId={() => resolvePaymentId(refundModalRow?.lesson?.id, refundModalRow?.forStudent)}
        amountLabel={(() => {
          if (!refundModalRow?.lesson) return '';
          const v = Number(getDisplayAmountForChild(refundModalRow.lesson, refundModalRow.forStudent) || 0);
          return v > 0 ? `${v.toFixed(2)} €` : '';
        })()}
      />
    </DashboardLayout>
  );
}