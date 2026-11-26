// Cookies et pages légales (PLAN_CONFORMITE_COOKIES_LEGAL, 26/11/2026).
// C'est le test d'acceptation du plan, rejoué à chaque livraison :
//   - à l'arrivée, AUCUN script Google, Meta ou Amplitude ;
//   - « Tout refuser » : toujours rien ;
//   - « Tout accepter » : les outils se chargent, Consent Mode « refusé » d'abord ;
//   - retirer son accord efface les cookies et recharge la page.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BandeauCookies from '../components/BandeauCookies';
import {
  CLE_CONSENTEMENT, VERSION_BANDEAU, DUREE_REFUS_MS, DUREE_ACCORD_MS,
  lireConsentement, enregistrer, estExpire, ouvrirGestionCookies,
} from '../lib/consentement';
import { appliquer, consentGoogle, effacerTraces, _reinitialiser } from '../lib/traceurs';
import { capiAutorise } from '../../api/_metaCapi.mjs';
import { ageEnAnnees, MEDIATEUR } from '../lib/legal';

const scriptsTraceurs = () =>
  [...document.querySelectorAll('script')].map((s) => s.src).filter((src) => /googletagmanager|facebook|amplitude/.test(src));

const montrerBandeau = () => render(<MemoryRouter><BandeauCookies /></MemoryRouter>);

beforeEach(() => {
  localStorage.clear();
  document.head.querySelectorAll('script[data-traceur]').forEach((s) => s.remove());
  delete window.gtag;
  delete window.fbq;
  delete window._fbq;
  window.dataLayer = undefined;
  _reinitialiser();
});

describe('index.html', () => {
  it('ne charge plus ni Google Analytics ni le pixel Meta en dur', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
    expect(html).not.toMatch(/googletagmanager\.com\/gtag/);
    expect(html).not.toMatch(/fbevents\.js/);
    expect(html).not.toMatch(/fbq\('init'/);
  });
});

describe('durée du choix', () => {
  it('refus gardé 6 mois, accord 13 mois, ancienne version = on redemande', () => {
    const t0 = Date.parse('2026-01-01T00:00:00Z');
    const refus = { mesure: false, pub: false, date: new Date(t0).toISOString(), version: VERSION_BANDEAU };
    const accord = { ...refus, mesure: true };
    expect(estExpire(refus, t0 + DUREE_REFUS_MS - 1000)).toBe(false);
    expect(estExpire(refus, t0 + DUREE_REFUS_MS + 1000)).toBe(true);
    expect(estExpire(accord, t0 + DUREE_REFUS_MS + 1000)).toBe(false);
    expect(estExpire(accord, t0 + DUREE_ACCORD_MS + 1000)).toBe(true);
    expect(estExpire({ ...accord, version: 0 }, t0)).toBe(true);
    expect(DUREE_ACCORD_MS).toBeLessThanOrEqual(396 * 24 * 3600 * 1000);
  });

  it('preuve : date, choix et version enregistrés', () => {
    enregistrer({ mesure: true, pub: false });
    const brut = JSON.parse(localStorage.getItem(CLE_CONSENTEMENT));
    expect(brut).toMatchObject({ mesure: true, pub: false, version: VERSION_BANDEAU });
    expect(Number.isFinite(Date.parse(brut.date))).toBe(true);
    expect(lireConsentement()).toMatchObject({ mesure: true, pub: false });
  });
});

describe('bandeau', () => {
  it('trois choix de même poids au 1er écran, aucune case précochée', () => {
    montrerBandeau();
    const boutons = ['Tout refuser', 'Personnaliser', 'Tout accepter'].map((n) => screen.getByRole('button', { name: n }));
    const classes = new Set(boutons.map((b) => b.className));
    expect(classes.size).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Personnaliser' }));
    screen.getAllByRole('checkbox').forEach((c) => expect(c.checked).toBe(false));
  });

  it('la croix vaut un refus', () => {
    montrerBandeau();
    fireEvent.click(screen.getByRole('button', { name: /continuer sans accepter/i }));
    expect(lireConsentement()).toMatchObject({ mesure: false, pub: false });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ne revient pas une fois le choix fait, mais « Gérer mes cookies » le rouvre', () => {
    enregistrer({ mesure: false, pub: false });
    montrerBandeau();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent(window, new Event('ek:gerer-cookies'));
    // act implicite de fireEvent : le bandeau rouvert montre le détail
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Enregistrer mes choix' })).toBeTruthy();
    expect(typeof ouvrirGestionCookies).toBe('function');
  });
});

describe('chargement des outils', () => {
  it('rien avant un choix, rien après un refus', () => {
    expect(scriptsTraceurs()).toEqual([]);
    appliquer({ mesure: false, pub: false });
    expect(scriptsTraceurs()).toEqual([]);
    expect(window.gtag).toBeUndefined();
    expect(window.fbq).toBeUndefined();
  });

  it('« Tout accepter » charge Google (Consent Mode refusé par défaut, puis accordé) et Meta', () => {
    appliquer({ mesure: true, pub: true });
    const srcs = scriptsTraceurs();
    expect(srcs.some((s) => s.includes('googletagmanager.com/gtag/js?id=G-32EG21Z538'))).toBe(true);
    expect(srcs.some((s) => s.includes('connect.facebook.net'))).toBe(true);
    const appels = window.dataLayer.map((a) => [...a]);
    expect(appels[0]).toEqual(['consent', 'default', {
      ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    }]);
    expect(appels[1]).toEqual(['consent', 'update', consentGoogle({ mesure: true, pub: true })]);
    expect(typeof window.fbq).toBe('function');
  });

  it('mesure seule : Google sans droits publicitaires, pas de pixel Meta', () => {
    appliquer({ mesure: true, pub: false });
    expect(scriptsTraceurs().some((s) => s.includes('facebook'))).toBe(false);
    expect(consentGoogle({ mesure: true, pub: false })).toEqual({
      analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    });
  });

  it('retirer son accord efface les cookies et recharge la page', () => {
    appliquer({ mesure: true, pub: true });
    document.cookie = '_ga=GA1.1.123; path=/';
    document.cookie = '_fbp=fb.1.123; path=/';
    document.cookie = 'autre=garde; path=/';
    const recharger = vi.fn();
    appliquer({ mesure: false, pub: false }, { recharger });
    expect(recharger).toHaveBeenCalledOnce();
    expect(document.cookie).not.toMatch(/_ga=|_fbp=/);
    expect(document.cookie).toMatch(/autre=garde/);
    effacerTraces();
  });
});

describe('achat signalé à Meta depuis le serveur', () => {
  it("seulement si le payeur a accepté la publicité", () => {
    expect(capiAutorise({ consent_pub: '1' })).toBe(true);
    expect(capiAutorise({ consent_pub: '0' })).toBe(false);
    expect(capiAutorise({})).toBe(false);
    expect(capiAutorise(undefined)).toBe(false);
  });
});

describe('légal', () => {
  it('âge en années révolues (accord parent avant 15 ans)', () => {
    const ref = new Date(2026, 10, 26); // 26/11/2026
    expect(ageEnAnnees('2011-11-26', ref)).toBe(15);
    expect(ageEnAnnees('2011-11-27', ref)).toBe(14);
    expect(ageEnAnnees('', ref)).toBeNull();
    expect(ageEnAnnees('n/a', ref)).toBeNull();
  });

  it("aucun médiateur affiché tant que Joseph n'a pas adhéré", () => {
    expect(MEDIATEUR).toBeNull();
  });
});
