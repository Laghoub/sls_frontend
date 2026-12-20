import { PaginatedTableDirective } from '../../../../shared/directives/paginated-table.directive';
import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, forkJoin, Observable } from 'rxjs';

import { HrService } from '../../services/hr.service';

import {
  CompensationPlan,
  SubjectReference,
  Teacher,
  TeacherRate,
  TeacherStatus,
  TeachingAssignment,
} from '../../models/hr.model';

import { SchoolYearService } from '../../../school/school-years/services/school-year.service';
import { ClassGroupService } from '../../../school/class-groups/services/class-group.service';
import { SchoolYear } from '../../../school/school-years/models/school-year.model';
import { ClassGroup } from '../../../school/class-groups/models/class-group.model';
import { AuthService } from '../../../../core/config/auth/services/auth.service';

type AssignmentActionKind = 'edit' | 'end' | 'delete';

interface AssignmentAction {
  kind: AssignmentActionKind;
  target: TeachingAssignment;
}

const schoolDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Algiers',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function schoolToday(): string {
  const parts = schoolDateFormatter.formatToParts(new Date());

  const part = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? '';

  return part('year') + '-' + part('month') + '-' + part('day');
}

function earliestDate(...values: (string | null | undefined)[]): string {
  return values.filter((x): x is string => !!x).sort()[0] ?? '';
}

@Component({
  selector: 'app-teacher-detail',
  standalone: true,
  imports: [PaginatedTableDirective, CommonModule, FormsModule, RouterLink],
  templateUrl: './teacher-detail.component.html',
  styleUrl: './teacher-detail.component.scss',
})
export class TeacherDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(HrService);
  private yearsApi = inject(SchoolYearService);
  private classesApi = inject(ClassGroupService);
  private auth = inject(AuthService);

  id = Number(this.route.snapshot.paramMap.get('id'));

  teacher = signal<Teacher | null>(null);
  subjects = signal<SubjectReference[]>([]);
  assignments = signal<TeachingAssignment[]>([]);
  plans = signal<CompensationPlan[]>([]);
  rates = signal<TeacherRate[]>([]);
  years = signal<SchoolYear[]>([]);
  classes = signal<ClassGroup[]>([]);

  error = signal('');
  success = signal('');

  tab = 'subjects';

  subjectId: number | null = null;

  assign = {
    schoolYearId: null as number | null,
    subjectId: null as number | null,
    classGroupId: null as number | null,
    startDate: schoolToday(),
    endDate: null as string | null,
  };

  plan: any = {
    compensationType: 'MONTHLY',
    schoolYearId: null,
    monthlySalary: null,
    hourlyRate: null,
    fixedPart: null,
    expectedMonthlyHours: null,
    effectiveFrom: new Date().toISOString().slice(0, 10),
    effectiveUntil: null,
  };

  rate: any = {
    schoolYearId: null,
    classGroupId: null,
    subjectId: null,
    workType: 'COURSE',
    hourlyRate: null,
    effectiveFrom: new Date().toISOString().slice(0, 10),
    effectiveUntil: null,
  };

  // Gestion des affectations

  assignmentAction: AssignmentAction | null = null;

  assignmentBusy = signal(false);
  assignmentLoading = signal(false);
  assignmentError = signal('');
  assignmentUncertain = signal(false);
  assignmentNeedsRefresh = signal(false);

  editStartDate = '';
  editEndDate = '';

  private assignmentTrigger: HTMLElement | null = null;

  get canManageAssignments() {
    return this.auth.hasPermission('ENSEIGNANT_AFFECTER');
  }

  get assignmentControlsDisabled() {
    return (
      this.assignmentBusy() ||
      this.assignmentLoading() ||
      this.assignmentNeedsRefresh() ||
      !!this.assignmentAction
    );
  }

  get today() {
    return schoolToday();
  }

  get actionYear() {
    return this.years().find(
      (y) => y.id === this.assignmentAction?.target.schoolYearId,
    );
  }

  get closeMax() {
    return earliestDate(
      this.today,
      this.assignmentAction?.target.endDate,
      this.actionYear?.endDate,
    );
  }

  assignmentStatus(a: TeachingAssignment) {
    if (a.status === 'ENDED') {
      return 'Clôturée';
    }

    if (a.status === 'SUSPENDED') {
      return 'Suspendue';
    }

    if (a.status === 'ACTIVE') {
      if (a.endDate && a.endDate < this.today) {
        return 'Période échue';
      }

      if (a.startDate > this.today) {
        return 'À venir';
      }

      return 'Active';
    }

    return a.status;
  }

  canEditAssignment(a: TeachingAssignment) {
    return this.canManageAssignments && a.status === 'ACTIVE';
  }

  canEndAssignment(a: TeachingAssignment) {
    return (
      this.canManageAssignments &&
      (a.status === 'ACTIVE' || a.status === 'SUSPENDED') &&
      a.startDate <= this.today
    );
  }

  canDeleteAssignment(a: TeachingAssignment) {
    return (
      this.canManageAssignments &&
      (a.status === 'ACTIVE' || a.status === 'SUSPENDED')
    );
  }

  get assignmentValidation() {
    return this.assignmentAction
      ? this.validateAssignmentAction(this.assignmentAction)
      : '';
  }

  get assignmentSubmitDisabled() {
    if (
      !this.assignmentAction ||
      this.assignmentBusy() ||
      this.assignmentUncertain() ||
      !this.canManageAssignments
    ) {
      return true;
    }

    return !!this.validateAssignmentAction(this.assignmentAction);
  }

  // Initialisation

  ngOnInit() {
    forkJoin({
      s: this.api.subjects(),
      y: this.yearsApi.getAll(),
      c: this.classesApi.getAll(),
    }).subscribe((r) => {
      this.subjects.set(r.s);
      this.years.set(r.y);
      this.classes.set(r.c);

      const y = r.y.find((x) => x.currentYear);

      this.assign.schoolYearId = y?.id ?? null;
      this.plan.schoolYearId = y?.id ?? null;
      this.rate.schoolYearId = y?.id ?? null;
    });

    this.load();
  }

  load() {
    forkJoin({
      t: this.api.teacher(this.id),
      a: this.api.assignmentsByTeacher(this.id),
    }).subscribe({
      next: (r) => {
        this.teacher.set(r.t);
        this.assignments.set(r.a);

        this.api.plans(r.t.employeeId).subscribe((v) => this.plans.set(v));

        this.api.rates(this.id).subscribe((v) => this.rates.set(v));
      },

      error: (e) => this.error.set(this.msg(e)),
    });
  }

  // Gestion des matières

  availableSubjects() {
    const ids = new Set(this.teacher()?.subjects.map((s) => s.id) ?? []);

    return this.subjects().filter((s) => !ids.has(s.id));
  }

  addSubject() {
    if (!this.subjectId) {
      return;
    }

    this.api.addSubject(this.id, this.subjectId).subscribe({
      next: () => {
        this.subjectId = null;

        this.success.set('Matière ajoutée.');

        this.load();
      },

      error: (e) => this.error.set(this.msg(e)),
    });
  }

  removeSubject(s: SubjectReference) {
    this.api.removeSubject(this.id, s.id).subscribe({
      next: () => this.load(),

      error: (e) => this.error.set(this.msg(e)),
    });
  }

  status(s: TeacherStatus) {
    this.api.changeTeacherStatus(this.id, s).subscribe({
      next: (t) => this.teacher.set(t),

      error: (e) => this.error.set(this.msg(e)),
    });
  }

  // Création d'une affectation

  createAssignment() {
    if (!this.canManageAssignments || this.assignmentControlsDisabled) {
      return;
    }

    const { schoolYearId, subjectId, classGroupId, startDate, endDate } =
      this.assign;

    this.error.set('');
    this.success.set('');

    if (!schoolYearId || !subjectId || !classGroupId || !startDate) {
      this.error.set(
        'Renseignez l’année, la matière, la classe et la date de début.',
      );

      return;
    }

    const year = this.years().find((y) => y.id === schoolYearId);

    const validation = this.validateDateRange(startDate, endDate || null, year);

    if (validation) {
      this.error.set(validation);
      return;
    }

    if (
      !this.classes().some(
        (c) => c.id === classGroupId && c.schoolYearId === schoolYearId,
      )
    ) {
      this.error.set('Sélectionnez une classe de l’année scolaire choisie.');

      return;
    }

    this.assignmentBusy.set(true);

    this.api
      .createAssignment({
        teacherId: this.id,
        schoolYearId,
        subjectId,
        classGroupId,
        startDate,
        endDate: endDate || null,
      })
      .pipe(finalize(() => this.assignmentBusy.set(false)))
      .subscribe({
        next: (a) => {
          this.mergeAssignment(a);

          this.success.set('Affectation créée.');
        },

        error: (e) => {
          if (e?.status === 0 || e?.status >= 500) {
            this.assignmentNeedsRefresh.set(true);
          }

          this.error.set(this.assignmentMessage(e));
        },
      });
  }

  // Actualisation des affectations

  refreshAssignments() {
    if (
      this.assignmentBusy() ||
      this.assignmentLoading() ||
      this.assignmentAction
    ) {
      return;
    }

    this.assignmentLoading.set(true);
    this.error.set('');

    this.api
      .assignmentsByTeacher(this.id)
      .pipe(finalize(() => this.assignmentLoading.set(false)))
      .subscribe({
        next: (rows) => {
          this.assignments.set(rows);

          this.assignmentNeedsRefresh.set(false);
        },

        error: (e) => this.error.set(this.assignmentMessage(e)),
      });
  }

  private mergeAssignment(a: TeachingAssignment) {
    this.assignments.update((rows) =>
      [...rows.filter((old) => old.id !== a.id), a].sort(
        (x, y) => y.startDate.localeCompare(x.startDate) || y.id - x.id,
      ),
    );
  }

  // Ouvrir la fenêtre de modification, clôture ou suppression

  openAssignmentAction(
    kind: AssignmentActionKind,
    a: TeachingAssignment,
    event?: Event,
  ) {
    if (
      this.assignmentControlsDisabled ||
      !this.assignments().some((row) => row.id === a.id)
    ) {
      return;
    }

    if (
      (kind === 'edit' && !this.canEditAssignment(a)) ||
      (kind === 'end' && !this.canEndAssignment(a)) ||
      (kind === 'delete' && !this.canDeleteAssignment(a))
    ) {
      return;
    }

    this.error.set('');
    this.success.set('');
    this.assignmentError.set('');
    this.assignmentUncertain.set(false);

    this.assignmentTrigger =
      event?.currentTarget instanceof HTMLElement ? event.currentTarget : null;

    this.assignmentAction = {
      kind,
      target: a,
    };

    this.editStartDate = a.startDate;

    this.editEndDate = kind === 'end' ? this.closeMax : (a.endDate ?? '');

    setTimeout(() => {
      document.getElementById('assignment-dialog-initial')?.focus();
    }, 0);
  }

  closeAssignmentAction() {
    if (this.assignmentBusy()) {
      return;
    }

    this.assignmentAction = null;
    this.assignmentError.set('');
    this.assignmentUncertain.set(false);

    const trigger = this.assignmentTrigger;

    this.assignmentTrigger = null;

    setTimeout(() => {
      if (trigger?.isConnected && !trigger.hasAttribute('disabled')) {
        trigger.focus();
      } else {
        document.getElementById('refresh-assignments')?.focus();
      }
    }, 0);
  }

  // Fermeture avec la touche Échap

  @HostListener('document:keydown.escape', ['$event'])
  escapeAssignmentDialog(event: Event): void {
    if (this.assignmentAction && !this.assignmentBusy()) {
      event.preventDefault();
      this.closeAssignmentAction();
    }
  }

  trapAssignmentFocus(event: Event): void {
    if (!(event instanceof KeyboardEvent)) {
      return;
    }

    const dialog = document.getElementById('assignment-dialog');

    if (!dialog) return;

    const items = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled])',
      ),
    );

    if (!items.length) {
      event.preventDefault();
      return;
    }

    if (event.shiftKey && document.activeElement === items[0]) {
      event.preventDefault();
      items[items.length - 1].focus();
    } else if (
      !event.shiftKey &&
      document.activeElement === items[items.length - 1]
    ) {
      event.preventDefault();
      items[0].focus();
    }
  }

  // Validation des dates

  private validateDateRange(
    from: string,
    until: string | null,
    year?: SchoolYear,
  ): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) {
      return 'Renseignez une date de début valide.';
    }

    if (until && (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < from)) {
      return 'La date de fin doit être égale ou postérieure à la date de début.';
    }

    if (
      year &&
      (from < year.startDate ||
        from > year.endDate ||
        (!!until && until > year.endDate))
    ) {
      return 'Les dates doivent appartenir à l’année scolaire sélectionnée.';
    }

    return '';
  }

  private validateAssignmentAction(action: AssignmentAction): string {
    if (action.kind === 'edit') {
      if (!this.canEditAssignment(action.target)) {
        return 'Cette affectation ne peut plus être modifiée.';
      }

      return this.validateDateRange(
        this.editStartDate,
        this.editEndDate || null,
        this.actionYear,
      );
    }

    if (action.kind === 'end') {
      if (!this.canEndAssignment(action.target)) {
        return 'Cette affectation ne peut pas être clôturée aujourd’hui.';
      }

      if (!this.editEndDate) {
        return 'Choisissez le dernier jour de l’affectation.';
      }

      const issue = this.validateDateRange(
        action.target.startDate,
        this.editEndDate,
        this.actionYear,
      );

      if (issue) {
        return issue;
      }

      if (this.editEndDate > this.closeMax) {
        return 'La clôture ne peut pas dépasser aujourd’hui ou la date de fin prévue.';
      }
    }

    if (action.kind === 'delete' && !this.canDeleteAssignment(action.target)) {
      return 'Cette affectation ne peut plus être supprimée.';
    }

    return '';
  }

  clearAssignmentError() {
    if (!this.assignmentUncertain()) {
      this.assignmentError.set('');
    }
  }

  // Confirmation de la modification, clôture ou suppression

  confirmAssignmentAction() {
    const action = this.assignmentAction;

    if (
      !action ||
      this.assignmentBusy() ||
      this.assignmentUncertain() ||
      !this.canManageAssignments
    ) {
      return;
    }

    const issue = this.validateAssignmentAction(action);

    if (issue) {
      this.assignmentError.set(issue);

      return;
    }

    this.assignmentBusy.set(true);
    this.assignmentError.set('');

    const id = action.target.id;

    const request: Observable<TeachingAssignment | void> =
      action.kind === 'edit'
        ? this.api.updateAssignmentDates(id, {
            startDate: this.editStartDate,
            endDate: this.editEndDate || null,
          })
        : action.kind === 'end'
          ? this.api.endAssignment(id, this.editEndDate)
          : this.api.deleteAssignment(id);

    request.pipe(finalize(() => this.assignmentBusy.set(false))).subscribe({
      next: (result) => {
        if (action.kind === 'delete') {
          this.assignments.update((rows) => rows.filter((a) => a.id !== id));

          this.success.set('Affectation supprimée.');
        } else if (result) {
          this.mergeAssignment(result);

          this.success.set(
            action.kind === 'edit'
              ? 'Dates de l’affectation modifiées.'
              : 'Affectation clôturée.',
          );
        } else {
          this.assignmentUncertain.set(true);
          this.assignmentNeedsRefresh.set(true);

          this.assignmentError.set(
            'Le résultat n’a pas été confirmé. Actualisez les affectations.',
          );

          return;
        }

        this.assignmentBusy.set(false);

        this.closeAssignmentAction();
      },

      error: (e) => {
        this.assignmentUncertain.set(
          e?.status === 0 || e?.status === 404 || e?.status >= 500,
        );

        if (this.assignmentUncertain()) {
          this.assignmentNeedsRefresh.set(true);
        }

        this.assignmentError.set(this.assignmentMessage(e));
      },
    });
  }

  reloadAssignmentsAfterError() {
    if (this.assignmentBusy()) {
      return;
    }

    this.closeAssignmentAction();

    this.refreshAssignments();
  }

  private assignmentMessage(e: any) {
    if (e?.status === 0 || e?.status >= 500) {
      return 'Le serveur n’a pas confirmé le résultat. Actualisez les affectations avant toute nouvelle tentative.';
    }

    if (e?.status === 404) {
      return 'Affectation introuvable. Actualisez la liste.';
    }

    if (e?.status === 403) {
      return 'Vous n’êtes pas autorisé à gérer cette affectation.';
    }

    return this.msg(e);
  }

  // Gestion de la rémunération

  createPlan() {
    const t = this.teacher();

    if (!t) {
      return;
    }

    this.api
      .createPlan({
        ...this.plan,
        employeeId: t.employeeId,
      })
      .subscribe({
        next: () => {
          this.success.set('Plan de rémunération créé.');

          this.load();
        },

        error: (e) => this.error.set(this.msg(e)),
      });
  }

  createRate() {
    if (!this.rate.schoolYearId || !this.rate.hourlyRate) {
      return;
    }

    this.api
      .createRate({
        ...this.rate,
        teacherId: this.id,
      })
      .subscribe({
        next: () => {
          this.success.set('Tarif horaire créé.');

          this.load();
        },

        error: (e) => this.error.set(this.msg(e)),
      });
  }

  money(v: number | null) {
    return v == null
      ? '—'
      : new Intl.NumberFormat('fr-FR', {
          style: 'currency',
          currency: 'DZD',
          maximumFractionDigits: 0,
        }).format(v);
  }

  private msg(e: any) {
    return e?.error?.message || e?.error?.detail || 'Une erreur est survenue.';
  }
}
