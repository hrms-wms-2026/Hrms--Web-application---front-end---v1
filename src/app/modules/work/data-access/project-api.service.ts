import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { toHttpParams } from '../../../shared/data-access/api-params';
import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { FileApiService } from '../../../shared/data-access/file-api.service';
import { PersonPickerOption } from '../../../shared/ui/person-picker-dialog/person-picker-dialog.component';
import {
  CreateProjectRequestDto,
  CreateProjectResponseDto,
  EditProjectRequestDto,
  PagedResultDto,
  ProjectDetailDto,
  ProjectListItemDto,
  ProjectMemberCandidateDto,
} from '../models/dto/project.dto';
import {
  MyProjectMilestoneDto,
  ObjectiveDetailDto,
  ObjectiveSubtreeResponseDto,
  EditObjectiveRequestDto,
  CreateObjectiveRequestDto,
  AddObjectiveMemberOutcomeDto,
  ObjectiveAssetDto,
} from '../models/dto/milestone.dto';
import { ObjectiveTreeItemDto } from '../models/dto/objective-tree.dto';
import { ProjectWorkGraphDto } from '../models/dto/project-work-graph.dto';

@Injectable({ providedIn: 'root' })
export class ProjectApiService {
  private readonly http = inject(HttpClient);
  private readonly fileApi = inject(FileApiService);
  private readonly base = `${environment.apiUrl}/work/projects`;

  listMine(pageNumber: number, pageSize: number): Observable<PagedResultDto<ProjectListItemDto>> {
    const params = new HttpParams().set('pageNumber', pageNumber).set('pageSize', pageSize);
    return this.http.get<PagedResultDto<ProjectListItemDto>>(`${this.base}/mine`, { params });
  }

  /** `forEmployeeId`: a principal's project, read by their planning delegate (read-only task form). */
  getById(id: string, forEmployeeId?: string | null): Observable<ProjectDetailDto> {
    return this.http.get<ProjectDetailDto>(
      `${this.base}/${id}`,
      forEmployeeId ? { params: { forEmployeeId } } : {},
    );
  }

  getLogoUrl(projectId: string, logoFileId: string): string {
    return `${this.base}/${projectId}/logo?v=${logoFileId}`;
  }

  create(payload: CreateProjectRequestDto): Observable<CreateProjectResponseDto> {
    const formData = new FormData();
    formData.set('categoryId', payload.categoryId);
    formData.set('name', payload.name);
    formData.set('identifier', payload.identifier);
    formData.set('description', payload.description);
    formData.set('startDate', payload.startDate);
    formData.set('targetDate', payload.targetDate);
    if (payload.releaseDate) {
      formData.set('releaseDate', payload.releaseDate);
    }
    formData.set('color', payload.color);
    if (payload.icon) {
      formData.set('icon', payload.icon);
    }
    formData.set('actualHours', String(payload.actualHours));
    formData.set('defaultObjectiveAllocatedHours', String(payload.defaultObjectiveAllocatedHours));
    if (payload.logoFile) {
      formData.set('logo', payload.logoFile);
    }
    if (payload.bannerFile) {
      formData.set('banner', payload.bannerFile);
    }
    return this.http.post<CreateProjectResponseDto>(this.base, formData);
  }

  edit(id: string, payload: EditProjectRequestDto): Observable<ProjectDetailDto> {
    return this.http.put<ProjectDetailDto>(`${this.base}/${id}`, payload);
  }

  /** Two steps, like the company logo: upload a pending project_cover file, then link it. The server clears the icon. */
  uploadLogo(id: string, file: File): Observable<{ projectId: string; logoFileId: string | null }> {
    return this.fileApi
      .upload(file, 'project_cover')
      .pipe(
        switchMap((uploaded) =>
          this.http.put<{ projectId: string; logoFileId: string | null }>(
            `${this.base}/${id}/logo`,
            { fileId: uploaded.fileId },
          ),
        ),
      );
  }

  removeLogo(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}/logo`);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  achieve(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/achieve`, {});
  }

  unachieve(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/unachieve`, {});
  }

  /** Everyone who can be added to a project (all active employees), by name; '' = everyone. Unlike
   *  GET /employees this is not limited to the people the caller manages, and not paged at 50. */
  searchMemberCandidates(search: string): Observable<readonly PersonPickerOption[]> {
    const params = toHttpParams({ search });
    return this.http
      .get<readonly ProjectMemberCandidateDto[]>(`${this.base}/member-candidates`, { params })
      .pipe(
        map((people) =>
          people.map((p) => ({
            id: p.employeeId,
            name: p.name,
            avatarFileId: p.avatarFileId,
            detail: [p.positionName, p.departmentName].filter(Boolean).join(' · ') || null,
          })),
        ),
      );
  }

  addMember(
    projectId: string,
    employeeId: string,
  ): Observable<HttpResponse<AddObjectiveMemberOutcomeDto>> {
    return this.http.post<AddObjectiveMemberOutcomeDto>(
      `${this.base}/${projectId}/members`,
      { employeeId },
      { observe: 'response' },
    );
  }

  getMyMilestones(projectId: string): Observable<MyProjectMilestoneDto[]> {
    return this.http.get<MyProjectMilestoneDto[]>(`${this.base}/${projectId}/objectives/mine`);
  }

  /** Project-rooted Work Network graph: module nodes, their links and open task nodes. */
  getWorkGraph(projectId: string): Observable<ProjectWorkGraphDto> {
    return this.http.get<ProjectWorkGraphDto>(`${this.base}/${projectId}/work-graph`);
  }

  getProjectTree(projectId: string): Observable<ObjectiveTreeItemDto[]> {
    return this.http.get<ObjectiveTreeItemDto[]>(`${this.base}/${projectId}/objectives`);
  }

  getObjectiveById(id: string): Observable<ObjectiveDetailDto> {
    return this.http.get<ObjectiveDetailDto>(`${environment.apiUrl}/work/objectives/${id}`);
  }

  editObjective(
    id: string,
    payload: EditObjectiveRequestDto,
  ): Observable<HttpResponse<ObjectiveDetailDto>> {
    return this.http.put<ObjectiveDetailDto>(
      `${environment.apiUrl}/work/objectives/${id}`,
      payload,
      { observe: 'response' },
    );
  }

  achieveObjective(id: string): Observable<HttpResponse<void>> {
    return this.http.post<void>(
      `${environment.apiUrl}/work/objectives/${id}/achieve`,
      {},
      { observe: 'response' },
    );
  }

  unachieveObjective(id: string): Observable<HttpResponse<void>> {
    return this.http.post<void>(
      `${environment.apiUrl}/work/objectives/${id}/unachieve`,
      {},
      { observe: 'response' },
    );
  }

  getMilestoneSubtree(objectiveId: string): Observable<ObjectiveSubtreeResponseDto> {
    return this.http.get<ObjectiveSubtreeResponseDto>(
      `${environment.apiUrl}/work/objectives/${objectiveId}/tree`,
    );
  }

  createObjective(payload: CreateObjectiveRequestDto): Observable<ObjectiveDetailDto> {
    return this.http.post<ObjectiveDetailDto>(`${environment.apiUrl}/work/objectives`, payload);
  }

  uploadObjectiveAsset(objectiveId: string, file: File): Observable<ObjectiveAssetDto> {
    const formData = new FormData();
    formData.set('File', file);
    return this.http.post<ObjectiveAssetDto>(
      `${environment.apiUrl}/work/objectives/${objectiveId}/assets`,
      formData,
    );
  }

  deleteObjectiveAsset(objectiveId: string, assetId: string): Observable<void> {
    return this.http.delete<void>(
      `${environment.apiUrl}/work/objectives/${objectiveId}/assets/${assetId}`,
    );
  }
}
