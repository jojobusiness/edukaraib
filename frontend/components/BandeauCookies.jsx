import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { lireConsentement, enregistrer, EVENEMENT_OUVRIR } from '../lib/consentement';

// Bandeau cookies maison (26/11/2026), règles CNIL :
// - « Tout refuser », « Personnaliser » et « Tout accepter » au même poids visuel ;
// - aucune case précochée ; fermer avec la croix vaut un refus ;
// - rouvrable à tout moment par « Gérer mes cookies » (pied de page, /cookies, /privacy).
const BOUTON = 'flex-1 min-w-[8.5rem] rounded-lg border border-gray-800 bg-white px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary';

function Interrupteur({ id, titre, texte, actif, onChange }) {
  return (
    <div className="flex items-start gap-3 py-2">
      <input
        id={id}
        type="checkbox"
        className="mt-1 h-4 w-4 shrink-0"
        checked={actif}
        onChange={(e) => onChange(e.target.checked)}
      />
      <label htmlFor={id} className="text-sm text-gray-700">
        <span className="font-semibold text-gray-900">{titre}</span>
        <span className="block">{texte}</span>
      </label>
    </div>
  );
}

export default function BandeauCookies() {
  const [ouvert, setOuvert] = useState(() => lireConsentement() === null);
  const [detail, setDetail] = useState(false);
  const [mesure, setMesure] = useState(false);
  const [pub, setPub] = useState(false);

  useEffect(() => {
    const rouvrir = () => {
      const c = lireConsentement();
      setMesure(c?.mesure === true);
      setPub(c?.pub === true);
      setDetail(true);
      setOuvert(true);
    };
    window.addEventListener(EVENEMENT_OUVRIR, rouvrir);
    return () => window.removeEventListener(EVENEMENT_OUVRIR, rouvrir);
  }, []);

  if (!ouvert) return null;

  const choisir = (choix) => {
    enregistrer(choix);
    setOuvert(false);
    setDetail(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="bandeau-cookies-titre"
      className="fixed inset-x-0 bottom-0 z-[1000] p-3 sm:p-4"
    >
      <div className="relative mx-auto max-w-3xl rounded-2xl border border-gray-200 bg-white p-4 pr-10 shadow-2xl sm:p-5 sm:pr-12">
        <button
          type="button"
          aria-label="Fermer : continuer sans accepter"
          title="Continuer sans accepter"
          onClick={() => choisir({ mesure: false, pub: false })}
          className="absolute right-2 top-2 rounded-full p-1.5 text-gray-500 hover:bg-gray-100"
        >
          <X className="h-5 w-5" />
        </button>

        <p id="bandeau-cookies-titre" className="font-bold text-gray-900">Vos cookies, votre choix</p>
        <p className="mt-1 text-sm text-gray-700">
          On utilise des cookies pour mesurer l'audience et l'efficacité de nos publicités. Vous choisissez.
          Les cookies nécessaires au site (connexion, paiement) n'ont pas besoin de votre accord.{' '}
          <Link to="/cookies" className="text-primary underline" onClick={() => setOuvert(false)}>
            En savoir plus
          </Link>
        </p>

        {detail && (
          <div className="mt-3 border-t pt-2">
            <Interrupteur
              id="ck-mesure"
              titre="Mesure d'audience"
              texte="Google Analytics et Amplitude : quelles pages sont lues, où le parcours bloque."
              actif={mesure}
              onChange={setMesure}
            />
            <Interrupteur
              id="ck-pub"
              titre="Publicité"
              texte="Pixel Meta (Facebook, Instagram) : savoir si nos publicités amènent des inscriptions."
              actif={pub}
              onChange={setPub}
            />
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={BOUTON} onClick={() => choisir({ mesure: false, pub: false })}>
            Tout refuser
          </button>
          {detail ? (
            <button type="button" className={BOUTON} onClick={() => choisir({ mesure, pub })}>
              Enregistrer mes choix
            </button>
          ) : (
            <button type="button" className={BOUTON} onClick={() => setDetail(true)}>
              Personnaliser
            </button>
          )}
          <button type="button" className={BOUTON} onClick={() => choisir({ mesure: true, pub: true })}>
            Tout accepter
          </button>
        </div>
      </div>
    </div>
  );
}
