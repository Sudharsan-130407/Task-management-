import type { ActivityEntry, Project, PublicUser, Task, TaskPriority, TaskStatus, UserRole } from '../types.ts';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data;
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

export const api = {
  authStatus: () => request<{ hasUsers: boolean }>('/api/auth/status'),
  register: (body: { name: string; email: string; password: string }) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  me: (token: string) => request<{ user: PublicUser }>('/api/auth/me', {}, token),

  listUsers: (token: string) => request<{ users: PublicUser[] }>('/api/users', {}, token),
  updateUserRole: (token: string, userId: string, role: UserRole) =>
    request<{ user: PublicUser }>(
      `/api/users/${encodeURIComponent(userId)}/role`,
      { method: 'PATCH', body: JSON.stringify({ role }) },
      token,
    ),

  listProjects: (token: string) => request<{ projects: Project[] }>('/api/projects', {}, token),
  createProject: (token: string, body: { name: string; key: string; description: string }) =>
    request<{ project: Project }>(
      '/api/projects',
      { method: 'POST', body: JSON.stringify(body) },
      token,
    ),
  deleteProject: (token: string, projectId: string) =>
    request<{ deletedId: string }>(
      `/api/projects/${encodeURIComponent(projectId)}`,
      { method: 'DELETE' },
      token,
    ),

  listTasks: (token: string) => request<{ tasks: Task[] }>('/api/tasks', {}, token),
  createTask: (
    token: string,
    body: {
      title: string;
      description: string;
      status: TaskStatus;
      priority: TaskPriority;
      projectId: string;
      assigneeId: string | null;
      dueDate: string | null;
    },
  ) =>
    request<{ task: Task }>(
      '/api/tasks',
      { method: 'POST', body: JSON.stringify(body) },
      token,
    ),
  updateTask: (
    token: string,
    taskId: string,
    body: Partial<{
      title: string;
      description: string;
      status: TaskStatus;
      priority: TaskPriority;
      projectId: string;
      assigneeId: string | null;
      dueDate: string | null;
    }>,
  ) =>
    request<{ task: Task }>(
      `/api/tasks/${encodeURIComponent(taskId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      token,
    ),
  deleteTask: (token: string, taskId: string) =>
    request<{ deletedId: string }>(
      `/api/tasks/${encodeURIComponent(taskId)}`,
      { method: 'DELETE' },
      token,
    ),

  listActivity: (token: string) => request<{ activity: ActivityEntry[] }>('/api/activity', {}, token),
};
