import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  CreateSubtaskRequestDto,
  CreateTaskRequestDto,
  CreateTaskStatusRequestDto,
  ClockInResponseDto,
  ConvertTaskToSubtaskRequestDto,
  DuplicateTaskRequestDto,
  EditTaskRequestDto,
  EditTaskStatusRequestDto,
  PendingUploadDto,
  PushTaskRequestDto,
  TaskStatusDto,
  WorkTaskDto,
} from '../models/dto/task.dto';
import { BulkTaskActionResponse, TaskStatusCategory, WorkTask } from '../models/task.model';
import {
  CreateTaskCategoryRequestDto,
  EditTaskCategoryRequestDto,
  TaskCategoryDto,
} from '../models/dto/task-category.dto';
import { PendingApprovalDto } from '../models/dto/work-approval.dto';
import { TaskHistoryEntryDto } from '../models/dto/task-history.dto';

export type PendingUploadPurpose =
  'task_attachment' | 'task_description_image' | 'comment_attachment' | 'comment_description_image';

@Injectable({ providedIn: 'root' })
export class TaskApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/work`;

  getStatuses(projectId: string): Observable<TaskStatusDto[]> {
    return this.http.get<TaskStatusDto[]>(`${this.baseUrl}/projects/${projectId}/task-statuses`);
  }

  createStatus(projectId: string, request: CreateTaskStatusRequestDto): Observable<TaskStatusDto> {
    return this.http.post<TaskStatusDto>(
      `${this.baseUrl}/projects/${projectId}/task-statuses`,
      request,
    );
  }

  editStatus(_projectId: string, id: string, request: EditTaskStatusRequestDto): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/task-statuses/${id}`, request);
  }

  deleteStatus(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/task-statuses/${id}`);
  }

  getTasks(objectiveId: string): Observable<WorkTaskDto[]> {
    return this.http.get<WorkTaskDto[]>(`${this.baseUrl}/objectives/${objectiveId}/tasks`);
  }

  getTasksByProject(projectId: string): Observable<WorkTaskDto[]> {
    return this.http.get<WorkTaskDto[]>(`${this.baseUrl}/projects/${projectId}/tasks`);
  }

  /** `forEmployeeId`: a principal's task, read by their planning delegate (read-only task form). */
  getTaskById(taskId: string, forEmployeeId?: string | null): Observable<WorkTaskDto> {
    return this.http.get<WorkTaskDto>(
      `${this.baseUrl}/tasks/${taskId}`,
      forEmployeeId ? { params: { forEmployeeId } } : {},
    );
  }

  getTaskHistory(taskId: string): Observable<TaskHistoryEntryDto[]> {
    return this.http.get<TaskHistoryEntryDto[]>(`${this.baseUrl}/tasks/${taskId}/history`);
  }

  getCurrentEmployee(): Observable<{ employeeId: string }> {
    return this.http.get<{ employeeId: string }>(`${this.baseUrl}/me`);
  }

  getBySprintId(sprintId: string): Observable<WorkTaskDto[]> {
    return this.http.get<WorkTaskDto[]>(`${this.baseUrl}/sprints/${sprintId}/tasks`);
  }

  /** 201 = created (WorkTaskDto); 202 = sent for approval (PendingApprovalDto). */
  createTask(
    objectiveId: string,
    request: CreateTaskRequestDto,
  ): Observable<WorkTaskDto | PendingApprovalDto> {
    return this.http.post<WorkTaskDto | PendingApprovalDto>(
      `${this.baseUrl}/objectives/${objectiveId}/tasks`,
      request,
    );
  }

  createSubtask(parentTaskId: string, request: CreateSubtaskRequestDto): Observable<WorkTaskDto> {
    return this.http.post<WorkTaskDto>(`${this.baseUrl}/tasks/${parentTaskId}/subtasks`, request);
  }

  getSubtasks(parentTaskId: string): Observable<WorkTaskDto[]> {
    return this.http.get<WorkTaskDto[]>(`${this.baseUrl}/tasks/${parentTaskId}/subtasks`);
  }

  /** 204 = deleted (null body); 202 = sent for approval (PendingApprovalDto). */
  deleteTask(taskId: string): Observable<PendingApprovalDto | null> {
    return this.http.delete<PendingApprovalDto | null>(`${this.baseUrl}/tasks/${taskId}`);
  }

  duplicateTask(taskId: string, request: DuplicateTaskRequestDto): Observable<WorkTaskDto> {
    return this.http.post<WorkTaskDto>(`${this.baseUrl}/tasks/${taskId}/duplicate`, request);
  }

  convertToSubtask(
    taskId: string,
    request: ConvertTaskToSubtaskRequestDto,
  ): Observable<WorkTaskDto> {
    return this.http.post<WorkTaskDto>(
      `${this.baseUrl}/tasks/${taskId}/convert-to-subtask`,
      request,
    );
  }

  /** 200 = edited (WorkTaskDto); 202 = sent for approval (PendingApprovalDto). */
  editTask(
    taskId: string,
    request: EditTaskRequestDto,
  ): Observable<WorkTaskDto | PendingApprovalDto> {
    return this.http.patch<WorkTaskDto | PendingApprovalDto>(
      `${this.baseUrl}/tasks/${taskId}`,
      request,
    );
  }

  clockIn(taskId: string): Observable<ClockInResponseDto> {
    return this.http.post<ClockInResponseDto>(`${this.baseUrl}/tasks/${taskId}/clock-in`, {});
  }

  push(taskId: string, request: PushTaskRequestDto): Observable<WorkTaskDto> {
    return this.http.post<WorkTaskDto>(`${this.baseUrl}/tasks/${taskId}/push`, request);
  }

  addClockingSessionReason(sessionId: string, reason: string): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/clocking-sessions/${sessionId}/reason`, {
      reason,
    });
  }

  addPercentageLogReason(logId: string, reason: string): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/percentage-log/${logId}/reason`, { reason });
  }

  moveTaskStatus(taskId: string, newStatusId: string): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/tasks/${taskId}/status`, { newStatusId });
  }

  assignTask(taskId: string, employeeId: string): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/tasks/${taskId}/assignments`, { employeeId });
  }

  unassignTask(taskId: string, employeeId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/tasks/${taskId}/assignments/${employeeId}`);
  }

  bulkMoveStatus(taskIds: string[], newStatusId: string): Observable<BulkTaskActionResponse> {
    return this.http.post<BulkTaskActionResponse>(`${this.baseUrl}/tasks/bulk/status`, {
      taskIds,
      newStatusId,
    });
  }

  bulkAssign(taskIds: string[], employeeId: string): Observable<BulkTaskActionResponse> {
    return this.http.post<BulkTaskActionResponse>(`${this.baseUrl}/tasks/bulk/assign`, {
      taskIds,
      employeeId,
    });
  }

  bulkSetPriority(
    taskIds: string[],
    priority: WorkTask['priority'],
  ): Observable<BulkTaskActionResponse> {
    return this.http.post<BulkTaskActionResponse>(`${this.baseUrl}/tasks/bulk/priority`, {
      taskIds,
      priority,
    });
  }

  bulkSetDueDate(taskIds: string[], dueDate: string | null): Observable<BulkTaskActionResponse> {
    return this.http.post<BulkTaskActionResponse>(`${this.baseUrl}/tasks/bulk/due-date`, {
      taskIds,
      dueDate,
    });
  }

  bulkConvertToSubtask(
    taskIds: string[],
    newParentTaskId: string,
  ): Observable<BulkTaskActionResponse> {
    return this.http.post<BulkTaskActionResponse>(`${this.baseUrl}/tasks/bulk/convert-to-subtask`, {
      taskIds,
      newParentTaskId,
    });
  }

  bulkDelete(taskIds: string[]): Observable<BulkTaskActionResponse> {
    return this.http.post<BulkTaskActionResponse>(`${this.baseUrl}/tasks/bulk/delete`, { taskIds });
  }

  getNotificationNavigation(
    relatedEntityType: string,
    relatedEntityId: string,
  ): Observable<{
    projectId: string;
    objectiveId: string;
    taskId: string | null;
    targetTab: 'board' | 'approvals' | 'tree';
  }> {
    const params = new HttpParams()
      .set('relatedEntityType', relatedEntityType)
      .set('relatedEntityId', relatedEntityId);
    return this.http.get<{
      projectId: string;
      objectiveId: string;
      taskId: string | null;
      targetTab: 'board' | 'approvals' | 'tree';
    }>(`${this.baseUrl}/notification-navigation`, { params });
  }

  reorderTaskStatuses(
    projectId: string,
    updates: {
      statusId: string;
      displayOrder: number;
      visibility: string;
      category: TaskStatusCategory;
      color: string;
    }[],
  ): Observable<TaskStatusDto[]> {
    return this.http.post<TaskStatusDto[]>(
      `${this.baseUrl}/projects/${projectId}/task-statuses/reorder`,
      { updates },
    );
  }

  getCategories(projectId: string): Observable<TaskCategoryDto[]> {
    return this.http.get<TaskCategoryDto[]>(
      `${this.baseUrl}/projects/${projectId}/task-categories`,
    );
  }

  createCategory(
    projectId: string,
    request: CreateTaskCategoryRequestDto,
  ): Observable<TaskCategoryDto> {
    return this.http.post<TaskCategoryDto>(
      `${this.baseUrl}/projects/${projectId}/task-categories`,
      request,
    );
  }

  editCategory(id: string, request: EditTaskCategoryRequestDto): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/task-categories/${id}`, request);
  }

  deleteCategory(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/task-categories/${id}`);
  }

  reorderTaskCategories(
    projectId: string,
    updates: { categoryId: string; displayOrder: number }[],
  ): Observable<TaskCategoryDto[]> {
    return this.http.post<TaskCategoryDto[]>(
      `${this.baseUrl}/projects/${projectId}/task-categories/reorder`,
      { updates },
    );
  }

  uploadPendingFile(file: File, purpose: PendingUploadPurpose): Observable<PendingUploadDto> {
    const formData = new FormData();
    formData.set('purpose', purpose);
    formData.set('file', file);
    return this.http.post<PendingUploadDto>(`${this.baseUrl}/tasks/pending-uploads`, formData);
  }

  deletePendingFile(fileId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/tasks/pending-uploads/${fileId}`);
  }

  downloadFile(fileId: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/tasks/files/${fileId}`, { responseType: 'blob' });
  }

  getFileUrl(fileId: string): string {
    return `${this.baseUrl}/tasks/files/${fileId}`;
  }
}
