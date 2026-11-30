import React from 'react';
import SEOLocalPage from '../SEOLocalPage';

// 30/11/2026 (PLAN_QUESTIONNAIRE_PARENT § Q4) : la cible n° 1 est la mère en Guyane,
// et les maths sont la matière n° 1. Questionnaire intégré par SEOLocalPage.
// Aucune affirmation non vérifiable (pas de « certifiés », pas de « programme de l'Académie »).
export default function CoursMathsGuyane() {
  return (
    <SEOLocalPage
      title="Cours de Maths en Guyane, à domicile ou en visio"
      description="Trouvez un professeur de maths en Guyane : Cayenne, Matoury, Kourou, Saint-Laurent. En 2 minutes, le prof qui correspond à votre enfant, ses prochains créneaux et son tarif."
      urlPath="/cours-maths-guyane"
      heading="Cours de Maths en Guyane"
      subheading="Votre enfant a décroché en maths ce trimestre ? En 2 minutes, on vous propose le prof qui lui correspond, à domicile ou en visio."
      island="Guyane"
      subject="Mathématiques"
      islandDescription="En Guyane, les mathématiques décrochent souvent dès le collège, et le bulletin du premier trimestre le montre. Le plus efficace est de reprendre tôt, avec un professeur régulier, avant le brevet blanc ou le bac blanc. À Cayenne, Rémire, Matoury ou Macouria, des professeurs se déplacent à domicile ; ailleurs, les cours se font en visio, avec les horaires affichés à l'heure de Guyane."
      faq={[
        {
          q: 'Combien coûte un cours de maths particulier en Guyane ?',
          a: "Le tarif est fixé par chaque professeur et affiché avant de réserver, frais EduKaraib de 10 € de l'heure compris. Sur EduKaraib, il va aujourd'hui de 28 € à 50 € de l'heure selon le professeur. Les packs de 5 h et de 10 h reviennent moins cher à l'heure.",
        },
        {
          q: 'Le prof peut-il venir à domicile à Cayenne ou à Matoury ?',
          a: "Oui, si un professeur de votre zone accepte le présentiel. Dans le questionnaire, choisissez « À domicile » puis votre commune : on vous propose seulement les professeurs de votre zone. Sinon, les cours se font en visio.",
        },
        {
          q: 'Les cours suivent-ils le programme de Guyane ?',
          a: "Le programme de mathématiques est national : il est le même en Guyane et dans l'Hexagone. Indiquez la classe et l'échéance (contrôle, brevet blanc, bac blanc) : le professeur prépare les cours en fonction.",
        },
        {
          q: 'Combien de cours faut-il avant le brevet blanc ou le bac blanc ?',
          a: "Avec moins de deux semaines, deux cours par semaine pour reprendre l'essentiel. Avec un mois ou plus, un cours par semaine suffit en général, soit environ cinq cours. Le questionnaire vous donne ce conseil selon votre échéance.",
        },
      ]}
    />
  );
}
