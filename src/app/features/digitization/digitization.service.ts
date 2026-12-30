import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_CONFIG } from '../../core/api.config';
import {
  Page, ExternalClass, InternalClass, RosterStudent, StudentCandidate,
  SubjectReference, InternalAssignment, ImportPreview, ImportEntry, ImportResult
} from './digitization.models';

@Injectable({ providedIn: 'root' })
export class DigitizationService {
  private readonly http = inject(HttpClient);
  private readonly base = API_CONFIG.baseUrl + '/digitization/admin';

  private form(file: File): FormData {
    const body = new FormData();
    body.append('file', file, file.name);
    return body;
  }
  private page(page: number, size: number): HttpParams {
    return new HttpParams().set('page', String(page)).set('size', String(size));
  }

  preview(year: number, file: File) {
    return this.http.post<ImportPreview>(this.base + '/years/' + year + '/preview', this.form(file));
  }
  importRoster(year: number, file: File) {
    return this.http.post<ImportResult>(this.base + '/years/' + year + '/imports', this.form(file));
  }
  imports(year: number, page = 0, size = 15) {
    return this.http.get<Page<ImportEntry>>(this.base + '/years/' + year + '/imports', { params: this.page(page, size) });
  }
  classes(year: number) {
    return this.http.get<ExternalClass[]>(this.base + '/years/' + year + '/classes');
  }
  internalClasses(year: number) {
    return this.http.get<InternalClass[]>(this.base + '/years/' + year + '/internal-classes');
  }
  mapClass(id: number, classGroupId: number | null) {
    return this.http.put<unknown>(this.base + '/classes/' + id + '/association', { classGroupId, confirmClear: classGroupId === null });
  }
  students(id: number, page = 0, size = 15) {
    return this.http.get<Page<RosterStudent>>(this.base + '/classes/' + id + '/students', { params: this.page(page, size) });
  }
  candidates(rosterId: number, query = '') {
    const params = new HttpParams().set('q', query.trim());
    return this.http.get<StudentCandidate[]>(this.base + '/students/' + rosterId + '/candidates', { params });
  }
  associate(rosterId: number, studentId: number) {
    return this.http.put<RosterStudent>(this.base + '/students/' + rosterId + '/association', { studentId });
  }
  reconcile(officialRosterId: number, provisionalRosterId: number) {
    return this.http.post<RosterStudent>(this.base + '/students/' + officialRosterId + '/reconcile', { provisionalRosterId, confirmed: true });
  }
  unlink(identityId: number) {
    return this.http.delete<void>(this.base + '/identities/' + identityId + '/association', {
      params: new HttpParams().set('confirm', 'true')
    });
  }
  subjects(classId: number) {
    return this.http.get<SubjectReference[]>(this.base + '/classes/' + classId + '/subjects');
  }
  assignments(classId: number) {
    return this.http.get<InternalAssignment[]>(this.base + '/classes/' + classId + '/assignments');
  }
  mapSubject(refId: number, teachingAssignmentId: number | null) {
    return this.http.put<unknown>(this.base + '/subjects/' + refId + '/association', {
      teachingAssignmentId, confirmClear: teachingAssignmentId === null
    });
  }
}
