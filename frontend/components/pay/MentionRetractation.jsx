import React from 'react';
import { Link } from 'react-router-dom';

// Information obligatoire sur le droit de rétractation, au moment de payer
// (art. L. 221-5 et L. 221-25 du Code de la consommation, 26/11/2026).
export default function MentionRetractation({ className = '' }) {
  return (
    <p className={`text-xs text-gray-500 ${className}`}>
      En payant, vous demandez que le cours ait lieu à la date choisie, même avant la fin de votre délai de
      rétractation de 14 jours. Pendant ces 14 jours, tout cours pas encore réalisé vous est remboursé en entier,
      sans justification ; un cours déjà réalisé ne l'est plus.{' '}
      <Link to="/cgu#cgu-4" className="underline">Conditions</Link>
    </p>
  );
}
