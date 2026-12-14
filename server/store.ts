import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ActivityEntry, Project, PublicUser, Task, UserRole } from '../src/types.ts';

export interface StoredUser extends PublicUser {
  passwordSalt: string;
  passwordHash: string;
}

export interface StoreData {
  users: StoredUser[];
  projects: Project[];
  tasks: Task[];
  activity: ActivityEntry[];
  taskSeq: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

function createEmptyStore(): StoreData {
  return {
    users: [],
    projects: [],
    tasks: [],
    activity: [],
    taskSeq: 100,
  };
}

function loadStoreFromDisk(): StoreData {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      const initial = createEmptyStore();
      persistStoreSync(initial);
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      activity: Array.isArray(parsed.activity) ? parsed.activity : [],
      taskSeq: typeof parsed.taskSeq === 'number' ? parsed.taskSeq : 100,
    };
  } catch {
    return createEmptyStore();
  }
}

function persistStoreSync(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tempPath = path.resolve(DATA_DIR, `store.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}

const state: StoreData = loadStoreFromDisk();

let writeQueue = Promise.resolve();

export function withStoreLock<T>(fn: (store: StoreData) => T): Promise<T> {
  const run = writeQueue.then(() => {
    const result = fn(state);
    persistStoreSync(state);
    return result;
  });
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function readStore(): StoreData {
  return state;
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function seedInitialWorkspaceIfEmpty(store: StoreData, adminUser: StoredUser): void {
  if (store.projects.length > 0 || store.tasks.length > 0) return;

  const now = new Date();
  const isoNow = now.toISOString();
  const plusDays = (days: number): string => {
    const d = new Date(now.getTime() + days * 86_400_000);
    return d.toISOString().slice(0, 10);
  };

  const coreProject: Project = {
    id: 'proj_core',
    name: 'Core Platform',
    key: 'CORE',
    description: 'Authentication, API gateway, and real-time synchronization services.',
    createdBy: adminUser.id,
    createdAt: isoNow,
  };

  const webProject: Project = {
    id: 'proj_web',
    name: 'Client Workspace',
    key: 'WEB',
    description: 'Responsive web and mobile interface workflows.',
    createdBy: adminUser.id,
    createdAt: isoNow,
  };

  store.projects.push(coreProject, webProject);

  const starterTasks: Omit<Task, 'id' | 'code'>[] = [
    {
      title: 'Audit role-based permissions on task mutations',
      description: 'Verify that only task creators, assignees (status), and workspace admins can mutate task state.',
      status: 'in_progress',
      priority: 'urgent',
      projectId: coreProject.id,
      assigneeId: adminUser.id,
      createdBy: adminUser.id,
      dueDate: plusDays(1),
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      title: 'Configure WebSocket reconnection and presence sync',
      description: 'Ensure dropped connections automatically re-authenticate and reconcile task state.',
      status: 'in_review',
      priority: 'high',
      projectId: coreProject.id,
      assigneeId: adminUser.id,
      createdBy: adminUser.id,
      dueDate: plusDays(3),
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      title: 'Refine mobile drawer touch targets and Kanban scroll',
      description: 'Confirm all primary interactive controls meet 44px minimum touch height on narrow viewports.',
      status: 'todo',
      priority: 'medium',
      projectId: webProject.id,
      assigneeId: adminUser.id,
      createdBy: adminUser.id,
      dueDate: plusDays(5),
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      title: 'Add keyboard escape and search shortcut in task list',
      description: 'Support fast filtering across task titles, codes, and descriptions.',
      status: 'done',
      priority: 'low',
      projectId: webProject.id,
      assigneeId: adminUser.id,
      createdBy: adminUser.id,
      dueDate: plusDays(-1),
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];

  for (const item of starterTasks) {
    store.taskSeq += 1;
    const project = item.projectId === coreProject.id ? coreProject : webProject;
    store.tasks.push({
      ...item,
      id: `tsk_${crypto.randomUUID().slice(0, 8)}`,
      code: `${project.key}-${store.taskSeq}`,
    });
  }

  store.activity.unshift({
    id: `act_${crypto.randomUUID().slice(0, 8)}`,
    actorId: adminUser.id,
    actorName: adminUser.name,
    action: 'project_created',
    entityType: 'project',
    entityId: coreProject.id,
    summary: `Initialized workspace with ${starterTasks.length} starter tasks`,
    createdAt: isoNow,
  });
}

export function appendActivity(
  store: StoreData,
  actor: { id: string; name: string },
  action: ActivityEntry['action'],
  entityType: ActivityEntry['entityType'],
  entityId: string,
  summary: string,
): ActivityEntry {
  const entry: ActivityEntry = {
    id: `act_${crypto.randomUUID().slice(0, 8)}`,
    actorId: actor.id,
    actorName: actor.name,
    action,
    entityType,
    entityId,
    summary,
    createdAt: new Date().toISOString(),
  };
  store.activity.unshift(entry);
  if (store.activity.length > 100) {
    store.activity.length = 100;
  }
  return entry;
}

export function determineInitialRole(store: StoreData): UserRole {
  return store.users.length === 0 ? 'admin' : 'member';
}
