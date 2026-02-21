import { useState, useEffect, useRef, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

import {
  CalendarIcon, Trash2, Send, X, Plus, Clock, Flag, Tag, Users, CheckSquare, Paperclip, CheckCheck, RotateCcw,
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { Task, TaskStatus, TaskPriority, Subtask, TaskAttachment, useCreateTask, useUpdateTask, useDeleteTask } from "@/hooks/useTasks";
import { useComments, useCreateComment } from "@/hooks/useComments";
import { useLabels, useCreateLabel } from "@/hooks/useLabels";
import { COLOR_OPTIONS } from "@/lib/labels";
import { ProjectMember, MemberRole } from "@/hooks/useProjects";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { playStatusSound } from "@/utils/sounds";
import { notifyTaskStatusChange } from "@/components/PushNotifications";
import { addActivity, getActivitiesForTask } from "@/lib/activity";
import { generateNotifications } from "@/lib/notifications";
import FileAttachments from "@/components/FileAttachments";
import MentionInput, { CommentText } from "@/components/MentionInput";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  task?: Task | null;
  members: ProjectMember[];
  maxPosition: number;
  userRole: MemberRole;
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "Review",
  done: "Done",
};

const STATUS_COLORS: Record<TaskStatus, string> = {
  todo: "bg-muted text-muted-foreground",
  in_progress: "bg-blue-500/15 text-blue-400",
  review: "bg-amber-500/15 text-amber-400",
  done: "bg-emerald-500/15 text-emerald-400",
};

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  low: "text-muted-foreground",
  medium: "text-blue-400",
  high: "text-amber-400",
  urgent: "text-red-400",
};

// ── Section Divider ──────────────────────────────────────────────────────────
function SectionLabel({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 mb-2.5">
      {icon && <span className="text-muted-foreground">{icon}</span>}
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{children}</span>
    </div>
  );
}

export default function TaskDialog({ open, onOpenChange, projectId, task, members, maxPosition, userRole }: Props) {
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [deadline, setDeadline] = useState<Date | undefined>();
  const [commentText, setCommentText] = useState("");
  const [commentMentions, setCommentMentions] = useState<Array<{ userId: string; name: string }>>([]);
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState("indigo");
  const [showNewLabel, setShowNewLabel] = useState(false);
  const [commentTab, setCommentTab] = useState<"comments" | "activity">("comments");
  const commentsEndRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  // Revise dialog state
  const [reviseDialogOpen, setReviseDialogOpen] = useState(false);
  const [reviseComment, setReviseComment] = useState("");
  const [revisePending, setRevisePending] = useState(false);

  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const { data: comments = [] } = useComments(task?.id);
  const createComment = useCreateComment();
  const { data: labels = [] } = useLabels();
  const createLabel = useCreateLabel();

  const isWorker = userRole === "worker";
  const isOwner = userRole === "owner";
  const isAdmin = userRole === "admin";
  // admin and owner have full editing rights; responsible too
  const canEdit = !isWorker;
  const canDelete = canEdit || isOwner;
  // admin and owner can accept/revise tasks in review
  const canReview = (isOwner || isAdmin) && task?.status === "review";

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || "");
      setStatus(task.status);
      setPriority(task.priority);
      setAssigneeIds(task.assignee_ids?.length ? task.assignee_ids : (task.assignee_id ? [task.assignee_id] : []));
      setDeadline(task.deadline ? new Date(task.deadline) : undefined);
      setSelectedLabels(task.labels || []);
      setSubtasks(task.subtasks || []);
      setAttachments(task.attachments || []);
    } else {
      setTitle("");
      setDescription("");
      setStatus("todo");
      setPriority("medium");
      setAssigneeIds([]);
      setDeadline(undefined);
      setSelectedLabels([]);
      setSubtasks([]);
      setAttachments([]);
    }
    setCommentText("");
    setCommentMentions([]);
    setNewSubtaskTitle("");
    setShowNewLabel(false);
  }, [task, open]);

  // Focus title when panel opens
  useEffect(() => {
    if (open) {
      setTimeout(() => titleInputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    commentsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [comments]);

  // Lock body scroll when panel is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onOpenChange]);

  const toggleAssignee = (userId: string) => {
    setAssigneeIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const toggleLabel = (labelId: string) => {
    setSelectedLabels((prev) =>
      prev.includes(labelId) ? prev.filter((id) => id !== labelId) : [...prev, labelId]
    );
  };

  const handleAddSubtask = () => {
    if (!newSubtaskTitle.trim()) return;
    setSubtasks((prev) => [
      ...prev,
      { id: crypto.randomUUID(), title: newSubtaskTitle.trim(), completed: false, createdAt: new Date().toISOString() },
    ]);
    setNewSubtaskTitle("");
  };

  const toggleSubtask = (id: string) => {
    setSubtasks((prev) =>
      prev.map((s) => (s.id === id ? { ...s, completed: !s.completed } : s))
    );
  };

  const deleteSubtask = (id: string) => {
    setSubtasks((prev) => prev.filter((s) => s.id !== id));
  };

  const handleCreateLabel = async () => {
    if (!newLabelName.trim()) return;
    await createLabel.mutateAsync({ name: newLabelName.trim(), color: newLabelColor });
    setNewLabelName("");
    setShowNewLabel(false);
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!title.trim() || !canEdit || !user) return;

    const payload = {
      title: title.trim(),
      description: description.trim(),
      status,
      priority,
      assignee_id: assigneeIds[0] || null,
      assignee_ids: assigneeIds,
      project_id: projectId,
      deadline: deadline ? format(deadline, "yyyy-MM-dd") : null,
      position: task ? task.position : maxPosition + 1,
      labels: selectedLabels,
      subtasks,
      attachments,
    };

    try {
      if (task) {
        await updateTask.mutateAsync({ id: task.id, ...payload });
        if (payload.status && payload.status !== task.status) {
          playStatusSound(payload.status);
          const taskAssigneeIds = payload.assignee_ids?.length ? payload.assignee_ids : (payload.assignee_id ? [payload.assignee_id] : []);
          notifyTaskStatusChange({
            actorName: user.name,
            actorInitial: user.name.charAt(0).toUpperCase(),
            actorId: user.id,
            taskTitle: title.trim(),
            taskId: task.id,
            projectId,
            fromStatus: task.status,
            toStatus: payload.status,
            assigneeIds: taskAssigneeIds,
          });
        }
        toast({ title: "Task updated" });

        const prevIds = task.assignee_ids?.length ? task.assignee_ids : (task.assignee_id ? [task.assignee_id] : []);
        const newIds = assigneeIds;
        if (JSON.stringify(prevIds.sort()) !== JSON.stringify(newIds.sort()) && newIds.length > 0) {
          const names = newIds.map((id) => members.find((m) => m.user_id === id)?.profile?.name || id).join(", ");
          const ev = addActivity({
            projectId,
            userId: user.id,
            userName: user.name,
            userInitial: user.name.charAt(0).toUpperCase(),
            action: "task_assigned",
            details: `${user.name} assigned "${title.trim()}" to ${names}`,
            taskId: task.id,
            taskTitle: title.trim(),
          });
          generateNotifications(ev, newIds, user.id, user.name, user.name.charAt(0).toUpperCase());
        }
      } else {
        const created = await createTask.mutateAsync(payload);
        toast({ title: "Task created" });
        const taskId = (created as any)?.id;
        const ev = addActivity({
          projectId,
          userId: user.id,
          userName: user.name,
          userInitial: user.name.charAt(0).toUpperCase(),
          action: "task_created",
          details: `${user.name} created task "${title.trim()}"`,
          taskId,
          taskTitle: title.trim(),
        });
        if (assigneeIds.length > 0) {
          generateNotifications(ev, assigneeIds, user.id, user.name, user.name.charAt(0).toUpperCase());
        }
      }
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleDelete = async () => {
    if (!task || !canDelete) return;
    try {
      await deleteTask.mutateAsync({ id: task.id, project_id: projectId });
      toast({ title: "Task deleted" });
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleAccept = async () => {
    if (!task || !canReview || !user) return;
    try {
      await updateTask.mutateAsync({ id: task.id, status: "done", project_id: projectId });
      const ev = addActivity({
        projectId,
        userId: user.id,
        userName: user.name,
        userInitial: user.name.charAt(0).toUpperCase(),
        action: "task_completed",
        details: `${user.name} accepted and completed "${task.title}"`,
        taskId: task.id,
        taskTitle: task.title,
      });
      const taskAssigneeIds = task.assignee_ids?.length ? task.assignee_ids : (task.assignee_id ? [task.assignee_id] : []);
      generateNotifications(ev, taskAssigneeIds, user.id, user.name, user.name.charAt(0).toUpperCase());
      notifyTaskStatusChange({
        actorName: user.name,
        actorInitial: user.name.charAt(0).toUpperCase(),
        actorId: user.id,
        taskTitle: task.title,
        taskId: task.id,
        projectId,
        fromStatus: "review",
        toStatus: "done",
        assigneeIds: taskAssigneeIds,
      });
      toast({ title: "Task accepted", description: "Task moved to Done." });
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleReviseSubmit = async () => {
    if (!task || !canReview || !user || !reviseComment.trim()) return;
    setRevisePending(true);
    try {
      await updateTask.mutateAsync({ id: task.id, status: "in_progress", project_id: projectId });
      playStatusSound("in_progress");
      await createComment.mutateAsync({
        taskId: task.id,
        user_id: user.id,
        user_name: user.name,
        text: `🔁 Sent back for revision: ${reviseComment.trim()}`,
        mentions: [],
      });
      const ev = addActivity({
        projectId,
        userId: user.id,
        userName: user.name,
        userInitial: user.name.charAt(0).toUpperCase(),
        action: "task_moved",
        details: `${user.name} sent "${task.title}" back for revision`,
        taskId: task.id,
        taskTitle: task.title,
      });
      const taskAssigneeIds = task.assignee_ids?.length ? task.assignee_ids : (task.assignee_id ? [task.assignee_id] : []);
      generateNotifications(ev, taskAssigneeIds, user.id, user.name, user.name.charAt(0).toUpperCase());
      notifyTaskStatusChange({
        actorName: user.name,
        actorInitial: user.name.charAt(0).toUpperCase(),
        actorId: user.id,
        taskTitle: task.title,
        taskId: task.id,
        projectId,
        fromStatus: "review",
        toStatus: "in_progress",
        assigneeIds: taskAssigneeIds,
      });
      toast({ title: "Sent for revision", description: "Task moved back to In Progress." });
      setReviseDialogOpen(false);
      setReviseComment("");
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setRevisePending(false);
    }
  };

  const handleSendComment = async () => {
    if (!commentText.trim() || !task || !user) return;
    try {
      await createComment.mutateAsync({
        taskId: task.id,
        user_id: user.id,
        user_name: user.name,
        text: commentText.trim(),
        mentions: commentMentions,
      });
      setCommentText("");
      setCommentMentions([]);
      const taskAssigneeIds = task.assignee_ids?.length ? task.assignee_ids : (task.assignee_id ? [task.assignee_id] : []);
      const mentionedIds = commentMentions.map((m) => m.userId);
      const allNotifyIds = [...new Set([...taskAssigneeIds, ...mentionedIds])];
      const ev = addActivity({
        projectId,
        userId: user.id,
        userName: user.name,
        userInitial: user.name.charAt(0).toUpperCase(),
        action: "comment_added",
        details: `${user.name} commented on "${task.title}"`,
        taskId: task.id,
        taskTitle: task.title,
      });
      generateNotifications(ev, allNotifyIds, user.id, user.name, user.name.charAt(0).toUpperCase());
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleCommentKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendComment();
    }
  };

  const isPending = createTask.isPending || updateTask.isPending;
  const completedSubtasks = subtasks.filter((s) => s.completed).length;
  const subtaskProgress = subtasks.length > 0 ? Math.round((completedSubtasks / subtasks.length) * 100) : 0;
  const taskActivities = useMemo(() => task ? getActivitiesForTask(task.id) : [], [task, commentTab]);

  // ── Read-only worker panel ───────────────────────────────────────────────
  if (isWorker && task) {
    return (
      <>
        {/* Backdrop */}
        <div
          className={cn(
            "fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity duration-250",
            open ? "opacity-100" : "opacity-0 pointer-events-none"
          )}
          onClick={() => onOpenChange(false)}
        />
        {/* Panel */}
        <div
          className={cn(
            "fixed right-0 top-0 z-50 flex h-full flex-col bg-card shadow-2xl transition-transform duration-250 ease-out border-l border-border",
            "w-full md:w-[480px] lg:w-[560px]",
            open ? "translate-x-0" : "translate-x-full"
          )}
        >
          {/* Top bar */}
          <div className="flex shrink-0 items-start gap-3 border-b border-border px-5 py-4">
            <p className="flex-1 text-xl font-semibold text-foreground leading-snug">{task.title}</p>
            <div className="flex shrink-0 items-center gap-1">
              {isOwner && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleteTask.isPending}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition-colors"
                  title="Delete task"
                >
                  <Trash2 size={15} />
                </button>
              )}
              <button
                onClick={() => onOpenChange(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Scrollable content */}
          <div className="flex-1 overflow-y-auto scrollbar-hide">
            <div className="px-5 py-6 space-y-6">
              {/* Metadata badges */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_COLORS[task.status])}>
                  {STATUS_LABELS[task.status]}
                </span>
                <span className={cn("inline-flex items-center gap-1 text-xs font-medium", PRIORITY_COLORS[task.priority])}>
                  <Flag size={11} /> {PRIORITY_LABELS[task.priority]}
                </span>
                {task.deadline && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <CalendarIcon size={11} /> {format(new Date(task.deadline), "MMM d, yyyy")}
                  </span>
                )}
              </div>

              {task.description && (
                <div className="border-t border-border pt-5">
                  <SectionLabel>Description</SectionLabel>
                  <p className="text-sm text-foreground/80 leading-relaxed whitespace-pre-wrap">{task.description}</p>
                </div>
              )}

              {subtasks.length > 0 && (
                <div className="border-t border-border pt-5">
                  <SectionLabel icon={<CheckSquare size={12} />}>Subtasks</SectionLabel>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${subtaskProgress}%` }} />
                    </div>
                    <span className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">{completedSubtasks}/{subtasks.length}</span>
                  </div>
                  <div className="space-y-0.5 rounded-lg border border-border overflow-hidden">
                    {subtasks.map((st) => (
                      <div key={st.id} className="flex items-center gap-2.5 px-3 py-2">
                        <div className={cn("h-4 w-4 shrink-0 rounded-sm border", st.completed ? "bg-primary border-primary" : "border-muted-foreground/40")} />
                        <span className={cn("text-sm", st.completed && "line-through opacity-40")}>{st.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Comments */}
            <div className="border-t border-border px-5 pt-5 pb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4">Comments</p>
              <div className="space-y-3">
                {comments.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">No comments yet.</p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="flex gap-2.5">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/20 text-[11px] font-medium text-primary mt-0.5">
                        {c.user_name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-xs font-semibold text-foreground">{c.user_name}</span>
                          <span className="text-[10px] text-muted-foreground">{formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}</span>
                        </div>
                        <CommentText text={c.text} mentions={(c as any).mentions} />
                      </div>
                    </div>
                  ))
                )}
                {/* Comment input for worker */}
                <div className="pt-3 border-t border-border flex gap-2 items-end">
                  <div className="flex-1">
                    <MentionInput
                      value={commentText}
                      onChange={(val, mentions) => { setCommentText(val); setCommentMentions(mentions); }}
                      onKeyDown={handleCommentKeyDown}
                      members={members}
                      placeholder="Write a comment... (@ to mention)"
                      rows={1}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSendComment}
                    disabled={!commentText.trim() || createComment.isPending}
                    className="shrink-0 h-9"
                  >
                    <Send size={14} />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ── Editor panel (Owner / Responsible) ──────────────────────────────────
  return (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity duration-250",
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={() => onOpenChange(false)}
      />

      {/* Panel */}
      <div
        className={cn(
          "task-panel fixed right-0 top-0 z-50 flex h-full flex-col bg-card shadow-2xl transition-transform duration-250 ease-out border-l border-border",
          "w-full md:w-[480px] lg:w-[560px]",
          open ? "translate-x-0" : "translate-x-full"
        )}
      >
        {/* ── Sticky top bar ── */}
        <div className="sticky top-0 z-10 flex shrink-0 items-center gap-3 border-b border-border px-5 py-3 bg-card">
          <input
            ref={titleInputRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title"
            className="flex-1 bg-transparent text-lg font-semibold text-foreground placeholder:text-muted-foreground/50 outline-none min-w-0"
            disabled={!canEdit}
          />
          <div className="flex shrink-0 items-center gap-1.5">
            {canEdit && (
              <Button
                type="button"
                size="sm"
                disabled={!title.trim() || isPending}
                onClick={(e) => {
                  // Submit the form programmatically
                  const form = (e.target as HTMLElement).closest('.task-panel')?.querySelector('form');
                  if (form) form.requestSubmit();
                }}
                className="h-8 px-3 text-xs"
              >
                {isPending ? "Saving..." : task ? "Save changes" : "Create task"}
              </Button>
            )}
            {task && canDelete && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleteTask.isPending}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition-colors"
                title="Delete task"
              >
                <Trash2 size={15} />
              </button>
            )}
            <button
              onClick={() => onOpenChange(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* ── Scrollable main content ── */}
        <div className="flex-1 overflow-y-auto scrollbar-hide">
          <form onSubmit={handleSave}>
            <div className="px-5 py-6 space-y-6">

              {/* Section 1: Metadata grid */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Status</label>
                  <Select value={status} onValueChange={(v) => setStatus(v as TaskStatus)} disabled={!canEdit}>
                    <SelectTrigger className="bg-input border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todo">To Do</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="review">Review</SelectItem>
                      <SelectItem value="done">Done</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Priority</label>
                  <Select value={priority} onValueChange={(v) => setPriority(v as TaskPriority)} disabled={!canEdit}>
                    <SelectTrigger className="bg-input border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="urgent">Urgent</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Deadline</label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal bg-input border-border h-9 text-sm",
                          !deadline && "text-muted-foreground"
                        )}
                        disabled={!canEdit}
                      >
                        <CalendarIcon size={14} className="mr-2 shrink-0" />
                        {deadline ? format(deadline, "MMM d, yyyy") : "Pick a date"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={deadline}
                        onSelect={setDeadline}
                        disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                        initialFocus
                        className={cn("p-3 pointer-events-auto")}
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Assignees</label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full justify-start text-left font-normal bg-input border-border h-9 text-sm"
                        disabled={!canEdit}
                      >
                        <Users size={14} className="mr-2 shrink-0 text-muted-foreground" />
                        {assigneeIds.length === 0
                          ? <span className="text-muted-foreground">Assign members</span>
                          : <span>{assigneeIds.length} assigned</span>
                        }
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-56 p-1" align="start">
                      {members.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-3">No members</p>
                      ) : (
                        members.map((m) => {
                          const name = m.profile?.name || m.profile?.email || "Unknown";
                          const checked = assigneeIds.includes(m.user_id);
                          return (
                            <button
                              key={m.user_id}
                              type="button"
                              onClick={() => toggleAssignee(m.user_id)}
                              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-accent/50 transition-colors"
                            >
                              <input type="checkbox" checked={checked} readOnly className="pointer-events-none accent-primary h-4 w-4 rounded" />
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary text-[10px] font-medium text-foreground">
                                {name.charAt(0).toUpperCase()}
                              </span>
                              <span className="text-sm text-foreground truncate">{name}</span>
                            </button>
                          );
                        })
                      )}
                    </PopoverContent>
                  </Popover>
                  {/* Assigned chips */}
                  {assigneeIds.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {assigneeIds.map((id) => {
                        const m = members.find((m) => m.user_id === id);
                        const name = m?.profile?.name || "Unknown";
                        return (
                          <span key={id} className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary/25 text-[9px]">
                              {name.charAt(0).toUpperCase()}
                            </span>
                            {name}
                            {canEdit && (
                              <button type="button" onClick={() => toggleAssignee(id)} className="ml-0.5 rounded-full hover:bg-primary/20 p-0.5">
                                <X size={9} />
                              </button>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2: Description */}
              <div className="border-t border-border pt-5">
                <SectionLabel>Description</SectionLabel>
                <Textarea
                  placeholder="Add a description..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  disabled={!canEdit}
                  className="scrollbar-hide resize-none bg-input border-border text-sm min-h-[80px]"
                />
              </div>

              {/* Section 3: Labels */}
              <div className="border-t border-border pt-5">
                <SectionLabel icon={<Tag size={12} />}>Labels</SectionLabel>
                <div className="flex flex-wrap gap-1.5">
                  {labels.map((label) => {
                    const active = selectedLabels.includes(label.id);
                    return (
                      <button
                        key={label.id}
                        type="button"
                        onClick={() => canEdit && toggleLabel(label.id)}
                        className={cn(
                          "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-all border",
                          active
                            ? `${label.bgClass} ${label.textClass} border-transparent`
                            : "bg-transparent border-border text-muted-foreground hover:text-foreground opacity-50 hover:opacity-80"
                        )}
                      >
                        {label.name}
                      </button>
                    );
                  })}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setShowNewLabel(!showNewLabel)}
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium border border-dashed border-border text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <Plus size={10} /> Add label
                    </button>
                  )}
                </div>
                {showNewLabel && (
                  <div className="mt-2.5 flex items-center gap-2 p-2 rounded-lg bg-muted border border-border">
                    <Input
                      placeholder="Label name"
                      value={newLabelName}
                      onChange={(e) => setNewLabelName(e.target.value)}
                      className="h-7 text-xs flex-1 bg-transparent border-border"
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleCreateLabel())}
                    />
                    <div className="flex gap-1">
                      {COLOR_OPTIONS.map((c) => (
                        <button
                          key={c.color}
                          type="button"
                          onClick={() => setNewLabelColor(c.color)}
                          className={cn(
                            "h-5 w-5 rounded-full transition-all",
                            c.bgClass,
                            newLabelColor === c.color ? "ring-2 ring-foreground ring-offset-1 ring-offset-background scale-110" : "opacity-60 hover:opacity-100"
                          )}
                        />
                      ))}
                    </div>
                    <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={handleCreateLabel} disabled={!newLabelName.trim()}>
                      Add
                    </Button>
                  </div>
                )}
              </div>

              {/* Section 4: Subtasks */}
              <div className="border-t border-border pt-5">
                <SectionLabel icon={<CheckSquare size={12} />}>Subtasks</SectionLabel>
                {subtasks.length > 0 && (
                  <div className="mb-3">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${subtaskProgress}%` }} />
                      </div>
                      <span className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">{completedSubtasks}/{subtasks.length}</span>
                    </div>
                    <div className="space-y-0.5 rounded-lg border border-border overflow-hidden">
                      {subtasks.map((st) => (
                        <div key={st.id} className="group flex items-center gap-2.5 px-3 py-2 hover:bg-accent/50 transition-colors">
                          <input
                            type="checkbox"
                            checked={st.completed}
                            onChange={() => toggleSubtask(st.id)}
                            className="shrink-0 accent-primary h-4 w-4 rounded"
                          />
                          <span className={cn("flex-1 text-sm", st.completed && "line-through opacity-40")}>
                            {st.title}
                          </span>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => deleteSubtask(st.id)}
                              className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all p-0.5"
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {canEdit && (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Add a subtask..."
                      value={newSubtaskTitle}
                      onChange={(e) => setNewSubtaskTitle(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddSubtask())}
                      className="h-8 text-sm bg-input border-border"
                    />
                    <Button type="button" size="sm" variant="ghost" onClick={handleAddSubtask} disabled={!newSubtaskTitle.trim()}>
                      <Plus size={14} />
                    </Button>
                  </div>
                )}
              </div>


              {/* Section 6: Attachments */}
              <div className="border-t border-border pt-5">
                <FileAttachments
                  taskId={task?.id || "new"}
                  attachments={attachments}
                  onChange={setAttachments}
                  uploadedBy={user?.id || ""}
                  uploadedByName={user?.name || ""}
                  readOnly={!canEdit}
                />
              </div>

            </div>


            {/* Review action buttons for admin/owner */}
            {canReview && (
              <div className="px-5 pb-5 pt-2 flex gap-2 border-t border-border mt-1">
                <p className="text-xs text-muted-foreground flex items-center mr-auto">Task is in Review</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setReviseDialogOpen(true)}
                  className="border-border text-foreground hover:bg-secondary"
                >
                  <RotateCcw size={13} className="mr-1" />
                  Send for Revision
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleAccept}
                  disabled={updateTask.isPending}
                >
                  <CheckCheck size={13} className="mr-1" />
                  Accept
                </Button>
              </div>
            )}
          </form>

          {/* ── Comments / Activity ── */}
          {task && (
            <div className="border-t border-border">
          {/* Comments header */}
              <div className="px-5 pt-5 pb-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Comments {comments.length > 0 ? `(${comments.length})` : ""}
                </p>
              </div>

              {/* Comments list */}
              <div className="px-5 pb-4 space-y-4">
                {comments.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">No comments yet. Start the conversation.</p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="flex gap-2.5">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/20 text-[11px] font-medium text-primary mt-0.5">
                        {c.user_name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0 rounded-lg bg-muted px-3 py-2">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-semibold text-foreground">{c.user_name}</span>
                          <span className="text-[10px] text-muted-foreground">{formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}</span>
                        </div>
                        <CommentText text={c.text} mentions={(c as any).mentions} />
                      </div>
                    </div>
                  ))
                )}
                <div ref={commentsEndRef} />
              </div>

              {/* Sticky comment input */}
              <div className="sticky bottom-0 border-t border-border bg-card px-5 py-4">
                <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <MentionInput
                      value={commentText}
                      onChange={(val, mentions) => { setCommentText(val); setCommentMentions(mentions); }}
                      onKeyDown={handleCommentKeyDown}
                      members={members}
                      placeholder="Write a comment... (@ to mention)"
                      rows={1}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSendComment}
                    disabled={!commentText.trim() || createComment.isPending}
                    className="shrink-0 h-9"
                  >
                    <Send size={14} />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Revise Dialog */}
      <Dialog open={reviseDialogOpen} onOpenChange={(o) => { setReviseDialogOpen(o); if (!o) setReviseComment(""); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send for Revision</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Describe what needs to be fixed. The task will be moved back to <strong>In Progress</strong> and your comment will be attached.
            </p>
            <Textarea
              placeholder="What needs to be improved or corrected?..."
              value={reviseComment}
              onChange={(e) => setReviseComment(e.target.value)}
              rows={4}
              className="resize-none bg-input border-border"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => { setReviseDialogOpen(false); setReviseComment(""); }}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={handleReviseSubmit}
              disabled={!reviseComment.trim() || revisePending}
            >
              {revisePending ? "Sending..." : "Send for Revision"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
