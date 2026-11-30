import React from 'react';
import { Link } from 'react-router-dom';
import { useSEO } from '../hooks/useSEO';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { GUIDES, guidesDuTerritoire } from '../lib/guides';
import QuestionnaireParent from '../components/QuestionnaireParent';

// 30/11/2026 (PLAN_QUESTIONNAIRE_PARENT, D9) : le questionnaire est intégré en tête,
// et les affirmations non prouvées ont été retirées (« première plateforme »,
// « certifiés, Bac+3 minimum », « connaissent le programme de l'Académie »,
// « toutes les matières », liste de matières sans prof réservable).
// Maillage vers les guides du territoire (11/11/2026, PLAN_PAGES_CHATGPT)
const CLE_ILE = { Guadeloupe: 'guadeloupe', Martinique: 'martinique', Guyane: 'guyane', 'La Réunion': 'reunion' };

const SUBJECTS = [
  'Mathématiques', 'Français', 'Anglais', 'Histoire-Géographie',
  'Physique-Chimie', 'SVT', 'Philosophie', 'Espagnol', 'Informatique',
];

export default function SEOLocalPage({
  title,
  description,
  urlPath,
  heading,
  subheading,
  island,
  subject,
  islandDescription,
  keywords,
  faq,
}) {
  useSEO({
    title,
    description,
    url: urlPath,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'EducationalOrganization',
      name: 'EduKaraib',
      url: 'https://edukaraib.com',
      description,
      areaServed: {
        '@type': 'Place',
        name: island,
      },
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: subject ? `Cours de ${subject} en ${island}` : `Cours particuliers en ${island}`,
        itemListElement: (subject ? [subject] : SUBJECTS).map((s) => ({
          '@type': 'Offer',
          itemOffered: {
            '@type': 'Service',
            name: `Cours de ${s} en ${island}`,
          },
        })),
      },
    },
  });

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Navbar />
      <main className="flex-1">
        {/* Hero */}
        <section className="bg-gradient-to-br from-primary to-secondary py-16 px-4 text-white text-center">
          <div className="max-w-3xl mx-auto">
            <h1 className="text-3xl md:text-5xl font-extrabold mb-4 leading-tight">
              {heading}
            </h1>
            <p className="text-lg md:text-xl opacity-90 mb-8">{subheading}</p>
            <a
              href="#questionnaire"
              className="inline-block bg-white text-primary font-bold px-8 py-3 rounded-full shadow hover:bg-gray-100 transition text-lg"
            >
              Trouver le bon prof en 2 minutes
            </a>
          </div>
        </section>

        {/* Questionnaire du parent (30/11/2026) */}
        <section className="px-4 py-10 bg-white border-b">
          <QuestionnaireParent ile={island} matiere={subject} />
        </section>

        <div className="max-w-4xl mx-auto px-4 py-12 space-y-12">
          {/* Présentation locale */}
          <section>
            <h2 className="text-2xl font-bold text-primary mb-4">
              {subject
                ? `Pourquoi choisir EduKaraib pour les cours de ${subject} en ${island} ?`
                : `Pourquoi choisir EduKaraib pour les cours particuliers en ${island} ?`}
            </h2>
            <div className="prose prose-gray max-w-none text-gray-700 leading-relaxed space-y-4">
              <p>{islandDescription}</p>
              <p>
                EduKaraib met en relation les familles des Antilles, de Guyane et de l&apos;océan
                Indien avec des professeurs particuliers, à domicile ou en visio. Le tarif est fixé
                par le professeur et affiché avant de réserver ; le paiement se fait en ligne, et
                une facture est disponible après chaque paiement.
              </p>
              <p>
                Le programme scolaire est national : il est le même dans les DOM et dans
                l&apos;Hexagone. Précisez la classe et l&apos;échéance (contrôle, brevet blanc, bac blanc)
                dans le questionnaire : on vous propose le professeur qui couvre ce niveau.
              </p>
              <p>
                {subject ? <>Chaque profil indique les matières et les niveaux enseignés en <strong>{subject}</strong>, </> : <>Chaque profil indique les matières et les niveaux enseignés, </>}
                le diplôme déclaré, le tarif et les avis laissés par les familles après un cours.
              </p>
            </div>
          </section>

          {/* Comment ça marche */}
          <section>
            <h2 className="text-2xl font-bold text-primary mb-6">Comment ça marche ?</h2>
            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  step: '1',
                  title: 'Répondez à 5 questions',
                  desc: 'Classe, matière, visio ou domicile, lieu, échéance : on vous propose le prof qui correspond.',
                },
                {
                  step: '2',
                  title: 'Réservez en ligne',
                  desc: 'Choisissez un créneau, payez en toute sécurité par carte ou en 3 fois. Zéro cash, zéro chèque.',
                },
                {
                  step: '3',
                  title: 'Commencez les cours',
                  desc: 'Rejoignez la visio directement depuis votre espace. Le cours démarre, le prof est évalué après.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="bg-white rounded-xl p-6 shadow border text-center"
                >
                  <div className="w-10 h-10 rounded-full bg-primary text-white font-bold flex items-center justify-center mx-auto mb-3 text-lg">
                    {item.step}
                  </div>
                  <h3 className="font-bold text-primary mb-2">{item.title}</h3>
                  <p className="text-sm text-gray-600">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Avantages */}
          <section className="bg-white rounded-xl p-8 shadow border">
            <h2 className="text-2xl font-bold text-primary mb-6">
              Les avantages EduKaraib en {island}
            </h2>
            <ul className="space-y-3 text-gray-700">
              {[
                'Paiement 100% sécurisé par carte bancaire — paiement en 3 fois disponible',
                'Cours en visioconférence depuis chez vous, zéro déplacement',
                'Profils avec diplôme déclaré, niveaux enseignés et avis laissés après un cours',
                'Horaires affichés à votre heure, où que soit le professeur',
                'Facture téléchargeable après chaque paiement',
                'Packs 5h et 10h pour économiser sur les cours réguliers',
                'Une question ? Réponse par WhatsApp ou par e-mail',
              ].map((benefit) => (
                <li key={benefit} className="flex items-start gap-3">
                  <span className="text-green-500 mt-0.5 shrink-0">✓</span>
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* FAQ */}
          {faq?.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold text-primary mb-6">
                Questions fréquentes — {subject || 'Cours particuliers'} en {island}
              </h2>
              <div className="space-y-4">
                {faq.map((item) => (
                  <div key={item.q} className="bg-white rounded-xl p-5 shadow border">
                    <h3 className="font-bold text-gray-800 mb-2">{item.q}</h3>
                    <p className="text-gray-600 text-sm leading-relaxed">{item.a}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Guides du territoire */}
          <section className="mb-10">
            <h2 className="text-xl font-bold text-gray-900 mb-3">Guides pour les familles</h2>
            <ul className="space-y-2">
              {(guidesDuTerritoire(CLE_ILE[island]).length ? guidesDuTerritoire(CLE_ILE[island]) : GUIDES).slice(0, 5).map((g) => (
                <li key={g.slug}><Link to={`/guides/${g.slug}`} className="text-primary hover:underline">{g.titre}</Link></li>
              ))}
            </ul>
          </section>

          {/* CTA final */}
          <section className="bg-gradient-to-br from-primary to-secondary rounded-xl p-8 text-white text-center">
            <h2 className="text-2xl font-bold mb-3">
              Prêt à commencer ?
            </h2>
            <p className="opacity-90 mb-6">
              Tarif affiché avant de réserver, paiement en ligne, cours à domicile ou en visio.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href="#questionnaire"
                className="bg-white text-primary font-bold px-8 py-3 rounded-full hover:bg-gray-100 transition"
              >
                Trouver le bon prof
              </a>
              <Link
                to="/register"
                className="border-2 border-white text-white font-bold px-8 py-3 rounded-full hover:bg-white hover:text-primary transition"
              >
                Créer un compte gratuit
              </Link>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
