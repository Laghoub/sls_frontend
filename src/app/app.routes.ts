import { Routes } from '@angular/router';
import { administrativeLandingGuard } from './core/guards/administrative-landing.guard';

import { authGuard } from './core/guards/auth.guard';
import { changePasswordGuard } from './core/guards/change-password.guard';
import { dashboardAccessGuard } from './core/guards/dashboard-access.guard';
import { privateRoutePermissionGuard } from './core/guards/private-route-permission.guard';

export const routes: Routes = [
  { path: 'activation-parent', loadComponent: () => import('./features/auth/parent-activation/parent-activation.component').then(m => m.ParentActivationComponent) },
  { path: 'enquete', loadComponent: () => import('./features/excellence/excellence-public.component').then(m => m.ExcellencePublicComponent), data: { mode: 'survey' } },
  { path: 'vote-distinction', loadComponent: () => import('./features/excellence/excellence-public.component').then(m => m.ExcellencePublicComponent), data: { mode: 'vote' } },
  { path: 'resultats-distinctions', loadComponent: () => import('./features/excellence/excellence-public.component').then(m => m.ExcellencePublicComponent), data: { mode: 'results' } },
  { path: 'devoir-informatique', loadComponent: () => import('./features/temporary-quiz/temporary-quiz.component').then(m => m.TemporaryQuizComponent) },
  { path: '', pathMatch: 'full', loadComponent: () => import('./features/website/public-website.component').then(m => m.PublicWebsiteComponent) },
  /*
   * =========================
   * AUTHENTIFICATION
   * =========================
   */


  {
    path: 'activation',
    loadComponent: () => import('./features/auth/activation/activation.component').then(m => m.ActivationComponent),
  },

  {
    path: 'forgot-password',
    loadComponent: () => import('./features/auth/password-reset/password-reset.component').then(m => m.PasswordResetComponent),
  },
  {
    path: 'reset-password',
    loadComponent: () => import('./features/auth/password-reset/password-reset.component').then(m => m.PasswordResetComponent),
  },

  {
    path: 'login',

    loadComponent: () =>
      import('./features/auth/login/login.component').then(
        (m) => m.LoginComponent,
      ),
  },

  {
    path: 'change-password',

    canActivate: [changePasswordGuard],

    loadComponent: () =>
      import('./features/auth/change-password/change-password.component').then(
        (m) => m.ChangePasswordComponent,
      ),
  },

  /*
   * =========================
   * APPLICATION PRIVÉE
   * =========================
   */

  {
    path: '',

    canActivate: [authGuard],
    canActivateChild: [privateRoutePermissionGuard],

    loadComponent: () =>
      import('./layout/main-layout/main-layout.component').then(
        (m) => m.MainLayoutComponent,
      ),

    children: [
      { path: 'numerisation', pathMatch: 'full', canActivate: [administrativeLandingGuard], loadComponent: () => import('./features/digitization/digitization-admin.component').then(m => m.DigitizationAdminComponent) },
      { path: 'numerisation/notes', loadComponent: () => import('./features/digitization/official-grades-admin.component').then(m => m.OfficialGradesAdminComponent) },
      { path: 'numerisation/:section', loadComponent: () => import('./features/digitization/digitization-admin.component').then(m => m.DigitizationAdminComponent) },
      { path: 'enquetes-distinctions', pathMatch: 'full', canActivate: [administrativeLandingGuard], loadComponent: () => import('./features/excellence/excellence-admin.component').then(m => m.ExcellenceAdminComponent) },
      { path: 'enquetes-distinctions/:section', loadComponent: () => import('./features/excellence/excellence-admin.component').then(m => m.ExcellenceAdminComponent) },
      { path: 'pedagogy/online-quiz-results', loadComponent: () => import('./features/temporary-quiz/temporary-quiz-admin.component').then(m => m.TemporaryQuizAdminComponent) },
      { path: 'canteen', loadComponent: () => import('./features/canteen/canteen-admin.component').then(m => m.CanteenAdminComponent) },
      { path: 'pedagogy/lists/students', loadComponent: () => import('./features/pedagogy-lists/pedagogy-lists.component').then(m => m.PedagogyListsComponent) },
      { path: 'pedagogy/lists/teachers', loadComponent: () => import('./features/pedagogy-lists/pedagogy-lists.component').then(m => m.PedagogyTeachersListComponent) },
      { path: 'exam-invigilation', loadComponent: () => import('./features/assessment-planning/exam-invigilation.component').then(m => m.ExamInvigilationComponent) },
      { path: 'assessment-planning', loadComponent: () => import('./features/assessment-planning/assessment-planning-admin.component').then(m => m.AssessmentPlanningAdminComponent) },
      { path: 'assessment-planning/teacher', loadComponent: () => import('./features/assessment-planning/assessment-planning-portal.component').then(m => m.AssessmentPlanningPortalComponent), data: { audience: 'teacher' } },
      { path: 'assessment-planning/parent', loadComponent: () => import('./features/assessment-planning/assessment-planning-portal.component').then(m => m.AssessmentPlanningPortalComponent), data: { audience: 'parent' } },
      { path: 'access-denied', loadComponent: () => import('./features/access-denied/access-denied.component').then(m => m.AccessDeniedComponent) },
      { path: 'website-admin', loadComponent: () => import('./features/website/website-admin.component').then(m => m.WebsiteAdminComponent) },
      /*
       * Dashboard
       */
      {
        path: 'dashboard',

        canActivate: [dashboardAccessGuard],

        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then(
            (m) => m.DashboardComponent,
          ),
      },

      /*
       * =========================
       * MODULE SCHOOL
       * =========================
       *
       * Toutes les routes :
       *
       * /school/school-years
       * /school/cycles
       * /school/levels
       * /school/campuses
       * /school/rooms
       * /school/classes
       * /school/time-slots
       * /school/calendar
       */

      {
        path: 'school',

        loadChildren: () =>
          import('./features/school/school.routes').then(
            (m) => m.SCHOOL_ROUTES,
          ),
      },

      {
        path: 'student',
        loadChildren: () =>
          import('./features/student/student.routes').then(
            (m) => m.STUDENT_ROUTES,
          ),
      },

      {
        path: 'registration',
        loadChildren: () =>
          import('./features/registration/registration.routes').then(
            (m) => m.REGISTRATION_ROUTES,
          ),
      },

      {
        path: 'finance',
        loadChildren: () =>
          import('./features/finance/finance.routes').then(
            (m) => m.FINANCE_ROUTES,
          ),
      },

      {
        path: 'hr',
        loadChildren: () =>
          import('./features/hr/hr.routes').then(
            (m) => m.HR_ROUTES,
          ),
      },

      {
        path: 'timetable',
        loadChildren: () => import('./features/timetable/timetable.routes').then((m) => m.TIMETABLE_ROUTES),
      },

      {
        path: 'attendance',
        loadChildren: () => import('./features/attendance/attendance.routes').then((m) => m.ATTENDANCE_ROUTES),
      },

      {
        path: 'payroll',
        loadChildren: () => import('./features/payroll/payroll.routes').then((m) => m.PAYROLL_ROUTES),
      },

      {
        path: 'my-space',
        loadChildren: () => import('./features/employee-portal/employee-portal.routes').then((m) => m.EMPLOYEE_PORTAL_ROUTES),
      },

      {
        path: 'transport',
        loadChildren: () => import('./features/transport/transport.routes').then((m) => m.TRANSPORT_ROUTES),
      },

      {
        path: 'audit',
        loadComponent: () => import('./features/audit/audit.component').then(m => m.AuditComponent),
      },

      {
        path: 'access-management',
        loadComponent: () => import('./features/access-management/access-management.component').then(m => m.AccessManagementComponent),
      },

      { path: 'grade-statistics', loadComponent: () => import('./features/term-evaluations/grade-statistics.component').then(m => m.GradeStatisticsComponent) },
      {
        path: 'term-evaluations/statistics',
        loadComponent: () => import('./features/term-evaluations/evaluation-statistics.component').then(m => m.EvaluationStatisticsComponent),
      },
      {
        path: 'term-evaluations',
        loadComponent: () => import('./features/term-evaluations/term-evaluations.component').then(m => m.TermEvaluationsComponent),
      },
      {path:'appointments-admin',loadComponent:()=>import('./features/appointments/admin-appointments.component').then(m=>m.AdminAppointmentsComponent)},
      {
        path: 'parent-space',
        loadComponent: () => import('./features/parent-portal/parent-portal.component').then(m => m.ParentPortalComponent),
      },
      {
        path: 'student-space',
        loadComponent: () => import('./features/student-portal/student-portal.component').then(m => m.StudentPortalComponent),
      },

      /*
       * Route par défaut
       */

    ],
  },

  /*
   * =========================
   * ROUTE INCONNUE
   * =========================
   */

  {
    path: '**',
    redirectTo: '',
  },
];
