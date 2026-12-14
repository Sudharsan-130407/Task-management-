import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Columns3, List, Menu, Plus, Search, Wifi, WifiOff } from 'lucide-react';
import { ActivityView } from './components/ActivityView.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { Sidebar, type WorkspaceNav } from './components/Sidebar.tsx';
import { TaskBoardView } from './components/TaskBoardView.tsx';
import { TaskEditorDrawer } from './components/TaskEditorDrawer.tsx';
import { TaskListView } from './components/TaskListView.tsx';
import { TeamView } from './components/TeamView.tsx';
import { api, ApiError } from './lib/api.ts';
import { isTaskOverdue, PRIORITY_OPTIONS, STATUS_OPTIONS } from './lib/format.ts';
import type {
  ActivityEntry,
  Project,
  PublicUser,
  Task,
  TaskPriority,
  TaskStatus,
  UserRole,
  WsServerEvent,
} from './types.ts';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [wsState, setWsState] = useState<'connecting' | 'connected' | 'reconnecting'>('connecting');

  const [activeNav, setActiveNav] = useState<WorkspaceNav>({ type: 'all' });
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<'create' | 'edit'>('create');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const reconnectTimerRef = useRef<number | null>(null);

  const loadWorkspaceData = useCallback(async (authToken: string) => {
    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      const [tasksRes, projectsRes, usersRes, activityRes] = await Promise.all([
        api.listTasks(authToken),
        api.listProjects(authToken),
        api.listUsers(authToken),
        api.listActivity(authToken),
      ]);
      setTasks(tasksRes.tasks);
      setProjects(projectsRes.projects);
      setUsers(usersRes.users);
      setActivity(activityRes.activity);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setToken(null);
        setCurrentUser(null);
        return;
      }
      setWorkspaceError(err instanceof Error ? err.message : 'Unable to load workspace data');
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadWorkspaceData(token);
  }, [token, loadWorkspaceData]);

  useEffect(() => {
    if (!token) return;
    let disposed = false;
    let socket: WebSocket | null = null;
    let attempt = 0;

    function connect() {
      if (disposed || !token) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      setWsState(attempt === 0 ? 'connecting' : 'reconnecting');

      socket = new WebSocket(url);

      socket.onopen = () => {
        if (disposed) return;
        socket?.send(JSON.stringify({ type: 'auth', token }));
      };

      socket.onmessage = (evt) => {
        if (disposed) return;
        try {
          const event = JSON.parse(String(evt.data)) as WsServerEvent;
          switch (event.type) {
            case 'auth:ok': {
              const wasReconnect = attempt > 0;
              attempt = 0;
              setWsState('connected');
              setOnlineUserIds(event.onlineUserIds);
              if (wasReconnect && token) {
                void loadWorkspaceData(token);
              }
              break;
            }
            case 'auth:error':
              setWsState('reconnecting');
              break;
            case 'presence:update':
              setOnlineUserIds(event.onlineUserIds);
              break;
            case 'task:created':
              setTasks((prev) =>
                prev.some((t) => t.id === event.task.id) ? prev : [event.task, ...prev],
              );
              break;
            case 'task:updated':
              setTasks((prev) =>
                prev.map((t) => (t.id === event.task.id ? event.task : t)),
              );
              break;
            case 'task:deleted':
              setTasks((prev) => prev.filter((t) => t.id !== event.taskId));
              setSelectedTaskId((prev) => (prev === event.taskId ? null : prev));
              break;
            case 'project:created':
              setProjects((prev) =>
                prev.some((p) => p.id === event.project.id) ? prev : [...prev, event.project],
              );
              break;
            case 'project:deleted':
              setProjects((prev) => prev.filter((p) => p.id !== event.projectId));
              break;
            case 'user:joined':
              setUsers((prev) =>
                prev.some((u) => u.id === event.user.id) ? prev : [...prev, event.user],
              );
              break;
            case 'user:updated':
              setUsers((prev) =>
                prev.map((u) => (u.id === event.user.id ? event.user : u)),
              );
              setCurrentUser((prev) => (prev && prev.id === event.user.id ? event.user : prev));
              break;
            case 'activity:logged':
              setActivity((prev) =>
                prev.some((a) => a.id === event.entry.id)
                  ? prev
                  : [event.entry, ...prev].slice(0, 50),
              );
              break;
          }
        } catch {
          // Ignore malformed WS frames
        }
      };

      socket.onclose = () => {
        if (disposed) return;
        setWsState('reconnecting');
        attempt += 1;
        const delayMs = Math.min(1000 * 2 ** Math.min(attempt - 1, 4), 15_000);
        reconnectTimerRef.current = window.setTimeout(connect, delayMs);
      };
    }

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      socket?.close();
    };
  }, [token, loadWorkspaceData]);

  const projectsById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects],
  );
  const usersById = useMemo(
    () => new Map(users.map((u) => [u.id, u])),
    [users],
  );

  const scopedTasks = useMemo(() => {
    if (!currentUser) return [];
    if (activeNav.type === 'mine') {
      return tasks.filter((t) => t.createdBy === currentUser.id);
    }
    if (activeNav.type === 'assigned') {
      return tasks.filter((t) => t.assigneeId === currentUser.id);
    }
    if (activeNav.type === 'project') {
      return tasks.filter((t) => t.projectId === activeNav.projectId);
    }
    return tasks;
  }, [tasks, activeNav, currentUser]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedTasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (q) {
        const matches =
          t.title.toLowerCase().includes(q) ||
          t.code.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [scopedTasks, statusFilter, priorityFilter, searchQuery]);

  const selectedTask = useMemo(
    () => (selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) ?? null : null),
    [tasks, selectedTaskId],
  );

  if (!token || !currentUser) {
    return (
      <AuthScreen
        onAuthenticated={(newToken, user) => {
          setToken(newToken);
          setCurrentUser(user);
          setActiveNav({ type: 'all' });
        }}
      />
    );
  }

  const totalCount = scopedTasks.length;
  const inProgressCount = scopedTasks.filter((t) => t.status === 'in_progress').length;
  const completedCount = scopedTasks.filter((t) => t.status === 'done').length;
  const overdueCount = scopedTasks.filter(isTaskOverdue).length;

  let breadcrumbSection = 'All Tasks';
  if (activeNav.type === 'mine') breadcrumbSection = 'Created by Me';
  else if (activeNav.type === 'assigned') breadcrumbSection = 'Assigned to Me';
  else if (activeNav.type === 'activity') breadcrumbSection = 'Activity Feed';
  else if (activeNav.type === 'team') breadcrumbSection = 'Team & Roles';
  else if (activeNav.type === 'project') {
    breadcrumbSection = projectsById.get(activeNav.projectId)?.name ?? 'Project';
  }

  const isTaskView =
    activeNav.type === 'all' ||
    activeNav.type === 'mine' ||
    activeNav.type === 'assigned' ||
    activeNav.type === 'project';

  const hasActiveFilters =
    searchQuery.trim().length > 0 || statusFilter !== 'all' || priorityFilter !== 'all';

  async function handleQuickStatusChange(taskId: string, status: TaskStatus) {
    if (!token) return;
    setWorkspaceError(null);
    try {
      const res = await api.updateTask(token, taskId, { status });
      setTasks((prev) => prev.map((t) => (t.id === res.task.id ? res.task : t)));
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Unable to update task status');
    }
  }

  async function handleCreateTask(payload: {
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    projectId: string;
    assigneeId: string | null;
    dueDate: string | null;
  }) {
    if (!token) return;
    const res = await api.createTask(token, payload);
    setTasks((prev) => (prev.some((t) => t.id === res.task.id) ? prev : [res.task, ...prev]));
  }

  async function handleUpdateTask(
    taskId: string,
    payload: Partial<{
      title: string;
      description: string;
      status: TaskStatus;
      priority: TaskPriority;
      projectId: string;
      assigneeId: string | null;
      dueDate: string | null;
    }>,
  ) {
    if (!token) return;
    const res = await api.updateTask(token, taskId, payload);
    setTasks((prev) => prev.map((t) => (t.id === res.task.id ? res.task : t)));
  }

  async function handleDeleteTask(taskId: string) {
    if (!token) return;
    await api.deleteTask(token, taskId);
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  }

  async function handleCreateProject(data: { name: string; key: string; description: string }) {
    if (!token) return;
    const res = await api.createProject(token, data);
    setProjects((prev) => (prev.some((p) => p.id === res.project.id) ? prev : [...prev, res.project]));
    setActiveNav({ type: 'project', projectId: res.project.id });
  }

  async function handleDeleteProject(projectId: string) {
    if (!token) return;
    setWorkspaceError(null);
    try {
      await api.deleteProject(token, projectId);
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      if (activeNav.type === 'project' && activeNav.projectId === projectId) {
        setActiveNav({ type: 'all' });
      }
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Unable to delete project');
    }
  }

  async function handleChangeRole(userId: string, role: UserRole) {
    if (!token) return;
    const res = await api.updateUserRole(token, userId, role);
    setUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
    if (currentUser && res.user.id === currentUser.id) {
      setCurrentUser(res.user);
    }
  }

  function handleSignOut() {
    setToken(null);
    setCurrentUser(null);
    setTasks([]);
    setProjects([]);
    setUsers([]);
    setActivity([]);
    setOnlineUserIds([]);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <Sidebar
        currentUser={currentUser}
        projects={projects}
        tasks={tasks}
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        onCreateProject={handleCreateProject}
        onDeleteProject={handleDeleteProject}
        onSignOut={handleSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline">Workspace</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {breadcrumbSection}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap"
              title={
                wsState === 'connected'
                  ? 'WebSocket live sync active'
                  : 'Reconnecting to live sync server'
              }
            >
              {wsState === 'connected' ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Live Sync</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  <span>Reconnecting</span>
                </>
              )}
            </div>

            <button
              type="button"
              disabled={projects.length === 0}
              onClick={() => {
                setEditorMode('create');
                setSelectedTaskId(null);
                setEditorOpen(true);
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Task</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto space-y-6">
          {workspaceError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center justify-between gap-4"
            >
              <span>{workspaceError}</span>
              <button
                type="button"
                onClick={() => setWorkspaceError(null)}
                className="text-xs font-semibold text-red-800 hover:underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {isTaskView && (
            <>
              <section
                aria-label="Task summary metrics"
                className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200"
              >
                <div className="px-5 py-4 border-r border-slate-200 lg:border-r-0">
                  <p className="text-xs font-medium text-slate-500">Total Tasks</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {totalCount}
                  </p>
                </div>
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-slate-500">In Progress</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
                    {inProgressCount}
                  </p>
                </div>
                <div className="px-5 py-4 border-r border-slate-200 lg:border-r-0">
                  <p className="text-xs font-medium text-slate-500">Completed</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                    {completedCount}
                  </p>
                </div>
                <div className="px-5 py-4">
                  <p className="text-xs font-medium text-slate-500">Overdue</p>
                  <p
                    className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                      overdueCount > 0 ? 'text-red-600' : 'text-slate-900'
                    }`}
                  >
                    {overdueCount}
                  </p>
                </div>
              </section>

              <section aria-label="Task filters and display controls" className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative flex-1 max-w-sm">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      aria-label="Search tasks"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search tasks by title or code..."
                      className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Filter by status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as TaskStatus | 'all')}
                      className="min-h-[40px] flex-1 sm:flex-none rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="all">All Statuses</option>
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter by priority"
                      value={priorityFilter}
                      onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
                      className="min-h-[40px] flex-1 sm:flex-none rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="all">All Priorities</option>
                      {PRIORITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="inline-flex items-center self-start md:self-auto p-1 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      viewMode === 'list'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('board')}
                    className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      viewMode === 'board'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Columns3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Board</span>
                  </button>
                </div>
              </section>

              {loadingWorkspace ? (
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                  {[1, 2, 3, 4].map((row) => (
                    <div key={row} className="px-4 py-4 flex items-center justify-between gap-4 animate-pulse">
                      <div className="flex items-center gap-4 flex-1">
                        <div className="h-4 w-16 bg-slate-200 rounded" />
                        <div className="h-4 w-56 bg-slate-200 rounded" />
                      </div>
                      <div className="h-4 w-24 bg-slate-200 rounded hidden sm:block" />
                    </div>
                  ))}
                </div>
              ) : viewMode === 'list' ? (
                <TaskListView
                  tasks={filteredTasks}
                  projectsById={projectsById}
                  usersById={usersById}
                  currentUser={currentUser}
                  onSelectTask={(task) => {
                    setSelectedTaskId(task.id);
                    setEditorMode('edit');
                    setEditorOpen(true);
                  }}
                  onQuickStatusChange={handleQuickStatusChange}
                  onCreateTaskClick={() => {
                    setEditorMode('create');
                    setSelectedTaskId(null);
                    setEditorOpen(true);
                  }}
                  hasActiveFilters={hasActiveFilters}
                  onClearFilters={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setPriorityFilter('all');
                  }}
                />
              ) : (
                <TaskBoardView
                  tasks={filteredTasks}
                  projectsById={projectsById}
                  usersById={usersById}
                  currentUser={currentUser}
                  onSelectTask={(task) => {
                    setSelectedTaskId(task.id);
                    setEditorMode('edit');
                    setEditorOpen(true);
                  }}
                  onQuickStatusChange={handleQuickStatusChange}
                />
              )}
            </>
          )}

          {activeNav.type === 'activity' && <ActivityView entries={activity} />}

          {activeNav.type === 'team' && (
            <TeamView
              users={users}
              onlineUserIds={onlineUserIds}
              currentUser={currentUser}
              onChangeRole={handleChangeRole}
            />
          )}
        </main>
      </div>

      <TaskEditorDrawer
        open={editorOpen}
        mode={editorMode}
        task={selectedTask}
        defaultProjectId={
          activeNav.type === 'project' ? activeNav.projectId : projects[0]?.id ?? ''
        }
        projects={projects}
        users={users}
        currentUser={currentUser}
        onClose={() => setEditorOpen(false)}
        onCreate={handleCreateTask}
        onUpdate={handleUpdateTask}
        onDelete={handleDeleteTask}
      />
    </div>
  );
}
