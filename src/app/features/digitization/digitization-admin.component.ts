import { AuthService } from '../../core/config/auth/services/auth.service';
import { hasAdministrativePermission, canAccessDigitization } from '../../core/admin-module-access';
import { BulletinAdminComponent } from './bulletin-admin.component';
import { RegularizationComponent } from './regularization.component';
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, Subscription } from 'rxjs';
import { SchoolYearService } from '../school/school-years/services/school-year.service';
import { SchoolYear } from '../school/school-years/models/school-year.model';
import { DigitizationService } from './digitization.service';
import {
  Page, ExternalClass, InternalClass, RosterStudent, StudentCandidate,
  SubjectReference, InternalAssignment, MappingStatus, ImportPreview, ImportEntry, ImportResult
} from './digitization.models';

type Tab = 'importations' | 'classes' | 'eleves' | 'matieres' | 'historique' | 'regularisation' | 'bulletins';
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'importations', label: 'Importer', icon: 'bi bi-file-earmark-arrow-up' },
  { key: 'classes', label: 'Classes', icon: 'bi bi-diagram-3' },
  { key: 'eleves', label: 'Élèves', icon: 'bi bi-people' },
  { key: 'matieres', label: 'Matières & enseignants', icon: 'bi bi-journal-check' },
  { key: 'regularisation', label: 'Régularisation des élèves', icon: 'bi bi-person-check' },
  { key: 'bulletins', label: 'Bulletins et moyennes', icon: 'bi bi-bar-chart-line' },
  { key: 'historique', label: 'Historique', icon: 'bi bi-clock-history' }
];

const emptyPage = <T>(): Page<T> => ({ content: [], totalElements: 0, page: 0, size: 15 });
const STATUS: Record<MappingStatus, { label: string; tone: string }> = {
  CLASS_UNMAPPED: { label: 'Classe non associée', tone: 'neutral' },
  UNLINKED: { label: 'À associer', tone: 'warning' },
  ENROLLMENT_MISMATCH: { label: 'Inscription à vérifier', tone: 'danger' },
  BIRTH_MISMATCH: { label: 'Date à vérifier', tone: 'danger' },
  PROVISIONAL_LINK: { label: 'Lien provisoire', tone: 'info' },
  LINKED: { label: 'Associé', tone: 'good' }
};

@Component({
  selector: 'app-digitization-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RegularizationComponent, BulletinAdminComponent],
  templateUrl: './digitization-admin.component.html',
  styleUrl: './digitization-admin.component.scss'
})
export class DigitizationAdminComponent implements OnInit, OnDestroy {
  private readonly api = inject(DigitizationService);
  private readonly yearsApi = inject(SchoolYearService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private routeSub?: Subscription;
  private alive = true;
  private request = 0;
  private detailRequest = 0;
  private yearsReady = false;
  private pendingReload = false;

  private readonly auth = inject(AuthService);
  canOpen(section: string) { return canAccessDigitization(this.auth, section); }
  get tabs() { return TABS.filter(t => this.canOpen(t.key)); }
  get canImportRoster() { return hasAdministrativePermission(this.auth, 'NUMERISATION_IMPORTER'); }
  get canMapClasses() { return hasAdministrativePermission(this.auth, 'NUMERISATION_CLASSES_GERER'); }
  get canMapStudents() { return hasAdministrativePermission(this.auth, 'NUMERISATION_ELEVES_GERER'); }
  get canMapSubjects() { return hasAdministrativePermission(this.auth, 'NUMERISATION_MATIERES_GERER'); }
  readonly pageSize = 15;
  readonly status = STATUS;
  tab: Tab = 'importations';
  years: SchoolYear[] = [];
  yearId: number | null = null;
  groupId: number | null = null;
  groups: ExternalClass[] = [];
  internalClasses: InternalClass[] = [];
  classDrafts: Record<number, number | null> = {};
  subjectDrafts: Record<number, number | null> = {};
  classSearch = '';
  classFilter = 'all';
  classPage = 0;
  subjectPage = 0;
  historyPage = 0;
  studentPage = 0;
  previewPage = 0;
  students = emptyPage<RosterStudent>();
  history = emptyPage<ImportEntry>();
  subjects: SubjectReference[] = [];
  assignments: InternalAssignment[] = [];
  file: File | null = null;
  fileVersion = 0;
  preview: ImportPreview | null = null;
  importResult: ImportResult | null = null;
  selectedStudent: RosterStudent | null = null;
  candidateQuery = '';
  candidateRows: StudentCandidate[] = [];
  candidatePage = 0;
  candidateId: number | null = null;
  provisionalRows: RosterStudent[] = [];
  provisionalId: number | null = null;
  provisionalPage = 0;
  detailMode: 'associate' | 'reconcile' | null = null;
  detailLoading = false;
  detailError = '';
  loading = true;
  busy = false;
  ready = false;
  error = '';
  success = '';

  get year() { return this.years.find(y => y.id === this.yearId); }
  get group() { return this.groups.find(g => g.id === this.groupId); }
  get disabled() { return this.loading || this.busy || !this.ready; }
  get totalStudents() { return this.groups.reduce((n, g) => n + g.students, 0); }
  get totalIdentifiers() { return this.groups.reduce((n, g) => n + g.official_identifiers, 0); }
  get totalValid() { return this.groups.reduce((n, g) => n + g.valid_associations, 0); }
  get totalAssociated() { return this.groups.reduce((n, g) => n + g.associated, 0); }
  get mappedClasses() { return this.groups.filter(g => g.class_group_id !== null).length; }
  get progress() { return this.percent(this.totalValid, this.totalStudents); }
  get filteredClasses() {
    const q = this.searchKey(this.classSearch);
    return this.groups.filter(g => (
      this.classFilter === 'all'
      || (this.classFilter === 'mapped' && g.class_group_id !== null)
      || (this.classFilter === 'unmapped' && g.class_group_id === null)
    ) && (!q || this.searchKey([g.class_label, g.stream_label, g.official_code, g.internal_class_name].join(' ')).includes(q)));
  }
  get shownClasses() { return this.slice(this.filteredClasses, this.classPage); }
  get shownSubjects() { return this.slice(this.subjects, this.subjectPage); }
  get shownPreview() { return this.slice(this.preview?.classes ?? [], this.previewPage); }
  get shownCandidates() { return this.slice(this.candidateRows, this.candidatePage); }
  get shownProvisional() { return this.slice(this.provisionalRows, this.provisionalPage); }
  get chosenCandidate() { return this.candidateRows.find(c => c.id === this.candidateId); }
  get chosenProvisional() { return this.provisionalRows.find(r => r.id === this.provisionalId); }
  get canImport() { return this.canImportRoster && !this.disabled && !!this.file && this.preview?.schoolYearId === this.yearId; }
  get canConfirmCandidate() {
    const c = this.chosenCandidate;
    return this.canMapStudents && !this.disabled && !this.detailLoading && !!this.selectedStudent && !!c
      && this.selectedStudent.student_id === null && !this.candidateConflict(c);
  }

  async ngOnInit() {
    this.routeSub = this.route.paramMap.subscribe(params => {
      const next = TABS.find(t => t.key === params.get('section'))?.key;
      if (!next || !this.canOpen(next)) { void this.router.navigate(['/access-denied']); return; }
      if (next === this.tab) return;
      this.tab = next;
      this.closeDetail();
      if (this.yearsReady) { if (this.busy) this.pendingReload = true; else void this.reload(); }
    });
    await this.loadYears();
  }

  private async loadYears() {
    this.loading = true;
    this.error = '';
    if (!this.auth.hasRole('ADMIN') && !this.auth.hasPermission('ANNEE_SCOLAIRE_CONSULTER')) { this.loading=false; this.error='Le droit Consulter les années scolaires est nécessaire pour cet écran.'; return; }
    try {
      this.years = (await firstValueFrom(this.yearsApi.getAll())).sort((a, b) => b.startDate.localeCompare(a.startDate));
      if (!this.alive) return;
      this.yearId = this.years.find(y => y.currentYear)?.id ?? this.years[0]?.id ?? null;
      this.yearsReady = true;
      await this.reload();
    } catch (e) {
      if (this.alive) { this.error = this.message(e); this.loading = false; }
    }
  }

  async refresh() {
    if (this.busy || this.loading) return;
    if (!this.yearsReady) await this.loadYears();
    else await this.reload();
  }

  ngOnDestroy() {
    this.alive = false;
    this.request++;
    this.detailRequest++;
    this.routeSub?.unsubscribe();
  }

  async changeYear(id: number | null) {
    if (this.busy || id === this.yearId) return;
    this.yearId = id;
    this.groupId = null;
    this.groups = [];
    this.internalClasses = [];
    this.classSearch = '';
    this.classFilter = 'all';
    this.classPage = this.subjectPage = this.historyPage = this.studentPage = 0;
    this.clearFile();
    this.importResult = null;
    this.success = '';
    this.closeDetail();
    await this.reload();
  }

  async changeGroup(id: number | null) {
    if (this.busy || id === this.groupId) return;
    this.groupId = id;
    this.studentPage = this.subjectPage = 0;
    this.closeDetail();
    await this.reload();
  }

  async openGroup(g: ExternalClass, tab: 'eleves' | 'matieres') {
    if (this.disabled || !this.canOpen(tab)) return;
    this.groupId = g.id;
    this.studentPage = this.subjectPage = 0;
    this.closeDetail();
    if (this.tab === tab) await this.reload();
    else await this.router.navigate(['/numerisation', tab]);
  }

  async reload() {
    if (!this.alive) return;
    const rid = ++this.request;
    this.closeDetail();
    this.loading = true;
    this.ready = false;
    this.error = '';
    const year = this.yearId;
    if (!this.canOpen(this.tab)) { this.loading=false; this.error='Accès non autorisé.'; return; }
    if (year === null) { this.loading = false; return; }
    try {
      const [groups, internal] = await Promise.all([
        firstValueFrom(this.api.classes(year)), firstValueFrom(this.api.internalClasses(year))
      ]);
      if (!this.current(rid)) return;
      this.groups = groups;
      this.internalClasses = internal;
      this.classDrafts = Object.fromEntries(groups.map(g => [g.id, g.class_group_id]));
      this.classPage = this.clamp(this.classPage, this.filteredClasses.length);
      if (this.groupId !== null && !groups.some(g => g.id === this.groupId)) {
        this.groupId = null;
      }
      this.students = emptyPage<RosterStudent>();
      this.subjects = [];
      this.assignments = [];
      this.subjectDrafts = {};
      if (this.tab === 'eleves' && this.groupId !== null) {
        const gid = this.groupId;
        let result = await firstValueFrom(this.api.students(gid, this.studentPage, this.pageSize));
        if (!this.current(rid)) return;
        const page = this.clamp(this.studentPage, result.totalElements);
        if (page !== this.studentPage) {
          this.studentPage = page;
          result = await firstValueFrom(this.api.students(gid, page, this.pageSize));
        }
        if (!this.current(rid)) return;
        this.students = result;
      } else if (this.tab === 'matieres' && this.groupId !== null) {
        const gid = this.groupId;
        const [refs, assignments] = await Promise.all([
          firstValueFrom(this.api.subjects(gid)), firstValueFrom(this.api.assignments(gid))
        ]);
        if (!this.current(rid)) return;
        this.subjects = refs;
        this.assignments = assignments;
        this.subjectDrafts = Object.fromEntries(refs.map(r => [r.id, r.teaching_assignment_id]));
        this.subjectPage = this.clamp(this.subjectPage, refs.length);
      } else if (this.tab === 'historique') {
        let result = await firstValueFrom(this.api.imports(year, this.historyPage, this.pageSize));
        if (!this.current(rid)) return;
        const page = this.clamp(this.historyPage, result.totalElements);
        if (page !== this.historyPage) {
          this.historyPage = page;
          result = await firstValueFrom(this.api.imports(year, page, this.pageSize));
        }
        if (!this.current(rid)) return;
        this.history = result;
      }
      this.ready = true;
    } catch (e) {
      if (this.current(rid)) this.error = this.message(e);
    } finally {
      if (this.current(rid)) this.loading = false;
    }
  }

  private current(rid: number) { return this.alive && rid === this.request; }
  private searchKey(v: string) { return v.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f]/g, '').toLowerCase().trim(); }
  percent(n: number, total: number) { return total ? Math.min(100, Math.round(100 * n / total)) : 0; }
  slice<T>(rows: T[], page: number) { return rows.slice(page * this.pageSize, (page + 1) * this.pageSize); }
  pages(total: number) { return Math.max(1, Math.ceil(total / this.pageSize)); }
  clamp(page: number, total: number) { return Math.max(0, Math.min(this.pages(total) - 1, page)); }
  civilDate(date: string | null) { return date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split('-').reverse().join('/') : date || '—'; }
  fileSize(size: number) { return size >= 1024 * 1024 ? (size / (1024 * 1024)).toFixed(2) + ' Mo' : Math.max(1, Math.round(size / 1024)) + ' Ko'; }
  assignmentLabel(a: InternalAssignment) {
    return a.subject + ' — ' + a.last_name + ' ' + a.first_name + ' (' + this.civilDate(a.start_date) + (a.end_date ? ' → ' + this.civilDate(a.end_date) : '') + (a.status !== 'ACTIVE' ? ' · ' + a.status : '') + ')';
  }
  trackId(_index: number, row: {id: number}) { return row.id; }

  changeLocalPage(kind: 'classes' | 'subjects' | 'preview' | 'candidates' | 'provisional', page: number) {
    if (this.disabled) return;
    if (kind === 'classes') this.classPage = this.clamp(page, this.filteredClasses.length);
    if (kind === 'subjects') this.subjectPage = this.clamp(page, this.subjects.length);
    if (kind === 'preview') this.previewPage = this.clamp(page, this.preview?.classes.length ?? 0);
    if (kind === 'candidates') this.candidatePage = this.clamp(page, this.candidateRows.length);
    if (kind === 'provisional') this.provisionalPage = this.clamp(page, this.provisionalRows.length);
  }
  goPage(kind: 'classes' | 'subjects' | 'preview' | 'candidates' | 'provisional' | 'students' | 'history', page: number) {
    if (kind === 'students' || kind === 'history') void this.changeServerPage(kind, page);
    else this.changeLocalPage(kind, page);
  }
  async changeServerPage(kind: 'students' | 'history', page: number) {
    if (this.disabled) return;
    if (kind === 'students') this.studentPage = this.clamp(page, this.students.totalElements);
    else this.historyPage = this.clamp(page, this.history.totalElements);
    await this.reload();
  }

  chooseFile(event: Event) {if(!this.canImportRoster)return;
    if (!(event.target instanceof HTMLInputElement) || this.disabled) return;
    const next = event.target.files?.[0] ?? null;
    event.target.value = '';
    this.clearFile();
    this.error = '';
    this.success = '';
    this.importResult = null;
    if (!next) return;
    if (!/\.(txt|tsv|xlsx)$/i.test(next.name)) {
      this.error = 'Sélectionnez un fichier TXT, TSV ou XLSX.'; event.target.value = ''; return;
    }
    if (!next.size || next.size > 8 * 1024 * 1024) {
      this.error = 'Le fichier doit contenir des données et ne pas dépasser 8 Mo.'; event.target.value = ''; return;
    }
    this.file = next;
  }

  clearFile() {
    this.file = null;
    this.preview = null;
    this.previewPage = 0;
    this.fileVersion++;
  }

  async analyzeFile() {if(!this.canImportRoster)return;
    if (this.disabled || this.yearId === null || !this.file) return;
    const year = this.yearId, file = this.file, version = this.fileVersion;
    this.busy = true;
    this.preview = null;
    this.previewPage = 0;
    this.error = '';
    this.success = '';
    try {
      const result = await firstValueFrom(this.api.preview(year, file));
      if (this.alive && this.yearId === year && this.fileVersion === version)
        this.preview = result;
    } catch (e) {
      if (this.alive) this.error = this.message(e);
    } finally {
      if (this.alive) { this.busy = false; if (this.pendingReload || this.tab !== 'importations') { this.pendingReload = false; void this.reload(); } }
    }
  }

  async importFile() {
    if (!this.canImport || this.yearId === null || !this.file) return;
    const year = this.yearId, file = this.file;
    if (!window.confirm('Importer les identités de « ' + file.name + ' » pour ' + (this.year?.label ?? '') + ' ? Aucune note ne sera modifiée.')) return;
    await this.mutate(async () => {
      const result = await firstValueFrom(this.api.importRoster(year, file));
      if (!this.alive) return '';
      this.importResult = result;
      this.clearFile();
      return result.duplicate ? 'Ce fichier a déjà été importé. Aucun doublon créé.' : 'Importation terminée.';
    });
  }

  async saveClass(g: ExternalClass, remove = false) {if(!this.canMapClasses)return;
    if (this.disabled) return;
    const chosen = remove ? null : this.classDrafts[g.id];
    if (chosen === undefined || chosen === g.class_group_id || (!remove && chosen === null)) return;
    const label = this.internalClasses.find(c => c.id === chosen)?.name ?? '';
    const prompt = remove
      ? 'Retirer l’association de cette classe officielle ? Les élèves liés restent enregistrés et devront être vérifiés.'
      : 'Associer « ' + g.class_label + ' » à « ' + label + ' » ?';
    if (!window.confirm(prompt)) return;
    await this.mutate(async () => {
      await firstValueFrom(this.api.mapClass(g.id, chosen));
      return remove ? 'Association de classe retirée.' : 'Classe associée.';
    });
  }

  closeDetail() {
    this.detailRequest++;
    this.detailMode = null;
    this.selectedStudent = null;
    this.candidateQuery = '';
    this.candidateRows = [];
    this.candidatePage = 0;
    this.candidateId = null;
    this.provisionalRows = [];
    this.provisionalPage = 0;
    this.provisionalId = null;
    this.detailLoading = false;
    this.detailError = '';
  }

  async openCandidate(r: RosterStudent) {if(!this.canMapStudents)return;
    if (this.disabled || r.class_group_id === null || r.student_id !== null) return;
    this.closeDetail();
    this.selectedStudent = r;
    this.detailMode = 'associate';
    this.focusDetail();
    await this.searchCandidates();
  }

  async searchCandidates() {if(!this.canMapStudents)return;
    if (this.disabled || !this.selectedStudent || this.detailMode !== 'associate') return;
    const token = ++this.detailRequest, id = this.selectedStudent.id;
    this.detailLoading = true;
    this.detailError = '';
    this.candidateRows = [];
    this.candidateId = null;
    this.candidatePage = 0;
    try {
      const rows = await firstValueFrom(this.api.candidates(id, this.candidateQuery));
      if (this.alive && token === this.detailRequest) this.candidateRows = rows;
    } catch (e) {
      if (this.alive && token === this.detailRequest) this.detailError = this.message(e);
    } finally {
      if (this.alive && token === this.detailRequest) this.detailLoading = false;
    }
  }

  candidateConflict(c: StudentCandidate) {
    const r = this.selectedStudent;
    return c.birth_conflict || (!!r?.official_number && !!c.other_official_number && r.official_number !== c.other_official_number);
  }

  async confirmCandidate() {
    const r = this.selectedStudent, c = this.chosenCandidate;
    if (!r || !c || !this.canConfirmCandidate) return;
    if (!window.confirm('Associer définitivement « ' + r.last_name_ar + ' ' + r.first_name_ar + ' » à « ' + c.last_name + ' ' + c.first_name + ' » ? Vérifiez le matricule et la date de naissance.')) return;
    await this.mutate(async () => {
      await firstValueFrom(this.api.associate(r.id, c.id));
      return r.official_number ? 'Élève associé au matricule officiel.' : 'Association provisoire enregistrée.';
    });
  }

  async unlink(r: RosterStudent) {if(!this.canMapStudents)return;
    if (this.disabled || r.student_id === null) return;
    if (!window.confirm('Retirer le lien de « ' + r.last_name_ar + ' ' + r.first_name_ar + ' » pour TOUTES les années scolaires ? Le dossier élève et les matricules sont conservés.')) return;
    await this.mutate(async () => {
      await firstValueFrom(this.api.unlink(r.identity_id));
      return 'Lien interne retiré pour toutes les années.';
    });
  }

  async openReconcile(r: RosterStudent) {if(!this.canMapStudents)return;
    if (this.disabled || !r.official_number) return;
    this.closeDetail();
    this.detailMode = 'reconcile';
    this.selectedStudent = r;
    this.detailLoading = true;
    const token = ++this.detailRequest;
    this.focusDetail();
    try {
      // Only load the full class for this explicit, exceptional reconciliation action.
      const all: RosterStudent[] = [];
      let page = 0, total = 0;
      do {
        const result = await firstValueFrom(this.api.students(r.external_class_id, page, 100));
        if (!this.alive || token !== this.detailRequest) return;
        all.push(...result.content.filter(x => !x.official_number && x.id !== r.id));
        total = result.totalElements;
        page++;
      } while (page * 100 < total);
      if (this.alive && token === this.detailRequest) this.provisionalRows = all;
    } catch (e) {
      if (this.alive && token === this.detailRequest) this.detailError = this.message(e);
    } finally {
      if (this.alive && token === this.detailRequest) this.detailLoading = false;
    }
  }

  provisionalConflict(p: RosterStudent) {
    const r = this.selectedStudent;
    return !!r && ((r.student_id !== null && p.student_id !== null && r.student_id !== p.student_id)
      || (!!r.birth_date && !!p.birth_date && r.birth_date !== p.birth_date));
  }

  async confirmReconcile() {if(!this.canMapStudents)return;
    const r = this.selectedStudent, p = this.chosenProvisional;
    if (this.disabled || this.detailLoading || !r?.official_number || !p || this.provisionalConflict(p)) return;
    if (!window.confirm('Confirmer que ces deux lignes correspondent au même élève ? La ligne provisoire sera regroupée avec le matricule officiel. Aucun dossier élève interne ne sera supprimé.')) return;
    await this.mutate(async () => {
      await firstValueFrom(this.api.reconcile(r.id, p.id));
      return 'Lignes de numérisation rapprochées.';
    });
  }

  private focusDetail() {
    setTimeout(() => {
      if (this.alive && this.detailMode) document.getElementById('digitization-detail')?.focus();
    }, 0);
  }

  async saveSubject(ref: SubjectReference, remove = false) {if(!this.canMapSubjects)return;
    if (this.disabled) return;
    const id = remove ? null : this.subjectDrafts[ref.id];
    if (id === undefined || id === ref.teaching_assignment_id || (!remove && id === null)) return;
    const selected = this.assignments.find(a => a.id === id);
    if (!window.confirm(remove ? 'Retirer cette association de matière ?' : 'Associer la matière « ' + ref.subject_label + ' » à « ' + (selected ? this.assignmentLabel(selected) : '') + ' » ?')) return;
    await this.mutate(async () => {
      await firstValueFrom(this.api.mapSubject(ref.id, id));
      return remove ? 'Association de matière retirée.' : 'Matière et enseignant associés.';
    });
  }

  private async mutate(action: () => Promise<string>) {
    if (this.disabled) return;
    this.busy = true;
    this.error = '';
    this.success = '';
    const originalTab = this.tab;
    try {
      const message = await action();
      if (!this.alive) return;
      this.success = message;
      await this.reload();
    } catch (e) {
      if (!this.alive) return;
      const msg = this.message(e);
      // Do not assume failure or success if the server response was lost.
      const code = (e as {status?: number})?.status;
      if (code === 0 || code === 404 || (code ?? 0) >= 500) {
        this.ready = false;
        this.error = msg + ' Actualisez les données avant toute nouvelle tentative.';
        this.closeDetail();
      } else if (this.tab !== originalTab) {
        await this.reload();
        this.error = msg;
      } else {
        this.error = msg;
        if (this.detailMode) this.detailError = msg;
      }
    } finally {
      if (this.alive) {
        this.busy = false;
        if (this.pendingReload) { this.pendingReload = false; void this.reload(); }
      }
    }
  }

  private message(e: unknown): string {
    const err = e as { status?: number; error?: { message?: string; detail?: string } | string };
    if (err?.status === 403) return 'Vous n’êtes pas autorisé à accéder à cette fonctionnalité.';
    if (err?.status === 401) return 'Votre session a expiré. Reconnectez-vous.';
    if (err?.status === 413) return 'Le fichier dépasse la limite autorisée par le serveur.';
    if (err?.status === 0) return 'Connexion au serveur interrompue.';
    if (err?.status === 404) return 'Ressource introuvable. Vérifiez la version du backend et actualisez.';
    if (err?.error && typeof err.error === 'object') return err.error.message || err.error.detail || 'L’opération a échoué.';
    return 'L’opération a échoué. Vérifiez la connexion au backend.';
  }
}
