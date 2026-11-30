// Promo de Noël NOEL26 (décisions D4 et D5 du 30/11/2026), testée sur le VRAI
// handler de paiement avec un Firestore et un Stripe simulés.
//   - −5 € sur le 1er cours payé de la famille, −20 € sur un pack, une fois par famille ;
//   - remplace le bon de bienvenue (jamais les deux) ; pas de cumul avec un partenaire ;
//   - règle absolue : la part du prof ne bouge jamais.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { remiseNoel, PROMO_NOEL, idUsageNoel, estCodeNoel } from '../../api/_promoNoel.mjs';
import { messagePromo } from '../lib/promo';
import { PARTNER_MODEL } from '../../api/_partners.mjs';

const h = vi.hoisted(() => {
  const state = { store: {} };
  const create = vi.fn(async () => ({ id: 'cs_test_1', url: 'https://checkout.stripe.test/cs_test_1' }));
  function docRef(name, id) {
    return {
      id,
      async get() { const d = state.store[name]?.[id]; return { id, exists: !!d, data: () => d }; },
      async set(v) { state.store[name] = state.store[name] || {}; state.store[name][id] = { ...(state.store[name][id] || {}), ...v }; },
      async update(v) { state.store[name][id] = { ...state.store[name][id], ...v }; },
    };
  }
  const correspond = (d, [f, op, v]) => (op === 'array-contains' ? (d[f] || []).includes(v) : op === 'in' ? v.includes(d[f]) : d[f] === v);
  function makeRef(name, filters = [], lim = 0) {
    return {
      where: (f, op, v) => makeRef(name, [...filters, [f, op, v]], lim),
      limit: (n) => makeRef(name, filters, n),
      async get() {
        let docs = Object.entries(state.store[name] || {})
          .filter(([, d]) => filters.every((flt) => correspond(d, flt)))
          .map(([id, d]) => ({ id, exists: true, data: () => d }));
        if (lim) docs = docs.slice(0, lim);
        return { empty: docs.length === 0, size: docs.length, docs };
      },
      doc: (id) => docRef(name, id),
    };
  }
  const db = { collection: (name) => makeRef(name), runTransaction: async (fn) => fn({ get: (r) => r.get(), update: (r, v) => r.update(v) }) };
  return { state, create, db };
});

vi.mock('../../api/_firebaseAdmin.mjs', () => ({ adminDb: h.db, verifyAuth: async () => ({ uid: 'parent1' }) }));
vi.mock('../../api/_stripe.mjs', () => ({ stripe: { checkout: { sessions: { create: h.create } } } }));
vi.mock('../../api/_sentry.mjs', () => ({ captureError: () => {} }));

const { default: handler } = await import('../../api/pay/create-checkout-session.mjs');

function seed({ payments = {}, usages = {}, partners = {}, parent = {} } = {}) {
  h.state.store = {
    lessons: { L1: { teacher_id: 't1', student_id: 'child1', parent_id: 'parent1', status: 'confirmed', duration_hours: 1, mode: 'presentiel' } },
    users: { parent1: { role: 'parent', ...parent }, t1: { role: 'teacher', price_per_hour: 25 } },
    coupons: { c1: { code: 'BIENVENUE-AAA111', type: 'welcome', discount_eur: 5, used: false, user_uid: 'parent1' } },
    influencers: partners, influencer_usages: {}, students: {}, payments, promo_usages: usages,
  };
}

async function payer(couponCodes) {
  const req = { method: 'POST', body: { lessonId: 'L1', forStudent: 'child1', couponCodes }, headers: { 'x-forwarded-for': '1.2.3.4', origin: 'https://edukaraib.com' }, socket: {} };
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  await handler(req, res);
  return res;
}
const session = () => h.create.mock.calls.at(-1)?.[0];
const montant = () => session().line_items[0].price_data.unit_amount;

beforeEach(() => { h.create.mockClear(); });

describe('NOEL26 au paiement (handler réel)', () => {
  it('1er cours : −5 € sur la commission, la part du prof intacte, l’usage est marqué au paiement', async () => {
    seed();
    const res = await payer(['noel26']);
    expect(res.statusCode).toBe(200);
    expect(montant()).toBe(3000);                                   // 25 € prof + 10 € − 5 €
    expect(session().metadata.teacher_amount_cents).toBe('2500');
    expect(session().metadata.promo_code).toBe('NOEL26');
  });

  it('avec le bon de bienvenue : NOEL26 le REMPLACE, jamais les deux (−5 €, pas −10 €)', async () => {
    seed();
    await payer(['BIENVENUE-AAA111', 'NOEL26']);
    expect(montant()).toBe(3000);
    expect(session().metadata.coupon_doc_id).toBe('');              // le bon reste utilisable plus tard
    expect(session().metadata.coupon_code).toBe('NOEL26');
  });

  it('famille qui a déjà payé un cours → refus clair, pas de session', async () => {
    seed({ payments: { p1: { payer_uid: 'parent1', status: 'held' } } });
    const res = await payer(['NOEL26']);
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe('PROMO_PAS_PREMIER_COURS');
    expect(h.create).not.toHaveBeenCalled();
  });

  it('déjà utilisé par la famille → refus', async () => {
    seed({ usages: { [idUsageNoel('parent1')]: { code: 'NOEL26' } } });
    const res = await payer(['NOEL26']);
    expect(res.body.error).toBe('PROMO_DEJA_UTILISEE');
  });

  it('famille rattachée à un partenaire → pas de cumul', async () => {
    seed({
      partners: { asso1: { code: 'APEL973', active: true, model: PARTNER_MODEL, created_at: new Date(), expires_at: new Date(Date.now() + 86400000) } },
      parent: { partner_uid: 'asso1' },
    });
    const res = await payer(['NOEL26']);
    expect(res.body.error).toBe('PROMO_AVEC_PARTENAIRE');
  });

  it('sans NOEL26 : le bon de bienvenue marche comme avant', async () => {
    seed();
    await payer(['BIENVENUE-AAA111']);
    expect(montant()).toBe(3000);
    expect(session().metadata.coupon_doc_id).toBe('c1');
    expect(session().metadata.promo_code).toBe('');
  });
});

describe('NOEL26 (module pur)', () => {
  it('pack : −20 € même si la famille a déjà payé un cours', () => {
    expect(remiseNoel({ packMode: true, dejaPaye: true })).toEqual({ ok: true, cents: 2000 });
  });
  it('s’arrête tout seul après le 3 janvier (heure des Antilles)', () => {
    expect(remiseNoel({ maintenant: Date.parse('2027-01-03T23:30:00-04:00') }).ok).toBe(true);
    expect(remiseNoel({ maintenant: Date.parse('2027-01-04T00:30:00-04:00') })).toEqual({ ok: false, raison: 'PROMO_EXPIREE' });
  });
  it('code reconnu sans casse ni espaces ; messages lisibles', () => {
    expect(estCodeNoel(' noel26 ')).toBe(true);
    expect(estCodeNoel('NOEL25')).toBe(false);
    expect(PROMO_NOEL.remiseCoursCents).toBeLessThanOrEqual(1000);  // jamais plus que la commission d'1 h
    expect(messagePromo('PROMO_PAS_PREMIER_COURS')).toMatch(/1er cours/);
    expect(messagePromo('COUPON_INVALID_OR_USED')).toBeNull();
  });
});

describe('NOEL26 rendu après un remboursement', () => {
  it('total → rendu ; partiel ou sans NOEL26 → gardé', async () => {
    const { promoARendre } = await import('../../api/_promoNoel.mjs');
    const pay = { promo_code: 'NOEL26', payer_uid: 'parent1', gross_eur: 30 };
    expect(promoARendre(pay, 30)).toBe(true);
    expect(promoARendre(pay, 10)).toBe(false);
    expect(promoARendre({ ...pay, promo_code: null }, 30)).toBe(false);
  });

  it('le paiement en attente garde le code utilisé (pour pouvoir le rendre)', async () => {
    seed();
    await payer(['NOEL26']);
    expect(h.state.store.payments.cs_test_1.promo_code).toBe('NOEL26');
  });
});
