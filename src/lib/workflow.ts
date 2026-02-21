import type { TaskStatus } from "./api";
import type { MemberRole } from "./api";

// Valid forward transitions (skipping Review → Done is NOT allowed)
const ALLOWED_FORWARD: Record<TaskStatus, TaskStatus[]> = {
  todo: ["in_progress", "review"],
  in_progress: ["review"],
  review: ["done"],
  done: [],
};

// Backward transitions are always allowed for authorized roles
const ALLOWED_BACKWARD: Record<TaskStatus, TaskStatus[]> = {
  done: ["review", "in_progress", "todo"],
  review: ["in_progress", "todo"],
  in_progress: ["todo"],
  todo: [],
};

// Worker can only move forward to in_progress or review
const WORKER_ALLOWED: Record<TaskStatus, TaskStatus[]> = {
  todo: ["in_progress", "review"],
  in_progress: ["review"],
  review: [],
  done: [],
};

export interface MoveResult {
  allowed: boolean;
  message?: string;
}

export function validateMove(
  from: TaskStatus,
  to: TaskStatus,
  role: MemberRole
): MoveResult {
  if (from === to) return { allowed: true };

  // Determine direction
  const order: TaskStatus[] = ["todo", "in_progress", "review", "done"];
  const fromIdx = order.indexOf(from);
  const toIdx = order.indexOf(to);
  const isForward = toIdx > fromIdx;

  if (role === "worker") {
    if (WORKER_ALLOWED[from]?.includes(to)) {
      return { allowed: true };
    }
    if (to === "done") {
      return {
        allowed: false,
        message: "Task must go through Review. Only the Admin or Owner can complete tasks.",
      };
    }
    return {
      allowed: false,
      message: "You don't have permission for this move.",
    };
  }

  // Owner and Admin can move to Done from anywhere
  if ((role === "owner" || role === "admin") && to === "done") {
    return { allowed: true };
  }

  // Owner, admin, or responsible
  if (isForward) {
    if (ALLOWED_FORWARD[from]?.includes(to)) {
      return { allowed: true };
    }
    return {
      allowed: false,
      message: "Cannot skip steps. Task must go through Review before completion.",
    };
  } else {
    // Backward always allowed for owner/admin/responsible
    return { allowed: true };
  }
}

export const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  responsible: "Responsible",
  worker: "Worker",
};
