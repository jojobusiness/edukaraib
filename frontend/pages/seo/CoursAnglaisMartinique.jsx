import SEOLocalPage from '../SEOLocalPage';

export default function CoursAnglaisMartinique() {
  return (
    <SEOLocalPage
      title="Cours d'Anglais en Martinique en ligne"
      description="Trouvez un professeur d'anglais en Martinique. Cours particuliers en visio, paiement sécurisé, tarif affiché avant de réserver. Pack 5h et 10h disponibles."
      urlPath="/cours-anglais-martinique"
      heading="Cours d'Anglais en Martinique"
      subheading="Des professeurs particuliers en visio ou à domicile, le tarif affiché avant de réserver. Paiement sécurisé, en 3 fois possible."
      island="Martinique"
      subject="Anglais"
      islandDescription="L'anglais est une matiere cle au brevet et au baccalaureat en Martinique. La maitrise de l'anglais ouvre aussi des portes pour les etudes a l'etranger et les carrieres dans le tourisme ou le commerce international. EduKaraib met en relation les familles martiniquaises avec des professeurs d'anglais diplomes, disponibles en visioconference depuis Fort-de-France, Le Lamentin ou n'importe quelle commune de l'ile."
      faq={[
        {
          q: "Combien coute un cours d'anglais particulier en Martinique ?",
          a: "Le tarif varie selon le niveau et le professeur, generalement entre 20 EUR et 40 EUR de l'heure + 10 EUR de frais de plateforme. Les packs 5h et 10h permettent d'economiser jusqu'a 10% sur le tarif horaire.",
        },
        {
          q: "Les cours d'anglais sont-ils adaptes au programme martiniquais ?",
          a: "Le programme est national : il est le même dans les DOM et dans l'Hexagone. Indiquez la classe et l'échéance (contrôle, brevet, bac) dans le questionnaire : on vous propose un professeur qui enseigne à ce niveau.",
        },
        {
          q: "Mon enfant peut-il avoir des cours d'anglais en visio en Martinique ?",
          a: "Absolument. EduKaraib integre une salle de visioconference directement dans la plateforme. Les cours se font depuis chez vous, sans deplacement.",
        },
        {
          q: "Puis-je trouver un professeur d'anglais natif en Martinique ?",
          a: "Certains de nos professeurs sont anglophones natifs ou ont vecu dans des pays anglophones. Consultez les profils avec la mention 'Anglais' dans leurs matieres pour trouver le profil qui correspond a vos besoins.",
        },
      ]}
    />
  );
}
