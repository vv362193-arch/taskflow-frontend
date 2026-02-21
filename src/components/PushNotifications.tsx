import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { playNotificationDing } from "@/utils/sounds";
import { cn } from "@/lib/utils";

export type NotifPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export function getNotificationPosition(): NotifPosition {
  try { return (localStorage.getItem("taskflow_notification_position") as NotifPosition) || "top-right"; } catch { return "top-right"; }
}
export function setNotificationPosition(v: NotifPosition) {
  localStorage.setItem("taskflow_notification_position", v);
}

export interface PushNotifPayload {
  id: string;
  actorName: string;
  actorInitial: string;
  actorId?: string;
  taskTitle: string;
  taskId?: string;
  projectId?: string;
  message: string;
  fromStatus: string;
  toStatus: string;
}

const STATUS_DOT: Record<string, string> = {
  todo: "bg-zinc-400",
  in_progress: "bg-blue-500",
  review: "bg-amber-500",
  done: "bg-emerald-500",
};

const STATUS_LABEL: Record<string, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "Review",
  done: "Done",
};

const MAX_VISIBLE = 3;
const AUTO_DISMISS_MS = 5000;

export default function PushNotifications() {
  const [notifications, setNotifications] = useState<PushNotifPayload[]>([]);
  const [position, setPosition] = useState<NotifPosition>(getNotificationPosition);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const navigate = useNavigate();

  // Listen for position changes from settings
  useEffect(() => {
    const handler = () => setPosition(getNotificationPosition());
    window.addEventListener("storage", handler);
    // Also listen for in-tab changes
    const interval = setInterval(() => {
      const cur = getNotificationPosition();
      setPosition((prev) => prev !== cur ? cur : prev);
    }, 1000);
    return () => { window.removeEventListener("storage", handler); clearInterval(interval); };
  }, []);

  const dismiss = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    const timer = timers.current.get(id);
    if (timer) { clearTimeout(timer); timers.current.delete(id); }
  }, []);

  const handlePush = useCallback((e: Event) => {
    const detail = (e as CustomEvent<PushNotifPayload>).detail;
    // Skip if the current user is the actor (don't notify yourself)
    try {
      const raw = localStorage.getItem("tf_mock_current_user");
      if (raw) {
        const currentUser = JSON.parse(raw);
        if (currentUser?.id && detail.actorId && currentUser.id === detail.actorId) return;
      }
    } catch { /* ignore */ }
    playNotificationDing();
    setNotifications((prev) => [detail, ...prev].slice(0, MAX_VISIBLE + 2));
    const timer = setTimeout(() => dismiss(detail.id), AUTO_DISMISS_MS);
    timers.current.set(detail.id, timer);
  }, [dismiss]);

  useEffect(() => {
    window.addEventListener("taskflow:push-notification", handlePush);
    return () => {
      window.removeEventListener("taskflow:push-notification", handlePush);
      timers.current.forEach((t) => clearTimeout(t));
    };
  }, [handlePush]);

  const handleClick = (notif: PushNotifPayload) => {
    dismiss(notif.id);
    if (notif.projectId) {
      navigate(`/board/${notif.projectId}`);
    }
  };

  const visible = notifications.slice(0, MAX_VISIBLE);

  const isRight = position.includes("right");
  const isTop = position.includes("top");

  const posClasses = cn(
    "fixed z-[100] flex flex-col gap-2 pointer-events-none",
    isTop ? "top-4" : "bottom-4",
    isRight ? "right-4" : "left-4",
  );

  const slideX = isRight ? 100 : -100;
  const exitX = isRight ? 60 : -60;

  return (
    <div className={posClasses} style={{ width: 360 }}>
      <AnimatePresence mode="popLayout">
        {visible.map((notif) => (
          <motion.div
            key={notif.id}
            layout
            initial={{ opacity: 0, x: slideX }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: exitX, transition: { duration: 0.2 } }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="pointer-events-auto rounded-xl border border-border bg-card shadow-2xl p-4 cursor-pointer relative group"
            onClick={() => handleClick(notif)}
          >
            <button
              onClick={(e) => { e.stopPropagation(); dismiss(notif.id); }}
              className="absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground transition-opacity"
            >
              <X size={12} />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-primary">
                {notif.actorInitial}
              </div>
              <p className="flex-1 text-sm font-medium text-foreground leading-snug">{notif.message}</p>
            </div>

            <p className="mt-1.5 ml-[36px] text-sm font-semibold text-foreground truncate">{notif.taskTitle}</p>

            <div className="mt-2 ml-[36px] flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOT[notif.fromStatus] || "bg-zinc-400")} />
                {STATUS_LABEL[notif.fromStatus] || notif.fromStatus}
              </span>
              <span className="text-muted-foreground text-[11px]">→</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOT[notif.toStatus] || "bg-zinc-400")} />
                {STATUS_LABEL[notif.toStatus] || notif.toStatus}
              </span>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ── Helper to dispatch push notifications ──────────────────────────────────
export function dispatchPushNotification(payload: Omit<PushNotifPayload, "id">) {
  const detail: PushNotifPayload = { ...payload, id: crypto.randomUUID() };
  window.dispatchEvent(new CustomEvent("taskflow:push-notification", { detail }));
}

export function notifyTaskStatusChange({
  actorName, actorInitial, actorId, taskTitle, taskId, projectId, fromStatus, toStatus, assigneeIds,
}: {
  actorName: string; actorInitial: string; actorId: string; taskTitle: string;
  taskId?: string; projectId?: string; fromStatus: string; toStatus: string; assigneeIds: string[];
}) {
  const otherAssignees = assigneeIds.filter((id) => id !== actorId);
  if (otherAssignees.length === 0) return;

  let message: string;
  if (toStatus === "in_progress" && (fromStatus === "review" || fromStatus === "done")) {
    message = `${actorName} sent back for revision`;
  } else if (toStatus === "in_progress") {
    message = `${actorName} started working on a task`;
  } else if (toStatus === "review") {
    message = `${actorName} submitted for review`;
  } else if (toStatus === "done") {
    message = `${actorName} completed a task`;
  } else {
    message = `${actorName} moved a task`;
  }

  dispatchPushNotification({
    actorName, actorInitial, actorId, taskTitle, taskId, projectId, message, fromStatus, toStatus,
  });
}
