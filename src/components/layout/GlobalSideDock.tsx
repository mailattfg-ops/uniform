'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import {
  Bell,
  CheckSquare,
  Check,
  CheckCheck,
  History,
  Plus,
  X,
  Calendar,
  ArrowUpRight,
  Trash2,
  RotateCcw,
  Clock,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ListTodo,
} from 'lucide-react';

interface UserTask {
  id: number | string;
  user_id: string;
  title: string;
  description?: string | null;
  category: string;
  priority: 'urgent' | 'high' | 'normal' | string;
  due_date?: string | null;
  source_type: string;
  link?: string | null;
  is_completed: boolean;
  completed_at?: string | null;
  created_at?: string;
}

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message?: string | null;
  link?: string | null;
  actor_name?: string | null;
  read_at?: string | null;
  created_at: string;
}

type DockTab = 'notifications' | 'tasks' | 'todo';
type SubView = 'active' | 'history';

const POLL_MS = 60_000;

function formatRelativeTime(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function formatDueBadge(dueStr: string | null | undefined, todayStr: string): {
  label: string;
  tone: 'overdue' | 'today' | 'soon' | 'normal';
} | null {
  if (!dueStr) return null;
  const d = String(dueStr).slice(0, 10);
  if (d < todayStr) {
    return { label: `Overdue · ${d}`, tone: 'overdue' };
  }
  if (d === todayStr) {
    return { label: 'Today', tone: 'today' };
  }
  const diffDays = Math.round(
    (new Date(d + 'T00:00:00').getTime() - new Date(todayStr + 'T00:00:00').getTime()) / 86400000
  );
  if (diffDays === 1) return { label: 'Tomorrow', tone: 'soon' };
  if (diffDays <= 7) return { label: `In ${diffDays}d`, tone: 'soon' };
  return {
    label: new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
    tone: 'normal',
  };
}

export function GlobalSideDock() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('tasks');

  // Shared tasks from /api/tasks (split into Calendar Tasks vs Manual To-Do List)
  const [activeAll, setActiveAll] = useState<UserTask[]>([]);
  const [historyAll, setHistoryAll] = useState<UserTask[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);

  // Calendar Tasks tab state
  const [tasksView, setTasksView] = useState<SubView>('active');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);

  // Manual To-Do List tab state
  const [todoView, setTodoView] = useState<SubView>('active');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newDueDate, setNewDueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newPriority, setNewPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [isSavingTodo, setIsSavingTodo] = useState(false);

  // Notifications tab state
  const [notifView, setNotifView] = useState<'unread' | 'history'>('unread');
  const [unread, setUnread] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read_at),
    [notifications]
  );
  const historyNotifications = useMemo(
    () => notifications.filter((n) => Boolean(n.read_at)),
    [notifications]
  );

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const calendarTasksActive = useMemo(
    () => activeAll.filter((t) => t.source_type !== 'manual'),
    [activeAll]
  );
  const calendarTasksHistory = useMemo(
    () => historyAll.filter((t) => t.source_type !== 'manual'),
    [historyAll]
  );

  const manualTodoActive = useMemo(
    () => activeAll.filter((t) => t.source_type === 'manual'),
    [activeAll]
  );
  const manualTodoHistory = useMemo(
    () => historyAll.filter((t) => t.source_type === 'manual'),
    [historyAll]
  );

  const refreshUnreadCount = useCallback(async () => {
    try {
      const res = await api.get('/notifications/unread-count');
      setUnread(res.data?.unread || 0);
    } catch {
      /* ignore when unauthenticated */
    }
  }, []);

  const loadTasks = useCallback(async () => {
    setLoadingTasks(true);
    try {
      const res = await api.get('/tasks');
      setActiveAll(res.data?.active || []);
      setHistoryAll(res.data?.history || []);
    } catch {
      /* ignore */
    } finally {
      setLoadingTasks(false);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setLoadingNotifs(true);
    try {
      const res = await api.get('/notifications?limit=50');
      setNotifications(res.data?.items || []);
      setUnread(res.data?.unread || 0);
    } catch {
      /* ignore */
    } finally {
      setLoadingNotifs(false);
    }
  }, []);

  useEffect(() => {
    refreshUnreadCount();
    loadTasks();

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshUnreadCount();
        loadTasks();
      }
    }, POLL_MS);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshUnreadCount();
        loadTasks();
      }
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [refreshUnreadCount, loadTasks]);

  useEffect(() => {
    const onOpenDock = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: DockTab }>).detail;
      const targetTab: DockTab = detail?.tab || 'tasks';
      setActiveTab(targetTab);
      setIsOpen(true);
      if (targetTab === 'notifications') {
        loadNotifications();
      } else {
        loadTasks();
      }
    };
    window.addEventListener('open-global-side-dock', onOpenDock);
    return () => window.removeEventListener('open-global-side-dock', onOpenDock);
  }, [loadNotifications, loadTasks]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen]);

  const openDockTo = (tab: DockTab) => {
    if (isOpen && activeTab === tab) {
      setIsOpen(false);
      return;
    }
    setActiveTab(tab);
    setIsOpen(true);
    if (tab === 'notifications') {
      loadNotifications();
    } else {
      loadTasks();
    }
  };

  // Month Calendar cells for Tasks tab
  const calendarGrid = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const tasksByDate = new Map<string, number>();
    calendarTasksActive.forEach((t) => {
      if (t.due_date) {
        const d = String(t.due_date).slice(0, 10);
        tasksByDate.set(d, (tasksByDate.get(d) || 0) + 1);
      }
    });

    const cells: { dateStr: string | null; dayNum: number | null; count: number }[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ dateStr: null, dayNum: null, count: 0 });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      const dateStr = `${year}-${mm}-${dd}`;
      cells.push({
        dateStr,
        dayNum: day,
        count: tasksByDate.get(dateStr) || 0,
      });
    }
    return cells;
  }, [calendarMonth, calendarTasksActive]);

  const visibleCalendarTasks = useMemo(() => {
    if (tasksView === 'history') {
      return calendarTasksHistory;
    }
    if (!selectedCalendarDate) return calendarTasksActive;
    return calendarTasksActive.filter(
      (t) => t.due_date && String(t.due_date).slice(0, 10) === selectedCalendarDate
    );
  }, [tasksView, calendarTasksActive, calendarTasksHistory, selectedCalendarDate]);

  const handleToggleTask = async (task: UserTask) => {
    const nowIso = new Date().toISOString();
    const markingDone = !task.is_completed;

    if (markingDone) {
      setActiveAll((prev) => prev.filter((t) => t.id !== task.id));
      setHistoryAll((prev) => [{ ...task, is_completed: true, completed_at: nowIso }, ...prev]);
    } else {
      setHistoryAll((prev) => prev.filter((t) => t.id !== task.id));
      setActiveAll((prev) => {
        const next = [...prev, { ...task, is_completed: false, completed_at: null }];
        return next.sort((a, b) => {
          const hasA = Boolean(a.due_date);
          const hasB = Boolean(b.due_date);
          if (hasA && hasB) {
            const cmp = String(a.due_date).localeCompare(String(b.due_date));
            if (cmp !== 0) return cmp;
          } else if (hasA !== hasB) {
            return hasA ? -1 : 1;
          }
          return 0;
        });
      });
    }

    try {
      await api.patch(`/tasks/${task.id}/toggle`);
      loadTasks();
    } catch {
      toast.error('Failed to update');
      loadTasks();
    }
  };

  const handleCreateTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setIsSavingTodo(true);
    try {
      await api.post('/tasks', {
        title: newTitle.trim(),
        description: newDescription.trim() || null,
        due_date: newDueDate || null,
        priority: newPriority,
        category: 'personal',
      });
      setNewTitle('');
      setNewDescription('');
      setNewPriority('normal');
      setShowAddForm(false);
      toast.success('Added to your To-Do list');
      await loadTasks();
    } catch {
      toast.error('Failed to add To-Do');
    } finally {
      setIsSavingTodo(false);
    }
  };

  const handleDeleteTask = async (taskId: number | string) => {
    setActiveAll((prev) => prev.filter((t) => t.id !== taskId));
    setHistoryAll((prev) => prev.filter((t) => t.id !== taskId));
    try {
      await api.delete(`/tasks/${taskId}`);
    } catch {
      toast.error('Failed to delete');
      loadTasks();
    }
  };

  const openNotification = async (n: NotificationItem) => {
    setIsOpen(false);
    if (!n.read_at) {
      setNotifications((list) =>
        list.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x))
      );
      setUnread((c) => Math.max(0, c - 1));
      api.put(`/notifications/${n.id}/read`).catch(() => {});
    }
    if (n.link) router.push(n.link);
  };

  const markAllNotificationsRead = async () => {
    setNotifications((list) =>
      list.map((x) => ({ ...x, read_at: x.read_at || new Date().toISOString() }))
    );
    setUnread(0);
    api.put('/notifications/read-all').catch(() => {});
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]"
          onClick={() => setIsOpen(false)}
        />
      )}

      <div
        className={`fixed right-0 top-20 bottom-6 z-50 flex items-start transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : 'translate-x-[calc(100%-44px)]'
        }`}
      >
        {/* Unified Brand-Colored 3-Tab Pull-Out Edge Rail */}
        <div className="w-11 shrink-0 mt-6 bg-[#C82A2B] text-white border-l border-y border-[#9E1B1D] rounded-l-2xl shadow-[-6px_6px_22px_rgba(200,42,43,0.28)] overflow-hidden divide-y divide-white/15 flex flex-col">
          {/* 1. Notifications */}
          <button
            type="button"
            onClick={() => openDockTo('notifications')}
            title="Notifications"
            className={`w-full py-3.5 px-1 flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
              isOpen && activeTab === 'notifications'
                ? 'bg-[#9E1B1D] text-white'
                : 'text-white/90 hover:bg-[#A81D1E] hover:text-white'
            }`}
          >
            <div className="relative">
              <Bell size={15} strokeWidth={2.25} />
              {unread > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-white text-[#C82A2B] font-black text-[8px] flex items-center justify-center shadow-xs">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </div>
            <span className="[writing-mode:vertical-rl] text-[8.5px] font-black uppercase tracking-[0.18em] rotate-180">
              Alerts
            </span>
          </button>

          {/* 2. Tasks & Calendar */}
          <button
            type="button"
            onClick={() => openDockTo('tasks')}
            title="Scheduled Tasks & Calendar"
            className={`w-full py-3.5 px-1 flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
              isOpen && activeTab === 'tasks'
                ? 'bg-[#9E1B1D] text-white'
                : 'text-white/90 hover:bg-[#A81D1E] hover:text-white'
            }`}
          >
            <div className="relative">
              <Calendar size={15} strokeWidth={2.25} />
              {calendarTasksActive.length > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-white text-[#C82A2B] font-black text-[8px] flex items-center justify-center shadow-xs">
                  {calendarTasksActive.length > 99 ? '99+' : calendarTasksActive.length}
                </span>
              )}
            </div>
            <span className="[writing-mode:vertical-rl] text-[8.5px] font-black uppercase tracking-[0.18em] rotate-180">
              Tasks
            </span>
          </button>

          {/* 3. Personal To-Do List */}
          <button
            type="button"
            onClick={() => openDockTo('todo')}
            title="Personal To-Do List"
            className={`w-full py-3.5 px-1 flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
              isOpen && activeTab === 'todo'
                ? 'bg-[#9E1B1D] text-white'
                : 'text-white/90 hover:bg-[#A81D1E] hover:text-white'
            }`}
          >
            <div className="relative">
              <ListTodo size={15} strokeWidth={2.25} />
              {manualTodoActive.length > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-white text-[#C82A2B] font-black text-[8px] flex items-center justify-center shadow-xs">
                  {manualTodoActive.length > 99 ? '99+' : manualTodoActive.length}
                </span>
              )}
            </div>
            <span className="[writing-mode:vertical-rl] text-[8.5px] font-black uppercase tracking-[0.18em] rotate-180">
              To-Do
            </span>
          </button>
        </div>

        {/* Slide-Out Drawer Panel */}
        <div className="w-[360px] sm:w-[430px] h-full bg-white/95 backdrop-blur-md border-l border-y border-zinc-200 rounded-l-3xl shadow-2xl flex flex-col overflow-hidden text-zinc-900">
          {/* Header */}
          <div className="p-4 px-5 border-b border-zinc-100 bg-[#fdfbf7] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#C82A2B]/15 text-[#C82A2B] flex items-center justify-center">
                {activeTab === 'notifications' ? (
                  <Bell size={18} />
                ) : activeTab === 'tasks' ? (
                  <Calendar size={18} />
                ) : (
                  <ListTodo size={18} />
                )}
              </div>
              <div>
                <h3 className="text-sm font-black italic tracking-tight text-zinc-900">
                  {activeTab === 'notifications'
                    ? 'Notifications'
                    : activeTab === 'tasks'
                      ? 'Scheduled Tasks & Calendar'
                      : 'My To-Do List'}
                </h3>
                <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">
                  {activeTab === 'notifications'
                    ? `${unread} unread alerts`
                    : activeTab === 'tasks'
                      ? `${calendarTasksActive.length} scheduled · ${calendarTasksHistory.length} done`
                      : `${manualTodoActive.length} pending · ${manualTodoHistory.length} done`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-400 hover:text-zinc-700 transition-all cursor-pointer"
              title="Close"
            >
              <X size={15} />
            </button>
          </div>

          {/* 3 Main Tabs Bar */}
          <div className="px-4 py-2.5 bg-white border-b border-zinc-100 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('notifications');
                loadNotifications();
              }}
              className={`flex-1 py-1.5 px-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                activeTab === 'notifications'
                  ? 'bg-[#C82A2B] text-white shadow-xs'
                  : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'
              }`}
            >
              Notifications {unread > 0 ? `(${unread})` : ''}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('tasks');
                loadTasks();
              }}
              className={`flex-1 py-1.5 px-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                activeTab === 'tasks'
                  ? 'bg-[#C82A2B] text-white shadow-xs'
                  : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'
              }`}
            >
              Tasks ({calendarTasksActive.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('todo');
                loadTasks();
              }}
              className={`flex-1 py-1.5 px-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                activeTab === 'todo'
                  ? 'bg-[#C82A2B] text-white shadow-xs'
                  : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'
              }`}
            >
              To-Do ({manualTodoActive.length})
            </button>
          </div>

          {/* =============================================================== */}
          {/* TAB 1: NOTIFICATIONS                                            */}
          {/* =============================================================== */}
          {activeTab === 'notifications' && (
            <>
              <div className="px-4 py-2.5 bg-zinc-50/70 border-b border-zinc-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setNotifView('unread')}
                    className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
                      notifView === 'unread'
                        ? 'bg-zinc-900 text-white'
                        : 'bg-white border border-zinc-200 text-zinc-500'
                    }`}
                  >
                    Unread ({unreadNotifications.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifView('history')}
                    className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
                      notifView === 'history'
                        ? 'bg-zinc-900 text-white'
                        : 'bg-white border border-zinc-200 text-zinc-500'
                    }`}
                  >
                    History ({historyNotifications.length})
                  </button>
                </div>
                {notifView === 'unread' && unread > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-[#9E1B1D] hover:underline cursor-pointer"
                  >
                    <CheckCheck size={12} />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 custom-scrollbar">
                {(() => {
                  const list = notifView === 'unread' ? unreadNotifications : historyNotifications;
                  if (loadingNotifs && notifications.length === 0) {
                    return (
                      <div className="py-12 text-center text-xs text-zinc-400 font-bold">
                        Loading notifications...
                      </div>
                    );
                  }
                  if (list.length === 0) {
                    return (
                      <div className="py-12 text-center text-zinc-400">
                        <AlertCircle size={28} className="mx-auto mb-2 opacity-40" />
                        <p className="text-xs font-bold text-zinc-700">
                          {notifView === 'unread' ? 'All caught up!' : 'No notification history yet'}
                        </p>
                        <p className="text-[10px] text-zinc-400 mt-0.5">
                          {notifView === 'unread'
                            ? 'No unread notifications right now.'
                            : 'Read notifications appear here.'}
                        </p>
                      </div>
                    );
                  }
                  return list.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => openNotification(n)}
                      className={`w-full text-left px-4 py-3 hover:bg-zinc-50 transition flex items-start gap-2.5 cursor-pointer ${
                        !n.read_at ? 'bg-[#FFF1F1]/45' : ''
                      }`}
                    >
                      <span
                        className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                          !n.read_at ? 'bg-[#C82A2B]' : 'bg-zinc-300'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-zinc-900 leading-snug">{n.title}</p>
                        {n.message && (
                          <p className="text-[11px] text-zinc-600 mt-0.5 line-clamp-2">
                            {n.message}
                          </p>
                        )}
                        <p className="text-[10px] text-zinc-400 mt-1">
                          {formatRelativeTime(n.created_at)}
                        </p>
                      </div>
                    </button>
                  ));
                })()}
              </div>
            </>
          )}

          {/* =============================================================== */}
          {/* TAB 2: TASKS WITH CALENDAR                                      */}
          {/* =============================================================== */}
          {activeTab === 'tasks' && (
            <>
              {/* Interactive Month Calendar */}
              <div className="p-3.5 bg-zinc-50/70 border-b border-zinc-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth(
                        (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                      )
                    }
                    className="p-1 rounded-lg bg-white border border-zinc-200 text-zinc-600 hover:text-zinc-900 cursor-pointer"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-800">
                    {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth(
                        (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                      )
                    }
                    className="p-1 rounded-lg bg-white border border-zinc-200 text-zinc-600 hover:text-zinc-900 cursor-pointer"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[9px] font-black text-zinc-400 uppercase">
                  {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                    <div key={d} className="py-0.5">{d}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {calendarGrid.map((cell, i) => {
                    if (!cell.dateStr || !cell.dayNum) {
                      return <div key={`empty-${i}`} className="h-8" />;
                    }
                    const isToday = cell.dateStr === todayStr;
                    const isSelected = selectedCalendarDate === cell.dateStr;
                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() =>
                          setSelectedCalendarDate(isSelected ? null : cell.dateStr)
                        }
                        className={`h-8 rounded-lg text-[11px] font-bold flex flex-col items-center justify-center relative transition-all cursor-pointer border ${
                          isSelected
                            ? 'bg-[#C82A2B] text-white border-[#C82A2B]'
                            : isToday
                              ? 'bg-amber-50 text-amber-800 border-amber-300'
                              : 'bg-white text-zinc-700 border-zinc-200/70 hover:border-[#C82A2B]/40'
                        }`}
                      >
                        <span className="leading-none">{cell.dayNum}</span>
                        {cell.count > 0 && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                              isSelected ? 'bg-white' : 'bg-emerald-500'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Active / History toggle + Clear Date Filter */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setTasksView('active')}
                      className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
                        tasksView === 'active'
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white border border-zinc-200 text-zinc-500'
                      }`}
                    >
                      Upcoming ({calendarTasksActive.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTasksView('history')}
                      className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
                        tasksView === 'history'
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white border border-zinc-200 text-zinc-500'
                      }`}
                    >
                      History ({calendarTasksHistory.length})
                    </button>
                  </div>
                  {selectedCalendarDate && tasksView === 'active' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCalendarDate(null)}
                      className="text-[9px] font-black uppercase text-[#C82A2B] hover:underline cursor-pointer"
                    >
                      Show All Dates
                    </button>
                  )}
                </div>
              </div>

              {/* Tasks List */}
              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 custom-scrollbar">
                {loadingTasks && activeAll.length === 0 ? (
                  <div className="py-10 text-center text-xs text-zinc-400 font-bold">
                    Loading calendar tasks...
                  </div>
                ) : visibleCalendarTasks.length === 0 ? (
                  <div className="py-10 text-center text-zinc-400">
                    <Calendar size={28} className="mx-auto mb-2 opacity-50 text-emerald-500" />
                    <p className="text-xs font-bold text-zinc-800">
                      {tasksView === 'history' ? 'No completed tasks yet' : 'No scheduled tasks'}
                    </p>
                    <p className="text-[10px] text-zinc-400 mt-0.5">
                      {selectedCalendarDate
                        ? `No deliveries scheduled for ${selectedCalendarDate}.`
                        : 'Upcoming delivery dates and milestones appear here.'}
                    </p>
                  </div>
                ) : tasksView === 'history' ? (
                  visibleCalendarTasks.map((task) => (
                    <div
                      key={task.id}
                      className="p-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 flex items-start gap-2.5"
                    >
                      <div className="mt-0.5 w-4 h-4 rounded-md bg-emerald-500 text-white flex items-center justify-center shrink-0">
                        <Check size={11} strokeWidth={3} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-bold text-zinc-500 line-through leading-snug">
                          {task.title}
                        </h4>
                        <div className="mt-1.5 flex items-center justify-between text-[9px] text-zinc-400">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={10} />
                            Done {task.completed_at ? formatRelativeTime(task.completed_at) : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleTask(task)}
                            className="inline-flex items-center gap-1 font-black uppercase text-[#C82A2B] hover:text-zinc-900 cursor-pointer"
                          >
                            <RotateCcw size={10} />
                            Reopen
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  visibleCalendarTasks.map((task, idx) => {
                    const dueBadge = formatDueBadge(task.due_date, todayStr);
                    return (
                      <div
                        key={task.id}
                        className={`p-3 rounded-2xl border transition-all bg-white shadow-2xs ${
                          idx === 0
                            ? 'border-[#C82A2B]/40 ring-1 ring-[#C82A2B]/10'
                            : 'border-zinc-200/80 hover:border-[#C82A2B]/40'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleToggleTask(task)}
                            title="Mark task done"
                            className="mt-0.5 shrink-0 w-4 h-4 rounded-md border-2 border-zinc-300 hover:border-emerald-600 bg-white flex items-center justify-center transition-colors cursor-pointer group"
                          >
                            <Check
                              size={10}
                              strokeWidth={3}
                              className="text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity"
                            />
                          </button>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1.5 mb-1">
                              <span className="text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600">
                                {task.category}
                              </span>
                              {dueBadge && (
                                <span
                                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-1 ${
                                    dueBadge.tone === 'overdue'
                                      ? 'bg-rose-50 text-rose-600 border border-rose-200'
                                      : dueBadge.tone === 'today'
                                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  }`}
                                >
                                  <Calendar size={9} />
                                  {dueBadge.label}
                                </span>
                              )}
                            </div>
                            <h4 className="text-xs font-bold text-zinc-900 leading-snug">
                              {task.title}
                            </h4>
                            {task.description && (
                              <p className="text-[10px] text-zinc-500 mt-0.5 line-clamp-2">
                                {task.description}
                              </p>
                            )}
                            {task.link && (
                              <div className="mt-2 pt-1.5 border-t border-zinc-100 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsOpen(false);
                                    router.push(task.link!);
                                  }}
                                  className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-[#C82A2B] hover:text-zinc-900 cursor-pointer"
                                >
                                  <span>Open</span>
                                  <ArrowUpRight size={10} />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {/* =============================================================== */}
          {/* TAB 3: MANUAL TO-DO LIST (+ HISTORY)                            */}
          {/* =============================================================== */}
          {activeTab === 'todo' && (
            <>
              <div className="p-3.5 bg-zinc-50/70 border-b border-zinc-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setTodoView('active')}
                      className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
                        todoView === 'active'
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white border border-zinc-200 text-zinc-500'
                      }`}
                    >
                      To-Do ({manualTodoActive.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTodoView('history')}
                      className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
                        todoView === 'history'
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white border border-zinc-200 text-zinc-500'
                      }`}
                    >
                      History ({manualTodoHistory.length})
                    </button>
                  </div>

                  {todoView === 'active' && (
                    <button
                      type="button"
                      onClick={() => setShowAddForm((prev) => !prev)}
                      className="px-2.5 py-1 rounded-lg bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs cursor-pointer"
                    >
                      <Plus size={12} strokeWidth={3} />
                      Add To-Do
                    </button>
                  )}
                </div>

                {todoView === 'active' && showAddForm && (
                  <form
                    onSubmit={handleCreateTodo}
                    className="p-3 bg-white rounded-2xl border border-[#C82A2B]/20 shadow-xs space-y-2.5"
                  >
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Enter your personal to-do..."
                      required
                      className="w-full px-3 py-2 text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                    />
                    <input
                      type="text"
                      value={newDescription}
                      onChange={(e) => setNewDescription(e.target.value)}
                      placeholder="Optional note..."
                      className="w-full px-3 py-1.5 text-[11px] font-medium bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={newDueDate}
                        onChange={(e) => setNewDueDate(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 text-[11px] font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                      />
                      <select
                        value={newPriority}
                        onChange={(e) =>
                          setNewPriority(e.target.value as 'normal' | 'high' | 'urgent')
                        }
                        className="px-2.5 py-1.5 text-[11px] font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                      >
                        <option value="normal">Normal</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                      <button
                        type="submit"
                        disabled={isSavingTodo}
                        className="px-3 py-1.5 bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase rounded-xl cursor-pointer disabled:opacity-50"
                      >
                        {isSavingTodo ? '...' : 'Save'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 custom-scrollbar">
                {todoView === 'history' ? (
                  manualTodoHistory.length === 0 ? (
                    <div className="py-12 text-center text-zinc-400">
                      <History size={28} className="mx-auto mb-2 opacity-50" />
                      <p className="text-xs font-bold text-zinc-700">No completed to-dos yet</p>
                      <p className="text-[10px] text-zinc-400 mt-0.5">
                        Tick off an item and it will appear here (most recent on top).
                      </p>
                    </div>
                  ) : (
                    manualTodoHistory.map((task) => (
                      <div
                        key={task.id}
                        className="p-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 flex items-start gap-2.5"
                      >
                        <div className="mt-0.5 w-4 h-4 rounded-md bg-emerald-500 text-white flex items-center justify-center shrink-0">
                          <Check size={11} strokeWidth={3} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-bold text-zinc-500 line-through leading-snug">
                            {task.title}
                          </h4>
                          <div className="mt-1.5 flex items-center justify-between text-[9px] text-zinc-400">
                            <span className="inline-flex items-center gap-1">
                              <Clock size={10} />
                              Done {task.completed_at ? formatRelativeTime(task.completed_at) : ''}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleToggleTask(task)}
                                className="inline-flex items-center gap-1 font-black uppercase text-[#C82A2B] hover:text-zinc-900 cursor-pointer"
                              >
                                <RotateCcw size={10} />
                                Reopen
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(task.id)}
                                className="text-zinc-300 hover:text-red-500 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )
                ) : manualTodoActive.length === 0 ? (
                  <div className="py-12 text-center text-zinc-400">
                    <CheckSquare size={28} className="mx-auto text-emerald-500 mb-2 opacity-70" />
                    <p className="text-xs font-bold text-zinc-900">Your To-Do List is Empty</p>
                    <p className="text-[10px] text-zinc-400 mt-0.5">
                      Click &quot;+ Add To-Do&quot; above to add a personal item.
                    </p>
                  </div>
                ) : (
                  manualTodoActive.map((task, idx) => {
                    const dueBadge = formatDueBadge(task.due_date, todayStr);
                    return (
                      <div
                        key={task.id}
                        className={`p-3 rounded-2xl border transition-all bg-white shadow-2xs ${
                          idx === 0
                            ? 'border-[#C82A2B]/40 ring-1 ring-[#C82A2B]/10'
                            : 'border-zinc-200/80 hover:border-[#C82A2B]/40'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleToggleTask(task)}
                            title="Mark as done"
                            className="mt-0.5 shrink-0 w-4 h-4 rounded-md border-2 border-zinc-300 hover:border-emerald-600 bg-white flex items-center justify-center transition-colors cursor-pointer group"
                          >
                            <Check
                              size={10}
                              strokeWidth={3}
                              className="text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity"
                            />
                          </button>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1.5 mb-1">
                              <div className="flex items-center gap-1">
                                {task.priority !== 'normal' && (
                                  <span
                                    className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded ${
                                      task.priority === 'urgent'
                                        ? 'bg-rose-100 text-rose-700'
                                        : 'bg-amber-100 text-amber-700'
                                    }`}
                                  >
                                    {task.priority}
                                  </span>
                                )}
                              </div>
                              {dueBadge && (
                                <span
                                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-1 ${
                                    dueBadge.tone === 'overdue'
                                      ? 'bg-rose-50 text-rose-600 border border-rose-200'
                                      : dueBadge.tone === 'today'
                                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                        : 'bg-zinc-50 text-zinc-500 border border-zinc-200'
                                  }`}
                                >
                                  <Calendar size={9} />
                                  {dueBadge.label}
                                </span>
                              )}
                            </div>

                            <h4 className="text-xs font-bold text-zinc-900 leading-snug">
                              {task.title}
                            </h4>
                            {task.description && (
                              <p className="text-[10px] text-zinc-500 mt-0.5 line-clamp-2">
                                {task.description}
                              </p>
                            )}

                            <div className="mt-2 pt-1.5 border-t border-zinc-100 flex justify-end">
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(task.id)}
                                className="text-zinc-300 hover:text-red-500 transition-colors cursor-pointer"
                                title="Delete to-do"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
