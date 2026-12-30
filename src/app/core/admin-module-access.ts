import type { AuthService } from './config/auth/services/auth.service';

/** V60: same scope and effective authorities as the backend. No new role. */
type Access = Pick<AuthService, 'hasRole' | 'hasPermission' | 'currentUser'>;

export function hasAdministrativePermission(auth: Access, ...permissions: readonly string[]): boolean {
  // Preserve the established isolation of personal portals.
  if (auth.hasRole('PARENT') || auth.hasRole('ELEVE') || auth.hasRole('ENSEIGNANT')) return false;
  if (auth.hasRole('ADMIN')) return true;
  const roles = (auth.currentUser()?.roles ?? []).map(r => r.replace(/^ROLE_/, '').toUpperCase());
  if (roles.some(r => r.startsWith('SURVEILLANT')) && !roles.includes('SURVEILLANT_GENERAL')) return false;
  return permissions.some(p => auth.hasPermission(p));
}

export const DIGITIZATION_SECTIONS = {
  importations: ['NUMERISATION_IMPORTER'],
  classes: ['NUMERISATION_CLASSES_CONSULTER', 'NUMERISATION_CLASSES_GERER'],
  eleves: ['NUMERISATION_ELEVES_CONSULTER', 'NUMERISATION_ELEVES_GERER'],
  regularisation: ['NUMERISATION_REGULARISATION_CONSULTER', 'NUMERISATION_REGULARISATION_GERER'],
  matieres: ['NUMERISATION_MATIERES_CONSULTER', 'NUMERISATION_MATIERES_GERER'],
  historique: ['NUMERISATION_HISTORIQUE_CONSULTER', 'NUMERISATION_IMPORTER'],
  notes: ['NUMERISATION_NOTES_CONSULTER', 'NUMERISATION_NOTES_GERER', 'NUMERISATION_NOTES_PUBLIER'],
  bulletins: ['NUMERISATION_BULLETINS_CONSULTER', 'NUMERISATION_BULLETINS_GERER'],
} as const;

export const EXCELLENCE_SECTIONS = {
  campagne: ['EXCELLENCE_CAMPAGNES_CONSULTER', 'EXCELLENCE_CAMPAGNES_GERER', 'EXCELLENCE_CODE_ENQUETE_CONSULTER', 'EXCELLENCE_CODE_ENQUETE_GERER'],
  statistiques: ['EXCELLENCE_STATISTIQUES_CONSULTER'],
  commentaires: ['EXCELLENCE_COMMENTAIRES_CONSULTER'],
  enseignants: ['EXCELLENCE_CLASSEMENT_CONSULTER', 'EXCELLENCE_RESULTATS_PUBLIER'],
  candidats: ['EXCELLENCE_CANDIDATS_CONSULTER', 'EXCELLENCE_CANDIDATS_GERER'],
  codes: ['EXCELLENCE_CODES_VOTE_CONSULTER', 'EXCELLENCE_CODES_VOTE_GERER'],
  participation: ['EXCELLENCE_PARTICIPATION_CONSULTER'],
  votes: ['EXCELLENCE_VOTES_CONSULTER', 'EXCELLENCE_RESULTATS_PUBLIER'],
  publication: ['EXCELLENCE_RESULTATS_PUBLIER'],
  diplomes: ['EXCELLENCE_DIPLOMES_CONSULTER', 'EXCELLENCE_DIPLOMES_EXPORTER', 'EXCELLENCE_RESULTATS_PUBLIER'],
} as const;

function allowedSection(auth: Access, sections: Readonly<Record<string, readonly string[]>>, section: string): boolean {
  return Object.prototype.hasOwnProperty.call(sections, section)
    && hasAdministrativePermission(auth, ...sections[section]);
}

export function canAccessDigitization(auth: Access, section: string): boolean {
  return allowedSection(auth, DIGITIZATION_SECTIONS, section);
}

export function canAccessExcellence(auth: Access, section: string): boolean {
  return allowedSection(auth, EXCELLENCE_SECTIONS, section);
}

/** null for routes outside V60; unknown sections inside V60 are denied. */
export function administrativeRouteAccess(auth: Access, path: string): boolean | null {
  const clean = path.replace(/\/$/, '');
  if (clean === '/numerisation') return Object.keys(DIGITIZATION_SECTIONS).some(s => canAccessDigitization(auth, s));
  if (clean.startsWith('/numerisation/')) return canAccessDigitization(auth, clean.slice('/numerisation/'.length));
  if (clean === '/enquetes-distinctions') return Object.keys(EXCELLENCE_SECTIONS).some(s => canAccessExcellence(auth, s));
  if (clean.startsWith('/enquetes-distinctions/')) return canAccessExcellence(auth, clean.slice('/enquetes-distinctions/'.length));
  if (clean === '/pedagogy/online-quiz-results') return hasAdministrativePermission(auth, 'DEVOIR_EN_LIGNE_RESULTATS_CONSULTER');
  return null;
}

export function canExportSurvey(auth: Access, mode: 'analysis' | 'comments'): boolean {
  return hasAdministrativePermission(auth, 'EXCELLENCE_ENQUETE_EXPORTER')
    && hasAdministrativePermission(auth, mode === 'analysis' ? 'EXCELLENCE_STATISTIQUES_CONSULTER' : 'EXCELLENCE_COMMENTAIRES_CONSULTER');
}
