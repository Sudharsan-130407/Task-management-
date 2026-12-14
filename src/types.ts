export type UserRole = 'admin' | 'member';

export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'done';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  key: string;
  description: string;
  createdBy: string;
  createdAt: string;
}

export interface Task {
  id: string;
  code: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  projectId: string;
  assigneeId: string | null;
  createdBy: string;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityEntry {
  id: string;
  actorId: string;
  actorName: string;
  action: 'created' | 'updated' | 'deleted' | 'project_created';
  entityType: 'task' | 'project';
  entityId: string;
  summary: string;
  createdAt: string;
}

export type WsServerEvent =
  | { type: 'auth:ok'; onlineUserIds: string[] }
  | { type: 'auth:error'; message: string }
  | { type: 'presence:update'; onlineUserIds: string[] }
  | { type: 'task:created'; task: Task }
  | { type: 'task:updated'; task: Task }
  | { type: 'task:deleted'; taskId: string }
  | { type: 'project:created'; project: Project }
  | { type: 'project:deleted'; projectId: string }
  | { type: 'user:joined'; user: PublicUser }
  | { type: 'user:updated'; user: PublicUser }
  | { type: 'activity:logged'; entry: ActivityEntry };
