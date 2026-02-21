# TaskFlow — Complete Technical Overview

## 1. TECH STACK

| Layer | Technology | Version |
|---|---|---|
| **Frontend** | React | ^18.3.1 |
| **Language** | TypeScript | (via Vite) |
| **Build** | Vite | (config-based) |
| **UI Library** | shadcn/ui + Radix primitives | Multiple @radix-ui packages |
| **Styling** | Tailwind CSS + tailwindcss-animate | Class-based with HSL design tokens in `index.css` |
| **State/Data** | TanStack React Query | ^5.83.0 |
| **Routing** | react-router-dom | ^6.30.1 |
| **DnD** | @dnd-kit/core + @dnd-kit/utilities | ^6.3.1 / ^3.2.2 |
| **Animations** | framer-motion | ^12.34.3 |
| **HTTP** | Axios (unused — mock mode active) | ^1.13.5 |
| **Charts** | Recharts | ^2.15.4 |
| **Forms** | react-hook-form + zod + @hookform/resolvers | ^7.61.1 / ^3.25.76 |
| **Toasts** | sonner + radix toast | ^1.7.4 |
| **Date** | date-fns | ^3.6.0 |
| **Font** | Plus Jakarta Sans | Google Fonts CDN |

---

## 2. PROJECT STRUCTURE

```
src/
├── App.tsx                  # Root: providers + routes
├── main.tsx                 # Entry point
├── index.css                # Design tokens (dark/light), base styles
├── App.css                  # (minimal)
├── vite-env.d.ts
│
├── pages/
│   ├── Login.tsx            # /login
│   ├── Register.tsx         # /register
│   ├── Dashboard.tsx        # / (home)
│   ├── Projects.tsx         # /projects
│   ├── Board.tsx            # /board, /board/:projectId (Kanban)
│   ├── Analytics.tsx        # /analytics, /analytics/:projectId
│   ├── Activity.tsx         # /activity
│   ├── Settings.tsx         # /settings (Profile/Notif/Appearance/Account)
│   └── NotFound.tsx         # 404
│
├── components/
│   ├── AppLayout.tsx        # Sidebar + main content layout
│   ├── ProtectedRoute.tsx   # Auth guard
│   ├── CommandPalette.tsx   # ⌘K palette
│   ├── ShortcutsModal.tsx   # ? keyboard shortcuts modal
│   ├── NotificationBell.tsx # Bell icon + notification history dropdown
│   ├── PushNotifications.tsx# Rich push cards + dispatchPushNotification()
│   ├── TaskCard.tsx         # Card in Kanban column
│   ├── DraggableTaskCard.tsx# DnD wrapper around TaskCard
│   ├── KanbanColumn.tsx     # Single column (droppable)
│   ├── TaskDialog.tsx       # Task side panel (view/edit)
│   ├── ListView.tsx         # List view for tasks
│   ├── TableView.tsx        # Table view for tasks
│   ├── BoardCustomizePanel.tsx # Column visibility/order settings
│   ├── CreateProjectDialog.tsx
│   ├── EditProjectDialog.tsx
│   ├── InviteMemberDialog.tsx
│   ├── ExportButton.tsx     # Print/PDF export
│   ├── DashboardCalendar.tsx# Calendar widget on Dashboard
│   ├── FileAttachments.tsx  # File upload on tasks
│   ├── MentionInput.tsx     # @mention in comments
│   ├── NavLink.tsx          # Sidebar nav item
│   └── ui/                  # ~40 shadcn/ui primitives
│
├── contexts/
│   ├── AuthContext.tsx       # User session (token-based)
│   └── ThemeContext.tsx      # Dark/Light/System theme
│
├── hooks/
│   ├── useProjects.ts       # CRUD projects + members + roles
│   ├── useTasks.ts          # CRUD tasks
│   ├── useComments.ts       # CRUD comments
│   ├── useActivities.ts     # Read activity feed
│   ├── useNotifications.ts  # Read/mark-read notifications
│   ├── useLabels.ts         # CRUD labels
│   ├── useKeyboardShortcuts.ts # Global hotkeys
│   ├── use-mobile.tsx       # Responsive breakpoint
│   └── use-toast.ts         # Toast hook
│
├── lib/
│   ├── api.ts               # Type definitions + API routing (mock vs real)
│   ├── mockApi.ts           # Full localStorage-based mock backend
│   ├── activity.ts          # Activity log read/write
│   ├── notifications.ts     # Notification store read/write
│   ├── labels.ts            # Label CRUD + presets
│   ├── workflow.ts          # Task status transition rules per role
│   └── utils.ts             # cn() helper
│
├── utils/
│   └── sounds.ts            # Web Audio API notification sounds
│
├── integrations/supabase/   # Supabase client + types (auto-generated, unused in mock mode)
└── test/                    # Vitest setup
```

---

## 3. DATA MODELS

### AuthUser
```ts
{ id: string; name: string; email: string }
```

### StoredUser (internal mock)
```ts
{ id: string; name: string; email: string; password: string }
```

### Project
```ts
{ id: string; name: string; description: string; owner_id: string;
  created_at: string; deadline?: string | null; color?: ProjectColor }
// ProjectColor = "indigo" | "emerald" | "amber" | "red" | "pink" | "cyan"
```

### ProjectMember
```ts
{ id: string; project_id: string; user_id: string; role: string;
  joined_at: string; profile?: { id: string; name: string; email: string } }
```

### Task
```ts
{ id: string; title: string; description: string; status: TaskStatus;
  priority: TaskPriority; assignee_id: string | null; assignee_ids: string[];
  project_id: string; deadline: string | null; position: number;
  created_at: string; labels: string[]; subtasks: Subtask[];
  attachments: TaskAttachment[] }
// TaskStatus = "todo" | "in_progress" | "review" | "done"
// TaskPriority = "low" | "medium" | "high" | "urgent"
```

### Subtask
```ts
{ id: string; title: string; completed: boolean; createdAt: string }
```

### TaskAttachment
```ts
{ id: string; name: string; size: number; type: string;
  dataUrl: string; createdAt: string; uploadedBy: string; uploadedByName: string }
```

### Comment
```ts
{ id: string; task_id: string; user_id: string; user_name: string;
  text: string; mentions?: MentionEntry[]; created_at: string }
// MentionEntry = { userId: string; name: string }
```

### ActivityEvent
```ts
{ id: string; projectId: string; userId: string; userName: string;
  userInitial: string; action: ActivityAction; details: string;
  taskId?: string; taskTitle?: string; createdAt: string }
// ActivityAction = "task_created" | "task_moved" | "task_assigned" |
//   "task_completed" | "comment_added" | "member_invited" | "subtask_completed"
```

### Notification
```ts
{ id: string; userId: string; activityId: string; read: boolean;
  createdAt: string; text: string; taskId?: string; projectId?: string;
  actorInitial: string; actorName: string }
```

### Label
```ts
{ id: string; name: string; color: string; bgClass: string;
  textClass: string; isCustom?: boolean }
```

### PushNotifPayload
```ts
{ id: string; actorName: string; actorInitial: string; actorId?: string;
  taskTitle: string; taskId?: string; projectId?: string;
  message: string; fromStatus: string; toStatus: string }
```

---

## 4. LOCALSTORAGE KEYS

| Key | Format | Purpose |
|---|---|---|
| `tf_mock_users` | JSON array of StoredUser | All registered users |
| `tf_mock_projects` | JSON array of Project | All projects |
| `tf_mock_members` | JSON array of ProjectMember | Project memberships |
| `tf_mock_tasks` | JSON array of Task | All tasks |
| `tf_mock_comments` | JSON array of Comment | All comments |
| `tf_mock_current_user` | JSON object (AuthUser or userId string) | Current logged-in user |
| `taskflow_token` | String `"mock_token_{userId}"` | Auth session token |
| `taskflow_theme` | String `"dark"/"light"/"system"` | Theme preference |
| `taskflow_activity` | JSON array of ActivityEvent (max 500) | Activity log |
| `taskflow_notifications` | JSON array of Notification (max 200) | Notification history |
| `taskflow_labels` | JSON array of Label | Custom + preset labels |
| `taskflow_sound_enabled` | String `"true"/"false"` | Sound toggle |
| `taskflow_sound_type` | String `"bell"/"chime"/"pop"/"soft"` | Selected sound |
| `taskflow_notification_position` | String `"top-left"/"top-right"/...` | Push position |
| `taskflow_notif_pref_{event}` | String `"true"/"false"` | Per-event notification toggles |
| `taskflow_compact_mode` | String `"true"/"false"` | Compact UI mode |
| `taskflow_sidebar_position` | String `"left"/"right"` | Sidebar side |
| `taskflow_user_avatar` | Base64 data URL string | Custom avatar |
| `taskflow_board_settings_{projectId}` | JSON BoardSettings object | Column order/visibility per project |

---

## 5. AUTHENTICATION

- **Mechanism**: Token-based mock auth. On login/register, a `mock_token_{userId}` is stored in `taskflow_token`.
- **Session**: `AuthContext` checks for token on mount, calls `mockAuthApi.me()` to hydrate user.
- **Guard**: `<ProtectedRoute>` wraps all authenticated routes; redirects to `/login` if no user.
- **Roles**: Determined per-project via `useCurrentUserRole(projectId)` hook — reads `tf_mock_members` and matches `user_id` to current user. Roles: `owner`, `admin`, `responsible`, `worker`.
- **Current user**: Extracted from token string: `token.replace("mock_token_", "")`.

---

## 6. API / DATA LAYER

- **Pattern**: `src/lib/api.ts` exports typed API objects (`authApi`, `projectsApi`, `tasksApi`, `commentsApi`, `dashboardApi`, `analyticsApi`). If `VITE_API_URL` is not set (current state), all route to `src/lib/mockApi.ts` which uses localStorage.
- **Standalone stores**: `activity.ts`, `notifications.ts`, `labels.ts` — direct localStorage read/write, not routed through the API layer.
- **Hooks**: All data fetching uses TanStack Query (`useQuery`/`useMutation`) in `src/hooks/`.

### All API functions

| Module | Functions |
|---|---|
| `authApi` | `register`, `login`, `me` |
| `projectsApi` | `list`, `create`, `update`, `delete`, `members`, `invite`, `updateMemberRole`, `transferOwnership` |
| `tasksApi` | `list`, `create`, `update`, `delete` |
| `commentsApi` | `list`, `create` |
| `dashboardApi` | `stats`, `overdue` |
| `analyticsApi` | `get` |
| `labelsApi` | `list`, `create`, `delete` |
| `activity` | `getActivities`, `addActivity`, `getActivitiesForTask`, `getActivitiesForProject` |
| `notifications` | `getNotifications`, `addNotification`, `markAllRead`, `generateNotifications` |

---

## 7. ROUTING

| Route | Component | Auth Required |
|---|---|---|
| `/login` | Login | No |
| `/register` | Register | No |
| `/` | Dashboard | Yes |
| `/projects` | Projects | Yes |
| `/board` | Board | Yes |
| `/board/:projectId` | Board | Yes |
| `/analytics` | Analytics | Yes |
| `/analytics/:projectId` | Analytics | Yes |
| `/activity` | Activity | Yes |
| `/settings` | Settings | Yes |
| `*` | NotFound | No |

All authenticated routes are wrapped in `<ProtectedRoute>` → `<AppLayout>` (sidebar + outlet).

---

## 8. FEATURES

### ✅ Fully Implemented
- **Auth**: Register, login, logout, session persistence
- **Projects**: Create, edit, delete, list, color-coded
- **Team**: Invite members by email, role assignment (Owner/Admin/Responsible/Worker), role changes, ownership transfer
- **Kanban Board**: Drag-and-drop, column visibility/reorder, search/filter by status
- **Tasks**: Create, edit, delete, priority, deadline, multi-assignee, labels, subtasks, file attachments
- **Workflow**: Role-based status transitions (workers can't mark Done, admin/owner can bypass Review)
- **Comments**: @mentions with autocomplete, per-task threads
- **Activity Log**: Tracks all events, filterable by type, grouped by date
- **Notifications**: Bell icon with history, rich push cards (stackable, positioned, auto-dismiss), sound effects (4 types)
- **Analytics**: Status/priority distribution charts, completion rate, per-member stats
- **Dashboard**: Stats cards, overdue tasks, calendar with task pills
- **Settings**: Profile (avatar/name/email), Notifications (sound/position/events), Appearance (theme/sidebar/compact), Account (password/export/delete)
- **Theme**: Dark/Light/System with OS listener, full semantic token system
- **Keyboard Shortcuts**: ⌘K palette, G+D/P/B/A navigation, ? shortcuts modal
- **Export**: Print/PDF report with formatted dates
- **Responsive**: Mobile-aware sidebar, compact mode

### ⚠️ Known Issues / Partial
- **Real API**: Axios client configured but unused — entire app runs on localStorage mock
- **Supabase**: Client/types exist but not actively used for data (Cloud is connected but app uses mock layer)
- **`tf_mock_current_user`** key stores inconsistent formats (sometimes userId string, sometimes full object) depending on code path
- **Push notifications**: Self-notification filtering was recently fixed (actorId check)
- **File attachments**: Stored as base64 in localStorage — no real file storage
