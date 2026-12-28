export interface LabelDto {
  id: string;
  name: string;
  color: string;
}

export interface ProjectMemberAvatarDto {
  /** The API sends employee ids for project members (not user ids); see toProjectMemberAvatar. */
  employeeId: string;
  displayName: string;
  avatarFileId: string | null;
}

/** GET /work/projects/member-candidates: someone who can be added to a project. */
export interface ProjectMemberCandidateDto {
  employeeId: string;
  name: string;
  avatarFileId: string | null;
  positionName?: string | null;
  departmentName?: string | null;
}

export interface ProjectListItemDto {
  id: string;
  name: string;
  identifier: string;
  categoryId: string;
  description: string | null;
  leadId: string;
  startDate: string;
  targetDate: string;
  color: string | null;
  isActive: boolean;
  allocatedHours: number;
  completedHours: number;
  isLead: boolean;
  isAchieved: boolean;
  achievedAt: string | null;
  updatedAt: string | null;
  logoFileId: string | null;
  labels: LabelDto[];
  members: ProjectMemberAvatarDto[];
  memberCount: number;
  systemPurpose?: string | null;
  /** "lucide:{name}" or "emoji:{emoji}"; null shows the logo or initials. */
  icon?: string | null;
  /** The caller's own tasks here: estimated hours of all of them, of the still-open ones, and the open count. */
  myAllocatedHours?: number;
  myOpenHours?: number;
  myOpenTaskCount?: number;
}

export interface PagedResultDto<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface ProjectDetailDto {
  id: string;
  name: string;
  identifier: string;
  categoryId: string;
  description: string | null;
  leadId: string;
  startDate: string;
  targetDate: string;
  color: string | null;
  actualHours: number | null;
  allocatedHours: number;
  completedHours: number;
  isActive: boolean;
  isAchieved: boolean;
  achievedAt: string | null;
  createdAt: string;
  updatedAt: string | null;
  isLead: boolean;
  logoFileId: string | null;
  labels: LabelDto[];
  members: ProjectMemberAvatarDto[];
  memberCount: number;
  systemPurpose?: string | null;
  /** "lucide:{name}" or "emoji:{emoji}"; null shows the logo or initials. */
  icon?: string | null;
}

export interface CreateProjectResponseDto {
  project: { id: string; name: string };
}

export interface CreateProjectRequestDto {
  categoryId: string;
  name: string;
  identifier: string;
  description: string;
  startDate: string;
  targetDate: string;
  releaseDate: string | null;
  color: string;
  actualHours: number;
  defaultObjectiveAllocatedHours: number;
  logoFile: File | null;
  bannerFile: File | null;
  icon?: string | null;
  memberEmployeeIds: readonly string[];
}

export interface EditProjectRequestDto {
  name: string;
  description: string;
  categoryId: string;
  startDate: string;
  targetDate: string;
  color: string;
  actualHours: number;
  allocatedHours: number;
  /** Omitted keeps the current icon; '' clears it. */
  icon?: string | null;
}
