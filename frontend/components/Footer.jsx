import { Link } from 'react-router-dom';
import { ouvrirGestionCookies } from '../lib/consentement';

export default function Footer() {
  return (
    <footer className="bg-gray-100 border-t py-8 mt-12 text-sm text-gray-600">
      <div className="max-w-5xl mx-auto px-4">
        {/* Liens SEO locaux */}
        <div className="mb-4">
          <p className="font-semibold text-gray-700 mb-3 text-center">Cours particuliers par région</p>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
            <Link to="/cours-particuliers-martinique" className="hover:text-primary hover:underline">Cours particuliers Martinique</Link>
            <Link to="/cours-particuliers-guadeloupe" className="hover:text-primary hover:underline">Cours particuliers Guadeloupe</Link>
            <Link to="/cours-particuliers-guyane" className="hover:text-primary hover:underline">Cours particuliers Guyane</Link>
            <Link to="/cours-maths-guyane" className="hover:text-primary hover:underline">Cours de Maths Guyane</Link>
            <Link to="/cours-maths-martinique" className="hover:text-primary hover:underline">Cours de Maths Martinique</Link>
            <Link to="/cours-maths-guadeloupe" className="hover:text-primary hover:underline">Cours de Maths Guadeloupe</Link>
            <Link to="/cours-anglais-martinique" className="hover:text-primary hover:underline">Cours d'Anglais Martinique</Link>
            <Link to="/cours-anglais-guadeloupe" className="hover:text-primary hover:underline">Cours d'Anglais Guadeloupe</Link>
            <Link to="/cours-francais-guyane" className="hover:text-primary hover:underline">Cours de Français Guyane</Link>
          </div>
        </div>
        <div className="mb-6">
          <p className="font-semibold text-gray-700 mb-3 text-center">Cours par matière</p>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
            <Link to="/trouver-un-prof" className="hover:text-primary hover:underline font-semibold">Trouver le bon prof en 2 minutes</Link>
            <Link to="/cours-maths" className="hover:text-primary hover:underline">Cours de Maths</Link>
            <Link to="/cours-anglais" className="hover:text-primary hover:underline">Cours d'Anglais</Link>
            <Link to="/cours-francais" className="hover:text-primary hover:underline">Cours de Français</Link>
            <Link to="/rentree" className="hover:text-primary hover:underline">Soutien scolaire rentrée 2026</Link>
            <Link to="/bac" className="hover:text-primary hover:underline">Soutien Bac 2026</Link>
          </div>
        </div>

        <div className="border-t pt-4 text-center">
          <p>© {new Date().getFullYear()} EduKaraib — Tous droits réservés</p>
          <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-2">
            <Link to="/blog" className="hover:underline">Blog</Link>
            <Link to="/guides" className="hover:underline">Guides</Link>
            <Link to="/about" className="hover:underline">À propos</Link>
            <Link to="/contact" className="hover:underline">Contact</Link>
            <Link to="/faq" className="hover:underline">FAQ</Link>
            <Link to="/methode" className="hover:underline">Méthode de révision</Link>
            <Link to="/cgu" className="hover:underline">Conditions</Link>
            <Link to="/privacy" className="hover:underline">Confidentialité</Link>
            <Link to="/mentions-legales" className="hover:underline">Mentions légales</Link>
            <Link to="/cookies" className="hover:underline">Cookies</Link>
            <button type="button" onClick={ouvrirGestionCookies} className="hover:underline">Gérer mes cookies</button>
          </div>
        </div>
      </div>
    </footer>
  );
}
