import React from 'react';
import { useSEO } from '../hooks/useSEO';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import QuestionnaireParent from '../components/QuestionnaireParent';

// /trouver-un-prof (30/11/2026, PLAN_QUESTIONNAIRE_PARENT § Q1).
// Page sans props (montée par npm test). Destination des pubs, de la presse et
// des liens donnés par les profs : le parent répond à 5 questions et voit le prof.
export default function TrouverUnProf() {
  useSEO({
    title: 'Trouver le bon prof pour votre enfant en 2 minutes — EduKaraib',
    description: 'Classe, matière, visio ou domicile, lieu, échéance : en 2 minutes, le professeur qui correspond à votre enfant, avec son tarif et ses prochains créneaux. Guyane, Antilles, La Réunion, Afrique.',
    url: '/trouver-un-prof',
  });

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Navbar />
      <main className="flex-1 px-4 py-8 md:py-12">
        <QuestionnaireParent />
      </main>
      <Footer />
    </div>
  );
}
