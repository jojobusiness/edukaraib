import SEOLocalPage from '../SEOLocalPage';

export default function CoursMathsGuadeloupe() {
  return (
    <SEOLocalPage
      title="Cours de Maths en Guadeloupe en ligne"
      description="Trouvez un professeur de mathematiques en Guadeloupe. Cours particuliers en visio, paiement sécurisé, tarif affiché avant de réserver. Pack 5h et 10h disponibles."
      urlPath="/cours-maths-guadeloupe"
      heading="Cours de Maths en Guadeloupe"
      subheading="Des professeurs particuliers en visio ou à domicile, le tarif affiché avant de réserver. Paiement sécurisé, en 3 fois possible."
      island="Guadeloupe"
      subject="Mathematiques"
      islandDescription="En Guadeloupe, les mathematiques restent la matiere la plus decisive au brevet et au baccalaureat. Un professeur particulier de maths adapte son enseignement au rythme de votre enfant, que ce soit a Pointe-a-Pitre, Basse-Terre, les Abymes ou dans n'importe quelle commune de l'archipel. EduKaraib vous met en relation avec des professeurs de maths diplomes disponibles en visioconference depuis votre domicile."
      faq={[
        {
          q: 'Combien coute un cours de maths particulier en Guadeloupe ?',
          a: "Le tarif varie selon le niveau et le professeur, generalement entre 20 EUR et 40 EUR de l'heure + 10 EUR de frais de plateforme. Les packs 5h et 10h permettent d'economiser jusqu'a 10% sur le tarif horaire.",
        },
        {
          q: 'Les cours de maths sont-ils adaptes au programme de Guadeloupe ?',
          a: "Le programme est national : il est le même dans les DOM et dans l'Hexagone. Indiquez la classe et l'échéance (contrôle, brevet, bac) dans le questionnaire : on vous propose un professeur qui enseigne à ce niveau.",
        },
        {
          q: 'Mon enfant peut-il avoir des cours de maths en visio en Guadeloupe ?',
          a: "Absolument. EduKaraib integre une salle de visioconference directement dans la plateforme. Il suffit d'un ordinateur ou d'une tablette avec internet.",
        },
        {
          q: 'Comment trouver un prof de maths serieux en Guadeloupe ?',
          a: "Sur EduKaraib, vous pouvez consulter le profil complet de chaque professeur : diplomes, avis laissés par les familles, tarifs. Vous pouvez reserver directement en ligne ; certains professeurs proposent aussi un essai gratuit d'1 h.",
        },
      ]}
    />
  );
}
