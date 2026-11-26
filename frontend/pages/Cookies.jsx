import React from 'react';
import { Link } from 'react-router-dom';
import { useSEO } from '../hooks/useSEO';
import { ouvrirGestionCookies } from '../lib/consentement';

// Politique cookies (26/11/2026, PLAN_CONFORMITE_COOKIES_LEGAL).
// Si un outil est ajouté au site (ex. balise Google Ads), l'ajouter ICI et dans
// lib/traceurs.js, derrière le consentement.

const AVEC_ACCORD = [
  {
    outil: 'Google Analytics 4',
    editeur: 'Google Ireland Ltd (groupe Google LLC, États-Unis)',
    categorie: "Mesure d'audience",
    finalite: 'Compter les visites, savoir quelles pages sont lues et d’où viennent les visiteurs.',
    duree: 'Cookies _ga et _ga_* : 13 mois au plus',
    transfert: 'Oui, États-Unis : cadre de protection des données UE–États-Unis',
  },
  {
    outil: 'Amplitude',
    editeur: 'Amplitude Inc. (États-Unis), données hébergées dans l’Union européenne',
    categorie: "Mesure d'audience",
    finalite: 'Comprendre le parcours sur le site (inscription, réservation) pour l’améliorer.',
    duree: 'Cookies et stockage AMP_* : 13 mois au plus',
    transfert: 'Possible vers les États-Unis : cadre UE–États-Unis',
  },
  {
    outil: 'Pixel Meta',
    editeur: 'Meta Platforms Ireland Ltd (groupe Meta Platforms Inc., États-Unis)',
    categorie: 'Publicité',
    finalite: 'Savoir si nos publicités Facebook et Instagram amènent des inscriptions et des réservations. Si vous acceptez, un paiement réussi est aussi signalé à Meta depuis notre serveur (adresse e-mail chiffrée, montant).',
    duree: 'Cookies _fbp et _fbc : 90 jours',
    transfert: 'Oui, États-Unis : cadre UE–États-Unis',
  },
];

const SANS_ACCORD = [
  ['Connexion (Firebase Authentication, Google)', 'Garder votre session ouverte quand vous êtes connecté.'],
  ['Paiement (Stripe)', 'Payer en sécurité et lutter contre la fraude, sur la page de paiement.'],
  ['Suivi des erreurs (Sentry)', 'Être prévenu quand une page plante. Aucun enregistrement de votre écran ni de vos saisies.'],
  ['Compteur de visites EduKaraib', 'Compter les pages vues, de façon anonyme : sans cookie ni identifiant.'],
  ['Vercel Web Analytics', 'Mesurer la vitesse et la fréquentation du site, sans cookie.'],
  ['Préférences et parcours', 'Retenir votre choix de cookies, la page où vous étiez, un code partenaire reçu par lien, et le lien par lequel vous êtes arrivé (gardé 90 jours dans votre navigateur, utilisé seulement si vous créez un compte, pour nos statistiques internes).'],
];

export default function Cookies() {
  useSEO({
    title: 'Politique cookies — EduKaraib',
    description: 'Cookies utilisés sur EduKaraib, à quoi ils servent, combien de temps ils durent et comment changer votre choix.',
    url: '/cookies',
  });

  return (
    <main className="min-h-screen bg-white">
      <section className="bg-gradient-to-br from-sky-50 to-white border-b">
        <div className="max-w-4xl mx-auto px-4 py-12">
          <p className="text-sm font-semibold text-sky-500 uppercase tracking-widest mb-2">Données & vie privée</p>
          <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 mb-3">Politique cookies</h1>
          <p className="text-gray-600">
            Aucun cookie de mesure ou de publicité n'est déposé sans votre accord. Vous pouvez changer d'avis à tout
            moment : retirer votre accord est aussi simple que le donner.
          </p>
          <button
            type="button"
            onClick={ouvrirGestionCookies}
            className="mt-5 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90"
          >
            Gérer mes cookies
          </button>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-4 py-10 space-y-10 text-sm text-gray-700">
        <div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">1. Ce qui demande votre accord</h2>
          <p className="mb-4">
            Ces outils ne se chargent qu'après un clic sur « Tout accepter » ou après les avoir cochés dans
            « Personnaliser ». Votre accord est gardé 13 mois au plus, un refus 6 mois ; ensuite, on vous redemande.
          </p>
          <div className="overflow-x-auto rounded-xl border">
            <table className="min-w-full text-left">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">Outil et éditeur</th>
                  <th className="px-3 py-2">À quoi il sert</th>
                  <th className="px-3 py-2">Durée</th>
                  <th className="px-3 py-2">Transfert hors UE</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {AVEC_ACCORD.map((l) => (
                  <tr key={l.outil} className="align-top">
                    <td className="px-3 py-3">
                      <span className="font-semibold text-gray-900">{l.outil}</span>
                      <span className="block text-xs text-gray-500">{l.categorie}</span>
                      <span className="block text-xs text-gray-500">{l.editeur}</span>
                    </td>
                    <td className="px-3 py-3">{l.finalite}</td>
                    <td className="px-3 py-3">{l.duree}</td>
                    <td className="px-3 py-3">{l.transfert}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">2. Ce qui fonctionne sans votre accord</h2>
          <p className="mb-3">
            Ces éléments sont nécessaires au service que vous demandez, ou ne vous suivent pas. La loi ne demande
            pas d'accord pour eux.
          </p>
          <ul className="space-y-2">
            {SANS_ACCORD.map(([t, d]) => (
              <li key={t}><strong className="text-gray-900">{t}</strong> : {d}</li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">3. Changer votre choix</h2>
          <p>
            Le lien « Gérer mes cookies », en bas des pages et ci-dessus, rouvre le choix. Si vous retirez un accord,
            les cookies concernés sont effacés et la page se recharge sans ces outils. Vous pouvez aussi bloquer les
            cookies dans les réglages de votre navigateur.
          </p>
        </div>

        <div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">4. Vos droits</h2>
          <p>
            Le reste du traitement de vos données est décrit dans notre{' '}
            <Link to="/privacy" className="text-sky-600 underline">politique de confidentialité</Link>. Pour toute
            question : <a href="mailto:contact@edukaraib.com" className="text-sky-600 underline">contact@edukaraib.com</a>.
            Vous pouvez aussi saisir la{' '}
            <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer" className="text-sky-600 underline">CNIL</a>.
          </p>
        </div>
      </section>
    </main>
  );
}
