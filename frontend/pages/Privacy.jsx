import React from 'react';
import { Link } from 'react-router-dom';
import { useSEO } from '../hooks/useSEO';
import { ouvrirGestionCookies } from '../lib/consentement';

const SECTIONS = [
  {
    id: 'collecte',
    titre: '1. Données collectées',
    contenu: (
      <>
        <p>Lors de votre inscription et utilisation d'EduKaraib, nous collectons :</p>
        <ul>
          <li><strong>Données d'identité</strong> : nom, prénom, adresse email.</li>
          <li><strong>Données de profil</strong> : ville, numéro de téléphone (optionnel), photo de profil (optionnelle).</li>
          <li><strong>Données pédagogiques</strong> : matières, niveau, créneaux de disponibilité (pour les professeurs).</li>
          <li>
            <strong>Questionnaire « Trouver le bon prof »</strong> (sans compte) : classe, matière, visio ou domicile,
            lieu, échéance, et le contact que vous choisissez de laisser (prénom, e-mail ou WhatsApp). Aucun nom ni
            établissement de l'enfant n'est demandé. Ces données servent à vous proposer un professeur et à vous
            recontacter pour cette demande ; elles sont <strong>conservées 12 mois</strong>, puis supprimées. Les
            offres d'EduKaraib ne vous sont envoyées que si vous avez coché la case prévue.
          </li>
          <li><strong>Données de paiement</strong> : traitées exclusivement par Stripe — EduKaraib ne stocke aucun numéro de carte bancaire.</li>
          <li><strong>Données de navigation</strong> : logs techniques anonymisés (pages visitées, erreurs) à des fins de maintenance. Avec votre accord seulement : mesure d'audience et de nos publicités (voir section 6).</li>
        </ul>
      </>
    ),
  },
  {
    id: 'finalites',
    titre: '2. Finalités du traitement',
    contenu: (
      <>
        <p>Vos données sont utilisées exclusivement pour :</p>
        <ul>
          <li>Créer et gérer votre compte utilisateur.</li>
          <li>Mettre en relation élèves et professeurs.</li>
          <li>Traiter les réservations et paiements de cours.</li>
          <li>Envoyer des notifications liées à votre activité (confirmation de cours, rappels, virements).</li>
          <li>Améliorer la qualité et la fiabilité de la plateforme.</li>
          <li>
            Vérifier qu'une demande de mise en relation adressée à un professeur reçoit bien une réponse.
            L'équipe est alertée qu'une demande a été envoyée (qui, quel professeur, quand), <strong>jamais
            de son contenu</strong> : vos messages sont couverts par le secret des correspondances et ne
            sont pas lus. Un message que vous signalez vous-même, via le lien « Signaler », est la seule
            exception.
          </li>
        </ul>
        <p className="mt-3">
          Vos données ne sont jamais vendues. Elles ne servent à mesurer l'efficacité de nos publicités que si vous
          l'acceptez dans le bandeau cookies (section 6).
        </p>
        <p className="mt-3">
          <strong>Bases légales</strong> : l'exécution du contrat (compte, mise en relation, réservations,
          paiements), nos obligations légales (comptabilité), notre intérêt légitime (sécurité du site, suivi des
          demandes restées sans réponse) et votre consentement (cookies de mesure d'audience et de publicité).
        </p>
      </>
    ),
  },
  {
    id: 'conservation',
    titre: '3. Durée de conservation',
    contenu: (
      <p>
        Les <strong>conversations</strong> sont conservées <strong>12 mois après le dernier message</strong>,
        puis supprimées automatiquement avec leurs pièces jointes — sauf celles qui font l'objet d'un
        signalement ou d'un litige, gardées le temps du traitement. Cette durée permet de produire un échange
        en cas de harcèlement, de menace ou d'arnaque ; c'est aussi pourquoi « masquer » une discussion la
        retire de votre liste sans l'effacer pour votre correspondant.
        <br /><br />
        Nous enregistrons si nos e-mails vous sont bien remis et si vous cliquez sur leurs liens, pour vérifier
        qu'ils vous parviennent. Nous ne mesurons pas leur ouverture. Les visites du site sont comptées de façon
        anonyme, sans cookie ni identifiant.
        <br /><br />
        Quand vous ouvrez une conversation, votre interlocuteur voit que son message a été lu (« Vu »).
        Cette information reste dans la conversation : EduKaraib n'en tire aucune statistique.
        <br /><br />
        Vos autres données sont conservées pendant toute la durée d'activité de votre compte, puis supprimées
        dans un délai de <strong>3 mois</strong> après sa fermeture, sauf obligation légale contraire
        (ex : données comptables conservées 10 ans conformément au Code de commerce).
      </p>
    ),
  },
  {
    id: 'partage',
    titre: '4. Partage des données',
    contenu: (
      <>
        <p>Vos données peuvent être partagées avec les sous-traitants suivants, dans le strict cadre de nos services :</p>
        <ul>
          <li><strong>Stripe</strong> — traitement des paiements (certifié PCI-DSS).</li>
          <li><strong>Firebase / Google</strong> — hébergement de la base de données et authentification.</li>
          <li><strong>Resend</strong> — envoi d'emails transactionnels.</li>
          <li><strong>Vercel</strong> — hébergement de l'application et mesure de fréquentation sans cookie.</li>
          <li><strong>Sentry</strong> — détection des erreurs techniques (sans enregistrement de votre écran).</li>
          <li><strong>Google Analytics, Amplitude</strong> — mesure d'audience, <strong>seulement avec votre accord</strong>.</li>
          <li><strong>Meta</strong> — mesure de nos publicités, <strong>seulement avec votre accord</strong>.</li>
        </ul>
        <p className="mt-3">
          Certains de ces prestataires sont américains. Les transferts hors de l'Union européenne reposent sur le
          cadre de protection des données UE–États-Unis ou sur les clauses contractuelles types de la Commission
          européenne.
        </p>
        <p className="mt-3">
          Ces prestataires sont contractuellement tenus de respecter la confidentialité de vos données
          et ne peuvent les utiliser à d'autres fins.
        </p>
      </>
    ),
  },
  {
    id: 'droits',
    titre: '5. Vos droits',
    contenu: (
      <>
        <p>Conformément au RGPD (Règlement UE 2016/679), vous disposez des droits suivants :</p>
        <ul>
          <li><strong>Accès</strong> : obtenir une copie de vos données personnelles.</li>
          <li><strong>Rectification</strong> : corriger des informations inexactes.</li>
          <li><strong>Effacement</strong> : demander la suppression de votre compte et de vos données.</li>
          <li><strong>Portabilité</strong> : recevoir vos données dans un format structuré.</li>
          <li><strong>Opposition</strong> : vous opposer à certains traitements.</li>
        </ul>
        <p className="mt-3">
          Pour exercer ces droits, contactez-nous à{' '}
          <a href="mailto:contact@edukaraib.com" className="text-sky-600 underline">
            contact@edukaraib.com
          </a>
          . Vous pouvez également supprimer votre compte directement depuis vos paramètres de profil.
        </p>
        <p className="mt-2">
          En cas de réclamation non résolue, vous pouvez saisir la{' '}
          <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer" className="text-sky-600 underline">
            CNIL
          </a>
          .
        </p>
      </>
    ),
  },
  {
    id: 'cookies',
    titre: '6. Cookies et traceurs',
    contenu: (
      <div className="space-y-3">
        <p>
          <strong>Aucun cookie de mesure ou de publicité n'est déposé sans votre accord.</strong> À votre première
          visite, un bandeau vous propose de tout accepter, de tout refuser ou de choisir. Votre accord est gardé
          13 mois au plus, un refus 6 mois.
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong>Sans accord</strong> : connexion (Firebase), paiement (Stripe), détection des erreurs (Sentry), compteur de visites anonyme.</li>
          <li><strong>Mesure d'audience, si vous l'acceptez</strong> : Google Analytics (Google Ireland Ltd), Amplitude.</li>
          <li><strong>Publicité, si vous l'acceptez</strong> : pixel Meta (Meta Platforms Ireland Ltd).</li>
        </ul>
        <p>
          Le détail (durées, transferts) est dans notre{' '}
          <Link to="/cookies" className="text-sky-600 underline">politique cookies</Link>. Vous pouvez changer
          d'avis à tout moment :{' '}
          <button type="button" onClick={ouvrirGestionCookies} className="text-sky-600 underline">
            Gérer mes cookies
          </button>.
        </p>
      </div>
    ),
  },
  {
    id: 'mineurs',
    titre: '7. Élèves mineurs',
    contenu: (
      <p>
        Beaucoup d'élèves sont mineurs. Un élève de moins de 15 ans ne crée son compte qu'avec l'accord d'un de
        ses parents, et c'est en général le parent qui réserve et qui paie. Nous ne collectons sur un élève que
        ce qui sert à ses cours (nom, niveau, matières). Un parent peut demander l'accès à ces données ou leur suppression à{' '}
        <a href="mailto:contact@edukaraib.com" className="text-sky-600 underline">contact@edukaraib.com</a>.
      </p>
    ),
  },
  {
    id: 'securite',
    titre: '8. Sécurité',
    contenu: (
      <p>
        Nous mettons en œuvre des mesures techniques adaptées : communications chiffrées (HTTPS/TLS),
        authentification sécurisée via Firebase Auth, accès aux données restreint au personnel autorisé.
        Les données de paiement ne transitent jamais par nos serveurs — elles sont traitées directement
        par Stripe.
      </p>
    ),
  },
  {
    id: 'contact',
    titre: '9. Contact & responsable du traitement',
    contenu: (
      <>
        <p>
          Le responsable du traitement est <strong>Jojo Empire</strong> (EduKaraib),
          micro-entreprise immatriculée sous le SIRET <strong>105 341 036 00017</strong> (APE 6202A).
        </p>
        <p className="mt-2">
          Pour toute question relative à vos données personnelles, contactez-nous à{' '}
          <a href="mailto:contact@edukaraib.com" className="text-sky-600 underline">
            contact@edukaraib.com
          </a>.
        </p>
      </>
    ),
  },
];

export default function Privacy() {
  useSEO({
    title: 'Politique de Confidentialité — EduKaraib',
    description: 'Politique de confidentialité et gestion des données personnelles sur EduKaraib. RGPD, droits des utilisateurs, données collectées.',
    url: '/privacy',
  });

  return (
    <main className="min-h-screen bg-white">

      {/* Hero */}
      <section className="bg-gradient-to-br from-sky-50 to-white border-b">
        <div className="max-w-5xl mx-auto px-4 py-12">
          <p className="text-sm font-semibold text-sky-500 uppercase tracking-widest mb-2">Données & vie privée</p>
          <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 mb-3">
            Politique de Confidentialité
          </h1>
          <p className="text-gray-500">
            Dernière mise à jour : 30 novembre 2026
          </p>
          <div className="mt-4 inline-flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium px-4 py-2 rounded-full">
            <span>🛡️</span>
            <span>Conforme au RGPD — aucune donnée vendue à des tiers</span>
          </div>
        </div>
      </section>

      {/* Content + TOC */}
      <section className="max-w-5xl mx-auto px-4 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">

          {/* Sidebar TOC */}
          <aside className="lg:col-span-3">
            <div className="lg:sticky lg:top-6 rounded-2xl border bg-gray-50 p-5">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Sommaire</p>
              <ol className="space-y-2">
                {SECTIONS.map((s) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="text-sm text-gray-600 hover:text-sky-600 transition block py-0.5"
                    >
                      {s.titre}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </aside>

          {/* Article */}
          <article className="lg:col-span-9 prose prose-gray prose-sm max-w-none
            prose-h2:text-xl prose-h2:font-bold prose-h2:text-gray-900 prose-h2:mt-10 prose-h2:mb-3
            prose-p:text-gray-600 prose-p:leading-relaxed
            prose-ul:text-gray-600 prose-li:my-1
            prose-a:text-sky-600 prose-a:no-underline hover:prose-a:underline">
            {SECTIONS.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-20">
                <h2>{s.titre}</h2>
                {s.contenu}
              </section>
            ))}

            <hr className="my-10" />
            <p className="text-sm text-gray-400">
              Cette politique peut être mise à jour ponctuellement. En cas de modification substantielle,
              les utilisateurs en seront informés par email ou notification sur la plateforme.
            </p>
            <p className="text-sm mt-3">
              <Link to="/cgu" className="text-sky-600 hover:underline">
                Consulter nos Conditions Générales d'Utilisation →
              </Link>
            </p>
          </article>
        </div>
      </section>
    </main>
  );
}