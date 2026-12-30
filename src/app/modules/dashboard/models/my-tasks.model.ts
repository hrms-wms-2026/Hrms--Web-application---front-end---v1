export interface MyTaskItem {
  taskId: string;
  shortId: string;
  title: string;
  dueDate: string;
  isOverdue: boolean;
  projectId: string;
  projectName: string;
  objectiveId: string;
  priority: string;
  /** Covered today for a colleague who is away. */
  isCovering?: boolean;
}

export interface MyTasksResponse {
  tasks: MyTaskItem[];
}
