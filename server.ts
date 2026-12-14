import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type { TaskPriority, TaskStatus, WsServerEvent } from './src/types.ts';
import { hashPassword, signAuthToken, verifyAuthToken, verifyPassword } from './server/auth.ts';
import {
  appendActivity,
  determineInitialRole,
  readStore,
  seedInitialWorkspaceIfEmpty,
  toPublicUser,
  withStoreLock,
  type StoredUser,
} from './server/store.ts';

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
}

interface AuthedWebSocket extends WebSocket {
  userId?: string;
  isAlive?: boolean;
}

const VALID_STATUSES = new Set<TaskStatus>(['todo', 'in_progress', 'in_review', 'done']);
const VALID_PRIORITIES = new Set<TaskPriority>(['low', 'medium', 'high', 'urgent']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function getOnlineUserIds(): string[] {
    const ids = new Set<string>();
    for (const client of wss.clients) {
      const authed = client as AuthedWebSocket;
      if (authed.readyState === WebSocket.OPEN && authed.userId) {
        ids.add(authed.userId);
      }
    }
    return Array.from(ids);
  }

  function broadcastEvent(event: WsServerEvent): void {
    const payload = JSON.stringify(event);
    for (const client of wss.clients) {
      const authed = client as AuthedWebSocket;
      if (authed.readyState === WebSocket.OPEN && authed.userId) {
        authed.send(payload);
      }
    }
  }

  function broadcastPresence(): void {
    broadcastEvent({ type: 'presence:update', onlineUserIds: getOnlineUserIds() });
  }

  wss.on('connection', (socket: AuthedWebSocket) => {
    socket.isAlive = true;

    const authTimeout = setTimeout(() => {
      if (!socket.userId && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'auth:error', message: 'Authentication timeout' }));
        socket.close(4001, 'Unauthorized');
      }
    }, 5000);

    socket.on('pong', () => {
      socket.isAlive = true;
    });

    socket.on('message', (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString('utf8')) as { type?: string; token?: string };
        if (msg.type === 'auth' && typeof msg.token === 'string') {
          const claims = verifyAuthToken(msg.token);
          if (!claims) {
            socket.send(JSON.stringify({ type: 'auth:error', message: 'Invalid or expired token' }));
            socket.close(4001, 'Unauthorized');
            return;
          }
          const user = readStore().users.find((u) => u.id === claims.sub);
          if (!user) {
            socket.send(JSON.stringify({ type: 'auth:error', message: 'User not found' }));
            socket.close(4001, 'Unauthorized');
            return;
          }
          socket.userId = user.id;
          clearTimeout(authTimeout);
          socket.send(
            JSON.stringify({
              type: 'auth:ok',
              onlineUserIds: getOnlineUserIds(),
            } satisfies WsServerEvent),
          );
          broadcastPresence();
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    socket.on('close', () => {
      clearTimeout(authTimeout);
      if (socket.userId) {
        broadcastPresence();
      }
    });
  });

  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      const authed = client as AuthedWebSocket;
      if (authed.isAlive === false) {
        authed.terminate();
        continue;
      }
      authed.isAlive = false;
      authed.ping();
    }
  }, 30_000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const claims = verifyAuthToken(token);
    if (!claims) {
      res.status(401).json({ error: 'Invalid or expired session token' });
      return;
    }
    const user = readStore().users.find((u) => u.id === claims.sub);
    if (!user) {
      res.status(401).json({ error: 'Account no longer exists' });
      return;
    }
    req.authUser = user;
    next();
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/status', (_req, res) => {
    res.json({ hasUsers: readStore().users.length > 0 });
  });

  app.post('/api/auth/register', async (req, res) => {
    if (!isPlainObject(req.body)) {
      res.status(400).json({ error: 'Invalid request payload' });
      return;
    }
    const name = sanitizeText(req.body.name, 80);
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters' });
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters' });
      return;
    }

    try {
      const created = await withStoreLock((store) => {
        if (store.users.some((u) => u.email === email)) {
          return { conflict: true as const };
        }
        const role = determineInitialRole(store);
        const { salt, hash } = hashPassword(password);
        const newUser: StoredUser = {
          id: `usr_${crypto.randomUUID().slice(0, 8)}`,
          name,
          email,
          role,
          createdAt: new Date().toISOString(),
          passwordSalt: salt,
          passwordHash: hash,
        };
        store.users.push(newUser);
        if (role === 'admin') {
          seedInitialWorkspaceIfEmpty(store, newUser);
        }
        return { conflict: false as const, user: newUser };
      });

      if (created.conflict) {
        res.status(409).json({ error: 'An account with this email already exists' });
        return;
      }

      const publicUser = toPublicUser(created.user);
      const token = signAuthToken(publicUser.id, publicUser.role);
      broadcastEvent({ type: 'user:joined', user: publicUser });
      res.status(201).json({ token, user: publicUser });
    } catch {
      res.status(500).json({ error: 'Failed to create account' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    if (!isPlainObject(req.body)) {
      res.status(400).json({ error: 'Invalid request payload' });
      return;
    }
    const email = sanitizeText(req.body.email, 120).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!EMAIL_REGEX.test(email) || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const user = readStore().users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const publicUser = toPublicUser(user);
    const token = signAuthToken(publicUser.id, publicUser.role);
    res.json({ token, user: publicUser });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: toPublicUser(req.authUser!) });
  });

  app.get('/api/users', requireAuth, (_req: AuthenticatedRequest, res) => {
    const users = readStore().users.map(toPublicUser);
    res.json({ users });
  });

  app.patch('/api/users/:id/role', requireAuth, async (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'admin') {
      res.status(403).json({ error: 'Only workspace admins can manage team roles' });
      return;
    }
    if (!isPlainObject(req.body)) {
      res.status(400).json({ error: 'Invalid request payload' });
      return;
    }
    const nextRole = req.body.role;
    if (nextRole !== 'admin' && nextRole !== 'member') {
      res.status(400).json({ error: 'Role must be admin or member' });
      return;
    }
    const targetId = sanitizeText(req.params.id, 64);

    const outcome = await withStoreLock((store) => {
      const target = store.users.find((u) => u.id === targetId);
      if (!target) return { status: 404 as const, error: 'User not found' };
      if (target.role === 'admin' && nextRole === 'member') {
        const adminCount = store.users.filter((u) => u.role === 'admin').length;
        if (adminCount <= 1) {
          return { status: 400 as const, error: 'Workspace must keep at least one admin' };
        }
      }
      target.role = nextRole;
      return { status: 200 as const, user: toPublicUser(target) };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    broadcastEvent({ type: 'user:updated', user: outcome.user });
    res.json({ user: outcome.user });
  });

  app.get('/api/projects', requireAuth, (_req: AuthenticatedRequest, res) => {
    res.json({ projects: readStore().projects });
  });

  app.post('/api/projects', requireAuth, async (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (!isPlainObject(req.body)) {
      res.status(400).json({ error: 'Invalid request payload' });
      return;
    }
    const name = sanitizeText(req.body.name, 60);
    const key = sanitizeText(req.body.key, 6).toUpperCase();
    const description = sanitizeText(req.body.description, 240);

    if (name.length < 2) {
      res.status(400).json({ error: 'Project name must be at least 2 characters' });
      return;
    }
    if (!/^[A-Z0-9]{2,6}$/.test(key)) {
      res.status(400).json({ error: 'Project key must be 2-6 uppercase letters or digits' });
      return;
    }

    const result = await withStoreLock((store) => {
      if (store.projects.some((p) => p.key === key)) {
        return { conflict: true as const };
      }
      const project = {
        id: `proj_${crypto.randomUUID().slice(0, 8)}`,
        name,
        key,
        description,
        createdBy: actor.id,
        createdAt: new Date().toISOString(),
      };
      store.projects.push(project);
      const entry = appendActivity(
        store,
        { id: actor.id, name: actor.name },
        'project_created',
        'project',
        project.id,
        `Created project ${project.name} (${project.key})`,
      );
      return { conflict: false as const, project, entry };
    });

    if (result.conflict) {
      res.status(409).json({ error: 'Project key already exists' });
      return;
    }

    broadcastEvent({ type: 'project:created', project: result.project });
    broadcastEvent({ type: 'activity:logged', entry: result.entry });
    res.status(201).json({ project: result.project });
  });

  app.delete('/api/projects/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const projectId = sanitizeText(req.params.id, 64);

    const outcome = await withStoreLock((store) => {
      const idx = store.projects.findIndex((p) => p.id === projectId);
      if (idx === -1) return { status: 404 as const, error: 'Project not found' };
      const project = store.projects[idx];
      if (actor.role !== 'admin' && project.createdBy !== actor.id) {
        return { status: 403 as const, error: 'Only admins or the project creator can delete this project' };
      }
      if (store.tasks.some((t) => t.projectId === projectId)) {
        return { status: 400 as const, error: 'Move or delete project tasks before removing the project' };
      }
      store.projects.splice(idx, 1);
      return { status: 200 as const, projectId };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    broadcastEvent({ type: 'project:deleted', projectId: outcome.projectId });
    res.json({ deletedId: outcome.projectId });
  });

  app.get('/api/tasks', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = readStore();
    let list = store.tasks.slice();

    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const priority = typeof req.query.priority === 'string' ? req.query.priority : '';
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    if (status && VALID_STATUSES.has(status as TaskStatus)) {
      list = list.filter((t) => t.status === status);
    }
    if (priority && VALID_PRIORITIES.has(priority as TaskPriority)) {
      list = list.filter((t) => t.priority === priority);
    }
    if (projectId) {
      list = list.filter((t) => t.projectId === projectId);
    }
    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.code.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q),
      );
    }

    list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ tasks: list });
  });

  app.post('/api/tasks', requireAuth, async (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    if (!isPlainObject(req.body)) {
      res.status(400).json({ error: 'Invalid request payload' });
      return;
    }

    const title = sanitizeText(req.body.title, 140);
    const description = sanitizeText(req.body.description, 2000);
    const status = (req.body.status ?? 'todo') as TaskStatus;
    const priority = (req.body.priority ?? 'medium') as TaskPriority;
    const projectId = sanitizeText(req.body.projectId, 64);
    const assigneeIdRaw = req.body.assigneeId === null || req.body.assigneeId === '' ? null : sanitizeText(req.body.assigneeId, 64);
    const dueDateRaw = req.body.dueDate === null || req.body.dueDate === '' ? null : sanitizeText(req.body.dueDate, 16);

    if (title.length < 1) {
      res.status(400).json({ error: 'Task title is required' });
      return;
    }
    if (!VALID_STATUSES.has(status)) {
      res.status(400).json({ error: 'Invalid task status' });
      return;
    }
    if (!VALID_PRIORITIES.has(priority)) {
      res.status(400).json({ error: 'Invalid task priority' });
      return;
    }
    if (dueDateRaw !== null && !DATE_REGEX.test(dueDateRaw)) {
      res.status(400).json({ error: 'Due date must be YYYY-MM-DD' });
      return;
    }

    const result = await withStoreLock((store) => {
      const project = store.projects.find((p) => p.id === projectId);
      if (!project) {
        return { status: 400 as const, error: 'Selected project does not exist' };
      }
      if (assigneeIdRaw !== null && !store.users.some((u) => u.id === assigneeIdRaw)) {
        return { status: 400 as const, error: 'Assigned user does not exist' };
      }
      store.taskSeq += 1;
      const nowIso = new Date().toISOString();
      const task = {
        id: `tsk_${crypto.randomUUID().slice(0, 8)}`,
        code: `${project.key}-${store.taskSeq}`,
        title,
        description,
        status,
        priority,
        projectId: project.id,
        assigneeId: assigneeIdRaw,
        createdBy: actor.id,
        dueDate: dueDateRaw,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.tasks.unshift(task);
      const entry = appendActivity(
        store,
        { id: actor.id, name: actor.name },
        'created',
        'task',
        task.id,
        `Created ${task.code}: ${task.title}`,
      );
      return { status: 201 as const, task, entry };
    });

    if (result.status !== 201) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    broadcastEvent({ type: 'task:created', task: result.task });
    broadcastEvent({ type: 'activity:logged', entry: result.entry });
    res.status(201).json({ task: result.task });
  });

  app.patch('/api/tasks/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const taskId = sanitizeText(req.params.id, 64);
    if (!isPlainObject(req.body)) {
      res.status(400).json({ error: 'Invalid request payload' });
      return;
    }

    const allowedKeysForOwnerOrAdmin = new Set([
      'title',
      'description',
      'status',
      'priority',
      'projectId',
      'assigneeId',
      'dueDate',
    ]);
    const allowedKeysForAssignee = new Set(['status', 'description']);
    const incomingKeys = Object.keys(req.body);
    if (incomingKeys.length === 0) {
      res.status(400).json({ error: 'No fields provided to update' });
      return;
    }

    const outcome = await withStoreLock((store) => {
      const task = store.tasks.find((t) => t.id === taskId);
      if (!task) {
        return { status: 404 as const, error: 'Task not found' };
      }

      const isAdminOrCreator = actor.role === 'admin' || task.createdBy === actor.id;
      const isAssignee = task.assigneeId === actor.id;

      if (!isAdminOrCreator && !isAssignee) {
        return { status: 403 as const, error: 'You do not have permission to edit this task' };
      }

      if (!isAdminOrCreator && isAssignee) {
        const unauthorizedKey = incomingKeys.find((k) => !allowedKeysForAssignee.has(k));
        if (unauthorizedKey) {
          return {
            status: 403 as const,
            error: 'Assignees can only update task status and notes; ask the creator or admin to change other fields',
          };
        }
      } else {
        const unknownKey = incomingKeys.find((k) => !allowedKeysForOwnerOrAdmin.has(k));
        if (unknownKey) {
          return { status: 400 as const, error: `Unsupported field: ${unknownKey}` };
        }
      }

      const changes: string[] = [];

      if ('title' in req.body) {
        const title = sanitizeText(req.body.title, 140);
        if (title.length < 1) return { status: 400 as const, error: 'Title cannot be empty' };
        if (title !== task.title) {
          task.title = title;
          changes.push('title');
        }
      }

      if ('description' in req.body) {
        const description = sanitizeText(req.body.description, 2000);
        if (description !== task.description) {
          task.description = description;
          changes.push('description');
        }
      }

      if ('status' in req.body) {
        const nextStatus = req.body.status as TaskStatus;
        if (!VALID_STATUSES.has(nextStatus)) {
          return { status: 400 as const, error: 'Invalid status value' };
        }
        if (nextStatus !== task.status) {
          task.status = nextStatus;
          changes.push(`status -> ${nextStatus.replace('_', ' ')}`);
        }
      }

      if ('priority' in req.body) {
        const nextPriority = req.body.priority as TaskPriority;
        if (!VALID_PRIORITIES.has(nextPriority)) {
          return { status: 400 as const, error: 'Invalid priority value' };
        }
        if (nextPriority !== task.priority) {
          task.priority = nextPriority;
          changes.push(`priority -> ${nextPriority}`);
        }
      }

      if ('projectId' in req.body) {
        const nextProjectId = sanitizeText(req.body.projectId, 64);
        const project = store.projects.find((p) => p.id === nextProjectId);
        if (!project) return { status: 400 as const, error: 'Target project does not exist' };
        if (nextProjectId !== task.projectId) {
          task.projectId = nextProjectId;
          changes.push(`moved to ${project.name}`);
        }
      }

      if ('assigneeId' in req.body) {
        const nextAssignee =
          req.body.assigneeId === null || req.body.assigneeId === ''
            ? null
            : sanitizeText(req.body.assigneeId, 64);
        if (nextAssignee !== null && !store.users.some((u) => u.id === nextAssignee)) {
          return { status: 400 as const, error: 'Selected assignee does not exist' };
        }
        if (nextAssignee !== task.assigneeId) {
          task.assigneeId = nextAssignee;
          changes.push('assignee');
        }
      }

      if ('dueDate' in req.body) {
        const nextDueDate =
          req.body.dueDate === null || req.body.dueDate === ''
            ? null
            : sanitizeText(req.body.dueDate, 16);
        if (nextDueDate !== null && !DATE_REGEX.test(nextDueDate)) {
          return { status: 400 as const, error: 'Due date must be YYYY-MM-DD' };
        }
        if (nextDueDate !== task.dueDate) {
          task.dueDate = nextDueDate;
          changes.push('due date');
        }
      }

      task.updatedAt = new Date().toISOString();
      const summary =
        changes.length > 0
          ? `Updated ${task.code} (${changes.join(', ')})`
          : `Updated ${task.code}`;
      const entry = appendActivity(
        store,
        { id: actor.id, name: actor.name },
        'updated',
        'task',
        task.id,
        summary,
      );

      return { status: 200 as const, task: { ...task }, entry };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    broadcastEvent({ type: 'task:updated', task: outcome.task });
    broadcastEvent({ type: 'activity:logged', entry: outcome.entry });
    res.json({ task: outcome.task });
  });

  app.delete('/api/tasks/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const actor = req.authUser!;
    const taskId = sanitizeText(req.params.id, 64);

    const outcome = await withStoreLock((store) => {
      const idx = store.tasks.findIndex((t) => t.id === taskId);
      if (idx === -1) return { status: 404 as const, error: 'Task not found' };
      const task = store.tasks[idx];
      if (actor.role !== 'admin' && task.createdBy !== actor.id) {
        return { status: 403 as const, error: 'Only the task creator or a workspace admin can delete this task' };
      }
      store.tasks.splice(idx, 1);
      const entry = appendActivity(
        store,
        { id: actor.id, name: actor.name },
        'deleted',
        'task',
        task.id,
        `Deleted ${task.code}: ${task.title}`,
      );
      return { status: 200 as const, taskId: task.id, entry };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    broadcastEvent({ type: 'task:deleted', taskId: outcome.taskId });
    broadcastEvent({ type: 'activity:logged', entry: outcome.entry });
    res.json({ deletedId: outcome.taskId });
  });

  app.get('/api/activity', requireAuth, (_req: AuthenticatedRequest, res) => {
    res.json({ activity: readStore().activity.slice(0, 50) });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Cadence server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
