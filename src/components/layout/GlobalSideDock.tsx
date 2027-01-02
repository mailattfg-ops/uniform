'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import toast from '@/components/ui/toast';
import {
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
  MessageSquare,
  Send,
  Reply,
  UserCheck,
  Ruler,
  Users,
  ArrowRight,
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
  assigned_by_id?: string | null;
  assigned_by_name?: string | null;
  created_at?: string;
}

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message?: string | null;
  link?: string | null;
  actor_id?: string | null;
  actor_name?: string | null;
  read_at?: string | null;
  created_at: string;
}

interface StaffMemberOption {
  id: string;
  name: string;
  designation: string;
  department?: string | null;
  branch_id?: number | string | null;
  branch_name?: string | null;
  is_other_branch?: boolean;
  tier?: number;
}

interface MeasurementContext {
  total: number;
  completed: number;
  pending: number;
  orgName?: string;
}

type DockTab = 'notifications' | 'tasks' | 'todo' | 'measurements';
type SubView = 'active' | 'history';
type MsgFilter = 'all' | 'unread' | 'read';

function isOlderThanOneWeek(iso?: string | null): boolean {
  if (!iso) return false;
  const createdMs = new Date(iso).getTime();
  if (isNaN(createdMs)) return false;
  return Date.now() - createdMs >= 7 * 86400000;
}

function formatAddedDate(iso?: string | null): string {
  if (!iso) return 'Today';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatStaffOptionLabel(member: StaffMemberOption): string {
  const base = `${member.name} — ${member.designation}`;
  return member.is_other_branch && member.branch_name ? `${base} (${member.branch_name})` : base;
}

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
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const [tasksView, setTasksView] = useState<SubView>('active');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(todayStr);
  const [showAllDates, setShowAllDates] = useState(false);
  const [showCalAddForm, setShowCalAddForm] = useState(false);
  const [calTitle, setCalTitle] = useState('');
  const [calDescription, setCalDescription] = useState('');
  const [calDueDate, setCalDueDate] = useState(todayStr);
  const [calPriority, setCalPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [calAssigneeId, setCalAssigneeId] = useState('');
  const [isSavingCalTask, setIsSavingCalTask] = useState(false);

  // Manual To-Do List tab state
  const [todoView, setTodoView] = useState<SubView>('active');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newPriority, setNewPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [newAssigneeId, setNewAssigneeId] = useState('');
  const [isSavingTodo, setIsSavingTodo] = useState(false);
  const [assignableStaff, setAssignableStaff] = useState<StaffMemberOption[]>([]);

  // Messages (formerly Notifications) tab state
  const [notifView, setNotifView] = useState<MsgFilter>('unread');
  const [unread, setUnread] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [showComposeMsg, setShowComposeMsg] = useState(false);
  const [staffRecipients, setStaffRecipients] = useState<StaffMemberOption[]>([]);
  const [msgRecipientId, setMsgRecipientId] = useState('');
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [isSendingMsg, setIsSendingMsg] = useState(false);

  // Contextual Customer Profile Measurement tab
  const [measurementCtx, setMeasurementCtx] = useState<MeasurementContext | null>(null);

  useEffect(() => {
    const onMeasurementCtx = (e: Event) => {
      const detail = (e as CustomEvent<MeasurementContext | null>).detail || null;
      setMeasurementCtx(detail);
      if (!detail) {
        setActiveTab((cur) => {
          if (cur === 'measurements') {
            setIsOpen(false);
            return 'notifications';
          }
          return cur;
        });
      }
    };
    window.addEventListener('customer-measurement-context', onMeasurementCtx);
    return () => window.removeEventListener('customer-measurement-context', onMeasurementCtx);
  }, []);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read_at),
    [notifications]
  );
  const historyNotifications = useMemo(
    () => notifications.filter((n) => Boolean(n.read_at)),
    [notifications]
  );

  const calendarTasksActive = useMemo(
    () => activeAll.filter((t) => t.source_type !== 'manual' || Boolean(t.due_date)),
    [activeAll]
  );
  const calendarTasksHistory = useMemo(
    () => historyAll.filter((t) => t.source_type !== 'manual' || Boolean(t.due_date)),
    [historyAll]
  );

  const manualTodoActive = useMemo(
    () => activeAll.filter((t) => t.source_type === 'manual' && !t.due_date),
    [activeAll]
  );
  const manualTodoHistory = useMemo(
    () => historyAll.filter((t) => t.source_type === 'manual' && !t.due_date),
    [historyAll]
  );

  const todayCalendarCount = useMemo(
    () => calendarTasksActive.filter((t) => String(t.due_date || '').slice(0, 10) === todayStr).length,
    [calendarTasksActive, todayStr]
  );

  const todayTodoCount = useMemo(
    () => manualTodoActive.filter((t) => String(t.due_date || t.created_at || '').slice(0, 10) === todayStr).length,
    [manualTodoActive, todayStr]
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

  const loadStaffDirectories = useCallback(async () => {
    try {
      const [recRes, subRes] = await Promise.allSettled([
        api.get('/notifications/recipients'),
        api.get('/tasks/assignable-staff'),
      ]);
      if (recRes.status === 'fulfilled') {
        setStaffRecipients(recRes.value.data?.recipients || []);
      }
      if (subRes.status === 'fulfilled') {
        setAssignableStaff(subRes.value.data?.staff || []);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    refreshUnreadCount();
    loadTasks();
    loadStaffDirectories();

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
  }, [refreshUnreadCount, loadTasks, loadStaffDirectories]);

  useEffect(() => {
    const onOpenDock = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: DockTab }>).detail;
      const targetTab: DockTab = detail?.tab || 'tasks';
      setActiveTab(targetTab);
      setIsOpen(true);
      loadStaffDirectories();
      if (targetTab === 'notifications') {
        loadNotifications();
      } else {
        loadTasks();
      }
    };
    window.addEventListener('open-global-side-dock', onOpenDock);
    return () => window.removeEventListener('open-global-side-dock', onOpenDock);
  }, [loadNotifications, loadTasks, loadStaffDirectories]);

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
    loadStaffDirectories();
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
    if (showAllDates) return calendarTasksActive;
    const targetDate = selectedCalendarDate || todayStr;
    return calendarTasksActive.filter(
      (t) => t.due_date && String(t.due_date).slice(0, 10) === targetDate
    );
  }, [tasksView, calendarTasksActive, calendarTasksHistory, selectedCalendarDate, showAllDates, todayStr]);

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
        priority: newPriority,
        category: newAssigneeId ? 'assigned' : 'personal',
        ...(newAssigneeId ? { assignee_id: newAssigneeId } : {}),
      });
      const assignedStaff = newAssigneeId
        ? assignableStaff.find((s) => s.id === newAssigneeId)
        : null;
      setNewTitle('');
      setNewDescription('');
      setNewPriority('normal');
      setNewAssigneeId('');
      setShowAddForm(false);
      toast.success(
        assignedStaff
          ? `Task assigned to ${assignedStaff.name}`
          : 'Added to your To-Do list'
      );
      await loadTasks();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to add To-Do');
    } finally {
      setIsSavingTodo(false);
    }
  };

  const handleCreateCalendarTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calTitle.trim()) return;
    setIsSavingCalTask(true);
    const dueDateToSave = calDueDate || selectedCalendarDate || todayStr;
    try {
      await api.post('/tasks', {
        title: calTitle.trim(),
        description: calDescription.trim() || null,
        priority: calPriority,
        due_date: dueDateToSave,
        source_type: 'calendar',
        category: calAssigneeId ? 'assigned' : 'calendar',
        ...(calAssigneeId ? { assignee_id: calAssigneeId } : {}),
      });
      const assignedStaff = calAssigneeId
        ? assignableStaff.find((s) => s.id === calAssigneeId)
        : null;
      setCalTitle('');
      setCalDescription('');
      setCalPriority('normal');
      setCalAssigneeId('');
      setShowCalAddForm(false);
      setSelectedCalendarDate(dueDateToSave);
      setShowAllDates(false);
      toast.success(
        assignedStaff
          ? `Calendar task assigned to ${assignedStaff.name}`
          : 'Calendar task added'
      );
      await loadTasks();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to add calendar task');
    } finally {
      setIsSavingCalTask(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgRecipientId || !msgBody.trim()) {
      toast.error('Select a recipient and enter a message');
      return;
    }
    setIsSendingMsg(true);
    try {
      await api.post('/notifications/send', {
        recipient_id: msgRecipientId,
        title: msgTitle.trim() || undefined,
        message: msgBody.trim(),
      });
      toast.success('Message sent');
      setMsgBody('');
      setMsgTitle('');
      setMsgRecipientId('');
      setShowComposeMsg(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to send message');
    } finally {
      setIsSendingMsg(false);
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
          className="absolute inset-0 z-40 bg-black/20 backdrop-blur-[1px]"
          onClick={() => setIsOpen(false)}
        />
      )}

      <div
        className={`absolute right-0 inset-y-0 z-50 flex items-start transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : 'translate-x-[calc(100%-36px)]'
        }`}
      >
        {/* Unified Brand-Colored 3-Tab Pull-Out Edge Rail */}
        <div className="w-9 shrink-0 mt-24 bg-[#C82A2B] text-white border-l border-y border-[#9E1B1D] rounded-l-xl shadow-[-4px_4px_16px_rgba(200,42,43,0.25)] overflow-visible divide-y divide-white/15 flex flex-col">
          {/* 1. Messages */}
          <button
            type="button"
            onClick={() => openDockTo('notifications')}
            title="Messages"
            className={`relative w-full h-32 px-0.5 py-3 rounded-tl-xl flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer ${
              isOpen && activeTab === 'notifications'
                ? 'bg-[#9E1B1D] text-white'
                : 'text-white/90 hover:bg-[#A81D1E] hover:text-white'
            }`}
          >
            {unread > 0 && (
              <span className="absolute left-0 top-1.5 -translate-x-1/2 z-10 min-w-[26px] h-[26px] px-1.5 rounded-full bg-white text-[#C82A2B] border-2 border-[#C82A2B]/50 font-black text-[11px] flex items-center justify-center shadow-lg pointer-events-none">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
            <MessageSquare size={14} strokeWidth={2.25} />
            <span className="[writing-mode:vertical-rl] text-[9.5px] font-black uppercase tracking-[0.14em] rotate-180">
              Messages
            </span>
          </button>

          {/* 2. Calendar */}
          <button
            type="button"
            onClick={() => openDockTo('tasks')}
            title="Calendar"
            className={`relative w-full h-32 px-0.5 py-3 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer ${
              isOpen && activeTab === 'tasks'
                ? 'bg-[#9E1B1D] text-white'
                : 'text-white/90 hover:bg-[#A81D1E] hover:text-white'
            }`}
          >
            {todayCalendarCount > 0 && (
              <span className="absolute left-0 top-1.5 -translate-x-1/2 z-10 min-w-[26px] h-[26px] px-1.5 rounded-full bg-white text-[#C82A2B] border-2 border-[#C82A2B]/50 font-black text-[11px] flex items-center justify-center shadow-lg pointer-events-none">
                {todayCalendarCount > 99 ? '99+' : todayCalendarCount}
              </span>
            )}
            <Calendar size={14} strokeWidth={2.25} />
            <span className="[writing-mode:vertical-rl] text-[9.5px] font-black uppercase tracking-[0.14em] rotate-180">
              Calendar
            </span>
          </button>

          {/* 3. To-Do */}
          <button
            type="button"
            onClick={() => openDockTo('todo')}
            title="To-Do List"
            className={`relative w-full h-32 px-0.5 py-3 ${!measurementCtx ? 'rounded-bl-xl' : ''} flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer ${
              isOpen && activeTab === 'todo'
                ? 'bg-[#9E1B1D] text-white'
                : 'text-white/90 hover:bg-[#A81D1E] hover:text-white'
            }`}
          >
            {todayTodoCount > 0 && (
              <span className="absolute left-0 top-1.5 -translate-x-1/2 z-10 min-w-[26px] h-[26px] px-1.5 rounded-full bg-white text-[#C82A2B] border-2 border-[#C82A2B]/50 font-black text-[11px] flex items-center justify-center shadow-lg pointer-events-none">
                {todayTodoCount > 99 ? '99+' : todayTodoCount}
              </span>
            )}
            <ListTodo size={14} strokeWidth={2.25} />
            <span className="[writing-mode:vertical-rl] text-[9.5px] font-black uppercase tracking-[0.14em] rotate-180">
              To-Do
            </span>
          </button>

          {/* 4. Contextual Measurements (only on Customer Profile) */}
          {measurementCtx && (
            <button
              type="button"
              onClick={() => openDockTo('measurements')}
              title="Sizing & Measurements"
              className={`w-full h-32 px-0.5 py-3 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer ${
                isOpen && activeTab === 'measurements'
                  ? 'bg-[#9E1B1D] text-white'
                  : 'text-white/90 hover:bg-[#A81D1E] hover:text-white'
              }`}
            >
              <div className="relative">
                <Ruler size={14} strokeWidth={2.25} />
                {measurementCtx.pending > 0 && (
                  <span className="absolute -top-1 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-amber-300 text-zinc-900 font-black text-[8px] flex items-center justify-center shadow-xs">
                    {measurementCtx.pending > 99 ? '99+' : measurementCtx.pending}
                  </span>
                )}
              </div>
              <span className="[writing-mode:vertical-rl] text-[9.5px] font-black uppercase tracking-[0.14em] rotate-180">
                Measurement
              </span>
            </button>
          )}
        </div>

        {/* Slide-Out Drawer Panel */}
        <div className="w-[360px] sm:w-[430px] h-full bg-white/95 backdrop-blur-md border-l border-y border-zinc-200 rounded-l-3xl shadow-2xl flex flex-col overflow-hidden text-zinc-900">
          {/* Header */}
          <div className="p-3.5 px-5 border-b border-zinc-100 bg-[#fdfbf7] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#C82A2B]/15 text-[#C82A2B] flex items-center justify-center">
                {activeTab === 'notifications' ? (
                  <MessageSquare size={18} />
                ) : activeTab === 'tasks' ? (
                  <Calendar size={18} />
                ) : activeTab === 'measurements' ? (
                  <Ruler size={18} />
                ) : (
                  <ListTodo size={18} />
                )}
              </div>
              <div>
                <h3 className="text-sm font-black italic tracking-tight text-zinc-900">
                  {activeTab === 'notifications'
                    ? 'Messages'
                    : activeTab === 'tasks'
                      ? 'Calendar'
                      : activeTab === 'measurements'
                        ? 'Sizing & Measurements'
                        : 'My To-Do List'}
                </h3>
                <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">
                  {activeTab === 'notifications'
                    ? `${unread} unread · ${notifications.length} total`
                    : activeTab === 'tasks'
                      ? `${calendarTasksActive.length} upcoming · ${calendarTasksHistory.length} completed`
                      : activeTab === 'measurements'
                        ? measurementCtx?.orgName || 'Quick Actions'
                        : `${manualTodoActive.length} to-do · ${manualTodoHistory.length} completed`}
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

          {/* =============================================================== */}
          {/* TAB 1: MESSAGES (NOTIFICATIONS + STAFF MESSAGING)               */}
          {/* =============================================================== */}
          {activeTab === 'notifications' && (
            <>
              <div className="px-4 py-2.5 bg-zinc-50/70 border-b border-zinc-100 space-y-2">
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setNotifView('all')}
                      className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
                        notifView === 'all'
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white border border-zinc-200 text-zinc-500'
                      }`}
                    >
                      All Messages ({notifications.length})
                    </button>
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
                      onClick={() => setNotifView('read')}
                      className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
                        notifView === 'read'
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white border border-zinc-200 text-zinc-500'
                      }`}
                    >
                      Read ({historyNotifications.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowComposeMsg((prev) => !prev)}
                    className="px-2.5 py-1 rounded-lg bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs cursor-pointer"
                  >
                    <Send size={10} />
                    {showComposeMsg ? 'Close' : 'New Message'}
                  </button>
                </div>

                {unread > 0 && notifView !== 'read' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-[#9E1B1D] hover:underline cursor-pointer"
                    >
                      <CheckCheck size={12} />
                      Mark all read
                    </button>
                  </div>
                )}

                {showComposeMsg && (
                  staffRecipients.length === 0 ? (
                    <div className="p-3 bg-amber-50/70 rounded-2xl border border-amber-200 text-[11px] font-semibold text-amber-800">
                      Outgoing direct messages are restricted or no eligible recipients are configured for your account.
                    </div>
                  ) : (
                  <form
                    onSubmit={handleSendMessage}
                    className="p-3 bg-white rounded-2xl border border-[#C82A2B]/20 shadow-xs space-y-2"
                  >
                    <select
                      value={msgRecipientId}
                      onChange={(e) => setMsgRecipientId(e.target.value)}
                      required
                      className="w-full px-2.5 py-1.5 text-[11px] font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                    >
                      <option value="">Select staff recipient...</option>
                      {staffRecipients.map((r) => (
                        <option key={r.id} value={r.id}>
                          {formatStaffOptionLabel(r)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={msgTitle}
                      onChange={(e) => setMsgTitle(e.target.value)}
                      placeholder="Subject (optional)..."
                      className="w-full px-2.5 py-1.5 text-[11px] font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                    />
                    <textarea
                      rows={2}
                      value={msgBody}
                      onChange={(e) => setMsgBody(e.target.value)}
                      placeholder="Write your message..."
                      required
                      className="w-full px-2.5 py-1.5 text-[11px] font-medium bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B] resize-none"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowComposeMsg(false)}
                        className="px-2.5 py-1 text-[10px] font-bold text-zinc-500 hover:text-zinc-800 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSendingMsg}
                        className="px-3 py-1 bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase rounded-lg cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        <Send size={10} />
                        {isSendingMsg ? 'Sending...' : 'Send'}
                      </button>
                    </div>
                  </form>
                  )
                )}
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 custom-scrollbar">
                {(() => {
                  const list =
                    notifView === 'all'
                      ? notifications
                      : notifView === 'unread'
                        ? unreadNotifications
                        : historyNotifications;
                  if (loadingNotifs && notifications.length === 0) {
                    return (
                      <div className="py-12 text-center text-xs text-zinc-400 font-bold">
                        Loading messages...
                      </div>
                    );
                  }
                  if (list.length === 0) {
                    return (
                      <div className="py-12 text-center text-zinc-400">
                        <AlertCircle size={28} className="mx-auto mb-2 opacity-40" />
                        <p className="text-xs font-bold text-zinc-700">
                          {notifView === 'unread'
                            ? 'All caught up!'
                            : notifView === 'read'
                              ? 'No read messages yet'
                              : 'No messages yet'}
                        </p>
                        <p className="text-[10px] text-zinc-400 mt-0.5">
                          {notifView === 'unread'
                            ? 'No unread messages right now.'
                            : 'System alerts and staff messages appear here.'}
                        </p>
                      </div>
                    );
                  }
                  return list.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => openNotification(n)}
                      className={`w-full text-left px-4 py-2.5 hover:bg-zinc-50 transition flex items-start gap-2.5 cursor-pointer ${
                        !n.read_at ? 'bg-[#FFF1F1]/45' : ''
                      }`}
                    >
                      <span
                        className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                          !n.read_at ? 'bg-[#C82A2B]' : 'bg-zinc-300'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-zinc-900 leading-snug truncate">{n.title}</p>
                          {n.type === 'direct_message' && (
                            <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 shrink-0">
                              Direct
                            </span>
                          )}
                        </div>
                        {n.message && (
                          <p className="text-[11px] text-zinc-600 mt-0.5 line-clamp-2">
                            {n.message}
                          </p>
                        )}
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <p className="text-[10px] text-zinc-400 truncate">
                            {n.actor_name ? `${n.actor_name} · ` : ''}
                            {formatRelativeTime(n.created_at)}
                          </p>
                          {n.type === 'direct_message' && n.actor_id && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMsgRecipientId(String(n.actor_id));
                                setMsgTitle(n.title.startsWith('Re:') ? n.title : `Re: ${n.title}`);
                                setShowComposeMsg(true);
                              }}
                              className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-[#C82A2B] hover:underline cursor-pointer shrink-0"
                            >
                              <Reply size={10} />
                              Reply
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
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
                    const cellDate = cell.dateStr;
                    const isToday = cellDate === todayStr;
                    const isSelected = !showAllDates && selectedCalendarDate === cellDate;
                    return (
                      <button
                        key={cellDate}
                        type="button"
                        onClick={() => {
                          setSelectedCalendarDate(cellDate);
                          setCalDueDate(cellDate);
                          setShowAllDates(false);
                        }}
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

                {/* Active / History toggle + Today / All Dates + Add Task */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setTasksView('active')}
                      className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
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
                      className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
                        tasksView === 'history'
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white border border-zinc-200 text-zinc-500'
                      }`}
                    >
                      Completed ({calendarTasksHistory.length})
                    </button>
                  </div>

                  {tasksView === 'active' && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCalendarDate(todayStr);
                          setCalDueDate(todayStr);
                          setShowAllDates(false);
                        }}
                        className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
                          !showAllDates && selectedCalendarDate === todayStr
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-white border border-zinc-200 text-zinc-600 hover:border-zinc-300'
                        }`}
                      >
                        Today
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAllDates((prev) => !prev)}
                        className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase cursor-pointer ${
                          showAllDates
                            ? 'bg-[#C82A2B] text-white'
                            : 'bg-white border border-zinc-200 text-[#C82A2B] hover:border-[#C82A2B]/40'
                        }`}
                      >
                        All Dates
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCalDueDate(selectedCalendarDate || todayStr);
                          setShowCalAddForm((prev) => !prev);
                        }}
                        className="px-2 py-1 rounded-lg bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[9px] font-black uppercase flex items-center gap-0.5 cursor-pointer"
                      >
                        <Plus size={11} strokeWidth={3} />
                        Add
                      </button>
                    </div>
                  )}
                </div>

                {tasksView === 'active' && showCalAddForm && (
                  <form
                    onSubmit={handleCreateCalendarTask}
                    className="p-2.5 bg-white rounded-2xl border border-[#C82A2B]/20 shadow-xs space-y-2"
                  >
                    <input
                      type="text"
                      value={calTitle}
                      onChange={(e) => setCalTitle(e.target.value)}
                      placeholder="Enter calendar task title..."
                      required
                      className="w-full px-2.5 py-1.5 text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                    />
                    <input
                      type="text"
                      value={calDescription}
                      onChange={(e) => setCalDescription(e.target.value)}
                      placeholder="Optional note..."
                      className="w-full px-2.5 py-1.5 text-[11px] font-medium bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="date"
                        value={calDueDate}
                        onChange={(e) => setCalDueDate(e.target.value)}
                        required
                        className="w-full px-2 py-1.5 text-[11px] font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                      />
                      <select
                        value={calPriority}
                        onChange={(e) =>
                          setCalPriority(e.target.value as 'normal' | 'high' | 'urgent')
                        }
                        className="w-full px-2 py-1.5 text-[11px] font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                      >
                        <option value="normal">Normal</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </div>
                    {assignableStaff.length > 0 && (
                      <select
                        value={calAssigneeId}
                        onChange={(e) => setCalAssigneeId(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-[11px] font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                      >
                        <option value="">Assign To: Myself</option>
                        {assignableStaff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {formatStaffOptionLabel(s)}
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowCalAddForm(false)}
                        className="px-2.5 py-1 text-[10px] font-bold text-zinc-500 hover:text-zinc-800 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingCalTask}
                        className="px-3 py-1 bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase rounded-xl cursor-pointer disabled:opacity-50"
                      >
                        {isSavingCalTask ? '...' : 'Save Task'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Tasks List (Compact Cards) */}
              <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
                {loadingTasks && activeAll.length === 0 ? (
                  <div className="py-10 text-center text-xs text-zinc-400 font-bold">
                    Loading calendar tasks...
                  </div>
                ) : visibleCalendarTasks.length === 0 ? (
                  <div className="py-10 text-center text-zinc-400">
                    <Calendar size={28} className="mx-auto mb-2 opacity-50 text-emerald-500" />
                    <p className="text-xs font-bold text-zinc-800">
                      {tasksView === 'history' ? 'No completed tasks yet' : 'No tasks scheduled'}
                    </p>
                    <p className="text-[10px] text-zinc-400 mt-0.5">
                      {showAllDates
                        ? 'Upcoming delivery dates and calendar tasks appear here.'
                        : `No tasks scheduled for ${selectedCalendarDate === todayStr ? 'Today' : selectedCalendarDate}.`}
                    </p>
                  </div>
                ) : tasksView === 'history' ? (
                  visibleCalendarTasks.map((task) => (
                    <div
                      key={task.id}
                      className="px-2.5 py-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 flex items-center gap-2"
                    >
                      <div className="w-4 h-4 rounded-md bg-emerald-500 text-white flex items-center justify-center shrink-0">
                        <Check size={10} strokeWidth={3} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-[11px] font-bold text-zinc-500 line-through truncate">
                          {task.title}
                        </h4>
                        <div className="mt-0.5 flex items-center justify-between text-[9px] text-zinc-400">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={9} />
                            Done {task.completed_at ? formatRelativeTime(task.completed_at) : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleTask(task)}
                            className="inline-flex items-center gap-1 font-black uppercase text-[#C82A2B] hover:text-zinc-900 cursor-pointer"
                          >
                            <RotateCcw size={9} />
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
                        className={`px-2.5 py-2 rounded-xl border transition-all bg-white shadow-2xs ${
                          idx === 0
                            ? 'border-[#C82A2B]/40 ring-1 ring-[#C82A2B]/10'
                            : 'border-zinc-200/80 hover:border-[#C82A2B]/40'
                        }`}
                      >
                        <div className="flex items-start gap-2">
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
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 shrink-0">
                                  {task.category}
                                </span>
                                {dueBadge && (
                                  <span
                                    className={`text-[8.5px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-1 shrink-0 ${
                                      dueBadge.tone === 'overdue'
                                        ? 'bg-rose-50 text-rose-600 border border-rose-200'
                                        : dueBadge.tone === 'today'
                                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    }`}
                                  >
                                    <Calendar size={8.5} />
                                    {dueBadge.label}
                                  </span>
                                )}
                              </div>
                              {task.link && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsOpen(false);
                                    router.push(task.link!);
                                  }}
                                  className="inline-flex items-center gap-0.5 text-[9px] font-black uppercase text-[#C82A2B] hover:text-zinc-900 cursor-pointer shrink-0"
                                >
                                  <span>Open</span>
                                  <ArrowUpRight size={10} />
                                </button>
                              )}
                            </div>
                            <h4 className="text-[11px] font-bold text-zinc-900 leading-snug mt-0.5 truncate" title={task.title}>
                              {task.title}
                            </h4>
                            {task.description && (
                              <p className="text-[10px] text-zinc-500 line-clamp-1">
                                {task.description}
                              </p>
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
          {/* TAB 3: TO-DO LIST (AUTO DATE, 1-WEEK RED HIGHLIGHT, ASSIGNABLE) */}
          {/* =============================================================== */}
          {activeTab === 'todo' && (
            <>
              <div className="p-3 bg-zinc-50/70 border-b border-zinc-100 space-y-2">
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
                      Completed ({manualTodoHistory.length})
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
                    className="p-2.5 bg-white rounded-2xl border border-[#C82A2B]/20 shadow-xs space-y-2"
                  >
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Enter task title..."
                      required
                      className="w-full px-2.5 py-1.5 text-xs font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                    />
                    <input
                      type="text"
                      value={newDescription}
                      onChange={(e) => setNewDescription(e.target.value)}
                      placeholder="Optional note..."
                      className="w-full px-2.5 py-1.5 text-[11px] font-medium bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                    />
                    {assignableStaff.length > 0 && (
                      <select
                        value={newAssigneeId}
                        onChange={(e) => setNewAssigneeId(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-[11px] font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                      >
                        <option value="">Assign To: Myself (Personal To-Do)</option>
                        {assignableStaff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {formatStaffOptionLabel(s)}
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold text-zinc-400">
                        Added: {formatAddedDate(new Date().toISOString())}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={newPriority}
                          onChange={(e) =>
                            setNewPriority(e.target.value as 'normal' | 'high' | 'urgent')
                          }
                          className="px-2.5 py-1 text-[11px] font-bold bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#C82A2B]"
                        >
                          <option value="normal">Normal</option>
                          <option value="high">High</option>
                          <option value="urgent">Urgent</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddForm(false);
                            setNewTitle('');
                            setNewDescription('');
                          }}
                          className="px-2.5 py-1 text-[10px] font-bold text-zinc-500 hover:text-zinc-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isSavingTodo}
                          className="px-3 py-1 bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          {isSavingTodo ? '...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
                {todoView === 'history' ? (
                  manualTodoHistory.length === 0 ? (
                    <div className="py-12 text-center text-zinc-400">
                      <History size={28} className="mx-auto mb-2 opacity-50" />
                      <p className="text-xs font-bold text-zinc-700">No completed to-dos yet</p>
                      <p className="text-[10px] text-zinc-400 mt-0.5">
                        Tick off an item and it will appear here.
                      </p>
                    </div>
                  ) : (
                    manualTodoHistory.map((task) => (
                      <div
                        key={task.id}
                        className="px-2.5 py-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 flex items-center gap-2"
                      >
                        <div className="w-4 h-4 rounded-md bg-emerald-500 text-white flex items-center justify-center shrink-0">
                          <Check size={10} strokeWidth={3} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-[11px] font-bold text-zinc-500 line-through truncate">
                            {task.title}
                          </h4>
                          <div className="mt-0.5 flex items-center justify-between text-[9px] text-zinc-400">
                            <span className="inline-flex items-center gap-1">
                              <Clock size={9} />
                              Done {task.completed_at ? formatRelativeTime(task.completed_at) : ''}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleToggleTask(task)}
                                className="inline-flex items-center gap-1 font-black uppercase text-[#C82A2B] hover:text-zinc-900 cursor-pointer"
                              >
                                <RotateCcw size={9} />
                                Reopen
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(task.id)}
                                className="text-zinc-300 hover:text-red-500 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 size={10} />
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
                      Click &quot;+ Add To-Do&quot; above to add an item.
                    </p>
                  </div>
                ) : (
                  manualTodoActive.map((task) => {
                    const isOneWeekOld = isOlderThanOneWeek(task.created_at);
                    return (
                      <div
                        key={task.id}
                        className={`px-2.5 py-2 rounded-xl border transition-all shadow-2xs ${
                          isOneWeekOld
                            ? 'bg-rose-50/90 border-rose-400 ring-1 ring-rose-200'
                            : 'bg-white border-zinc-200/80 hover:border-[#C82A2B]/40'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleTask(task)}
                            title="Mark as done"
                            className={`mt-0.5 shrink-0 w-4 h-4 rounded-md border-2 bg-white flex items-center justify-center transition-colors cursor-pointer group ${
                              isOneWeekOld
                                ? 'border-rose-400 hover:border-emerald-600'
                                : 'border-zinc-300 hover:border-emerald-600'
                            }`}
                          >
                            <Check
                              size={10}
                              strokeWidth={3}
                              className="text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity"
                            />
                          </button>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1 flex-wrap min-w-0">
                                {task.priority !== 'normal' && (
                                  <span
                                    className={`text-[8px] font-black uppercase px-1.5 py-0.2 rounded ${
                                      task.priority === 'urgent'
                                        ? 'bg-rose-100 text-rose-700'
                                        : 'bg-amber-100 text-amber-700'
                                    }`}
                                  >
                                    {task.priority}
                                  </span>
                                )}
                                {task.assigned_by_name && (
                                  <span className="inline-flex items-center gap-0.5 text-[8px] font-bold px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 truncate max-w-[160px]">
                                    <UserCheck size={8} />
                                    {task.assigned_by_name}
                                  </span>
                                )}
                                {isOneWeekOld && (
                                  <span className="text-[8px] font-black uppercase px-1.5 py-0.2 rounded bg-rose-600 text-white">
                                    1w+ Pending
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className={`text-[8.5px] font-semibold ${isOneWeekOld ? 'text-rose-700 font-bold' : 'text-zinc-400'}`}>
                                  {formatAddedDate(task.created_at)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(task.id)}
                                  className="text-zinc-300 hover:text-red-600 transition-colors cursor-pointer"
                                  title="Delete to-do"
                                >
                                  <Trash2 size={11} />
                                </button>
                              </div>
                            </div>

                            <h4 className={`text-[11px] font-bold leading-snug mt-0.5 truncate ${isOneWeekOld ? 'text-rose-950' : 'text-zinc-900'}`} title={task.title}>
                              {task.title}
                            </h4>
                            {task.description && (
                              <p className={`text-[10px] line-clamp-1 ${isOneWeekOld ? 'text-rose-700' : 'text-zinc-500'}`}>
                                {task.description}
                              </p>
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

          {activeTab === 'measurements' && measurementCtx && (
            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
              {/* 1. Total Members */}
              <div
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('customer-measurement-view-members'));
                  setIsOpen(false);
                }}
                className="p-3.5 bg-zinc-50 hover:bg-zinc-100/90 rounded-2xl border border-zinc-200/80 flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-zinc-100 text-zinc-700 group-hover:bg-[#C82A2B] group-hover:text-white flex items-center justify-center transition-colors">
                    <Users size={16} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Total Members</p>
                    <p className="text-lg font-black text-zinc-900 leading-none mt-0.5">
                      {measurementCtx.total}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white border border-zinc-200 text-zinc-700 group-hover:bg-[#C82A2B] group-hover:text-white group-hover:border-[#C82A2B] text-[9px] font-black uppercase tracking-wider flex items-center gap-1 transition-all shadow-2xs">
                  <span>View</span>
                  <ArrowRight size={10} />
                </span>
              </div>

              {/* 2. Captured */}
              <div
                onClick={() => {
                  setIsOpen(false);
                  router.push('/measurements/history');
                }}
                className="p-3.5 bg-green-50/60 hover:bg-green-50 rounded-2xl border border-green-200/70 flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-green-100 text-green-700 group-hover:bg-green-600 group-hover:text-white flex items-center justify-center transition-colors">
                    <Check size={16} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-green-700">Captured</p>
                    <p className="text-lg font-black text-green-700 leading-none mt-0.5">
                      {measurementCtx.completed}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white border border-green-200 text-green-700 group-hover:bg-green-600 group-hover:text-white group-hover:border-green-600 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 transition-all shadow-2xs">
                  <span>History</span>
                  <ArrowRight size={10} />
                </span>
              </div>

              {/* 3. Pending */}
              <div
                onClick={() => {
                  setIsOpen(false);
                  router.push('/measurements/entry');
                }}
                className="p-3.5 bg-orange-50/60 hover:bg-orange-50 rounded-2xl border border-orange-200/70 flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-600 group-hover:bg-orange-500 group-hover:text-white flex items-center justify-center transition-colors">
                    <Ruler size={16} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-orange-700">Pending</p>
                    <p className="text-lg font-black text-orange-600 leading-none mt-0.5">
                      {measurementCtx.pending}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-orange-700 group-hover:bg-orange-500 group-hover:text-white group-hover:border-orange-500 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 transition-all shadow-2xs">
                  <span>Record</span>
                  <ArrowRight size={10} />
                </span>
              </div>

              {/* Primary CTA */}
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  router.push('/measurements/entry');
                }}
                className="w-full h-11 rounded-xl bg-[#C82A2B] hover:bg-[#A81D1E] text-white text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-md shadow-[#C82A2B]/20 transition-all cursor-pointer active:scale-95 mt-2"
              >
                <Ruler size={14} />
                <span>Record Sizing Now</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
