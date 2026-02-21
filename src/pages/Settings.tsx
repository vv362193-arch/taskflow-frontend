import { useState, useRef, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useProjects } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  User, Bell, Palette, Shield, Upload, Trash2, Download, Check, X, Eye, EyeOff, Play, Sun, Moon, Monitor,
} from "lucide-react";
import {
  getSoundEnabled, setSoundEnabled, getSoundType, setSoundType,
  playBellSound, playChimeSound, playPopSound, playSoftSound, type SoundType,
} from "@/utils/sounds";
import {
  getNotificationPosition, setNotificationPosition, type NotifPosition,
} from "@/components/PushNotifications";
import { format } from "date-fns";

const TABS = [
  { id: "profile", label: "Profile", icon: User },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "account", label: "Account", icon: Shield },
] as const;

type TabId = (typeof TABS)[number]["id"];

// ── Notification event prefs ───────────────────────────────────────────────
const NOTIF_EVENTS = [
  { key: "task_assigned", label: "Task assigned to me" },
  { key: "status_changed", label: "Task status changed" },
  { key: "new_comment", label: "New comment on my tasks" },
  { key: "mentioned", label: "Mentioned in comment" },
  { key: "deadline", label: "Project deadline approaching" },
] as const;

function getNotifPref(key: string): boolean {
  try { return localStorage.getItem(`taskflow_notif_pref_${key}`) !== "false"; } catch { return true; }
}
function setNotifPref(key: string, v: boolean) {
  localStorage.setItem(`taskflow_notif_pref_${key}`, v ? "true" : "false");
}

// ── Compact mode ───────────────────────────────────────────────────────────
export function getCompactMode(): boolean {
  try { return localStorage.getItem("taskflow_compact_mode") === "true"; } catch { return false; }
}
export function setCompactMode(v: boolean) {
  localStorage.setItem("taskflow_compact_mode", v ? "true" : "false");
  document.documentElement.classList.toggle("compact", v);
}

// ── Sidebar position ──────────────────────────────────────────────────────
export function getSidebarPosition(): "left" | "right" {
  try { return (localStorage.getItem("taskflow_sidebar_position") as "left" | "right") || "left"; } catch { return "left"; }
}
export function setSidebarPosition(v: "left" | "right") {
  localStorage.setItem("taskflow_sidebar_position", v);
}

// ── Avatar helpers ─────────────────────────────────────────────────────────
export function getUserAvatar(): string | null {
  try { return localStorage.getItem("taskflow_user_avatar"); } catch { return null; }
}
export function setUserAvatar(v: string | null) {
  if (v) localStorage.setItem("taskflow_user_avatar", v);
  else localStorage.removeItem("taskflow_user_avatar");
  window.dispatchEvent(new Event("taskflow:avatar-change"));
}

// ══════════════════════════════════════════════════════════════════════════
// SETTINGS PAGE
// ══════════════════════════════════════════════════════════════════════════
export default function Settings() {
  const [activeTab, setActiveTab] = useState<TabId>("profile");

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-4xl px-6 py-8">
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your account and preferences</p>

        <div className="mt-8 flex flex-col sm:flex-row gap-8">
          {/* Left tab nav */}
          <nav className="flex sm:flex-col gap-1 sm:w-[200px] shrink-0 overflow-x-auto sm:overflow-visible scrollbar-hide">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                  activeTab === tab.id
                    ? "bg-primary/10 text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <tab.icon size={16} />
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Right content */}
          <div className="flex-1 min-w-0 max-w-[640px]">
            {activeTab === "profile" && <ProfileTab />}
            {activeTab === "notifications" && <NotificationsTab />}
            {activeTab === "appearance" && <AppearanceTab />}
            {activeTab === "account" && <AccountTab />}
          </div>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// PROFILE TAB
// ══════════════════════════════════════════════════════════════════════════
function ProfileTab() {
  const { user, refreshUser } = useAuth();
  const [avatar, setAvatar] = useState<string | null>(getUserAvatar);
  const [name, setName] = useState(user?.name || "");
  const [nameSaved, setNameSaved] = useState(false);
  const [email, setEmail] = useState(user?.email || "");
  const [changingEmail, setChangingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setAvatar(dataUrl);
      setUserAvatar(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const removeAvatar = () => {
    setAvatar(null);
    setUserAvatar(null);
  };

  const saveName = () => {
    if (name.length < 2 || name.length > 30) return;
    // Update in mock storage
    try {
      const users = JSON.parse(localStorage.getItem("tf_mock_users") || "[]");
      const cur = JSON.parse(localStorage.getItem("tf_mock_current_user") || "null");
      if (cur) {
        cur.name = name;
        localStorage.setItem("tf_mock_current_user", JSON.stringify(cur));
      }
      const idx = users.findIndex((u: any) => u.id === user?.id);
      if (idx >= 0) { users[idx].name = name; localStorage.setItem("tf_mock_users", JSON.stringify(users)); }
    } catch {}
    refreshUser();
    setNameSaved(true);
    setTimeout(() => setNameSaved(false), 2000);
  };

  const confirmEmail = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      toast({ title: "Invalid email format", variant: "destructive" });
      return;
    }
    try {
      const users = JSON.parse(localStorage.getItem("tf_mock_users") || "[]");
      const cur = JSON.parse(localStorage.getItem("tf_mock_current_user") || "null");
      if (cur) { cur.email = newEmail; localStorage.setItem("tf_mock_current_user", JSON.stringify(cur)); }
      const idx = users.findIndex((u: any) => u.id === user?.id);
      if (idx >= 0) { users[idx].email = newEmail; localStorage.setItem("tf_mock_users", JSON.stringify(users)); }
    } catch {}
    setEmail(newEmail);
    setChangingEmail(false);
    setNewEmail("");
    refreshUser();
    toast({ title: "Email updated successfully" });
  };

  const initials = user?.name?.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2) || "U";

  return (
    <div className="space-y-8">
      <Section title="Avatar">
        <div className="flex items-center gap-4">
          {avatar ? (
            <img src={avatar} alt="Avatar" className="h-20 w-20 rounded-full object-cover border-2 border-border" />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/20 text-2xl font-bold text-primary">
              {initials}
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload size={14} className="mr-1.5" /> Change avatar
            </Button>
            {avatar && (
              <button onClick={removeAvatar} className="text-xs text-muted-foreground hover:text-destructive transition-colors">
                Remove avatar
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
          </div>
        </div>
      </Section>

      <Section title="Display Name">
        <div className="flex items-center gap-3">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={30}
            className="max-w-xs"
          />
          <Button size="sm" onClick={saveName} disabled={name.length < 2}>Save</Button>
          {nameSaved && <span className="flex items-center gap-1 text-xs text-emerald-500"><Check size={14} /> Saved</span>}
        </div>
        {name.length < 2 && name.length > 0 && (
          <p className="mt-1 text-xs text-destructive">Min 2 characters</p>
        )}
      </Section>

      <Section title="Email">
        {!changingEmail ? (
          <div className="flex items-center gap-3">
            <span className="text-sm text-foreground">{email}</span>
            <Button variant="outline" size="sm" onClick={() => { setChangingEmail(true); setNewEmail(email); }}>
              Change email
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="max-w-xs" placeholder="New email" />
            <Button size="sm" onClick={confirmEmail}>Confirm</Button>
            <Button variant="ghost" size="sm" onClick={() => setChangingEmail(false)}>Cancel</Button>
          </div>
        )}
      </Section>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// NOTIFICATIONS TAB
// ══════════════════════════════════════════════════════════════════════════
function NotificationsTab() {
  const [soundOn, setSoundOn] = useState(getSoundEnabled);
  const [soundType, setSoundTypeState] = useState<SoundType>(getSoundType);
  const [position, setPosition] = useState<NotifPosition>(getNotificationPosition);
  const [prefs, setPrefs] = useState(() => {
    const p: Record<string, boolean> = {};
    NOTIF_EVENTS.forEach((e) => { p[e.key] = getNotifPref(e.key); });
    return p;
  });

  const toggleSound = (v: boolean) => { setSoundOn(v); setSoundEnabled(v); };
  const changeSoundType = (v: SoundType) => { setSoundTypeState(v); setSoundType(v); };
  const changePosition = (v: NotifPosition) => { setPosition(v); setNotificationPosition(v); };
  const togglePref = (key: string) => {
    setPrefs((p) => { const next = { ...p, [key]: !p[key] }; setNotifPref(key, next[key]); return next; });
  };

  const previewSound = () => {
    const sounds: Record<SoundType, () => void> = { bell: playBellSound, chime: playChimeSound, pop: playPopSound, soft: playSoftSound };
    sounds[soundType]();
  };

  const SOUND_OPTIONS: { value: SoundType; label: string }[] = [
    { value: "bell", label: "Bell" },
    { value: "chime", label: "Chime" },
    { value: "pop", label: "Pop" },
    { value: "soft", label: "Soft" },
  ];

  const POSITIONS: { value: NotifPosition; label: string }[] = [
    { value: "top-left", label: "Top Left" },
    { value: "top-right", label: "Top Right" },
    { value: "bottom-left", label: "Bottom Left" },
    { value: "bottom-right", label: "Bottom Right" },
  ];

  return (
    <div className="space-y-8">
      <Section title="Sound Settings">
        <div className="flex items-center justify-between">
          <Label>Enable notification sounds</Label>
          <Switch checked={soundOn} onCheckedChange={toggleSound} />
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Label className="shrink-0">Sound type</Label>
          <select
            value={soundType}
            onChange={(e) => changeSoundType(e.target.value as SoundType)}
            className="h-9 rounded-md border border-border bg-secondary px-3 text-sm text-foreground"
          >
            {SOUND_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <Button variant="outline" size="sm" onClick={previewSound}>
            <Play size={13} className="mr-1" /> Preview
          </Button>
        </div>
      </Section>

      <Section title="Notification Position">
        <div className="grid grid-cols-2 gap-2 w-fit">
          {POSITIONS.map((p) => (
            <button
              key={p.value}
              onClick={() => changePosition(p.value)}
              className={cn(
                "flex items-center justify-center rounded-lg border-2 px-4 py-3 text-xs font-medium transition-all",
                position === p.value
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border bg-secondary text-muted-foreground hover:border-muted-foreground"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Notification Events">
        <div className="space-y-3">
          {NOTIF_EVENTS.map((e) => (
            <div key={e.key} className="flex items-center justify-between">
              <Label className="text-sm normal-case tracking-normal">{e.label}</Label>
              <Switch checked={prefs[e.key]} onCheckedChange={() => togglePref(e.key)} />
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// APPEARANCE TAB
// ══════════════════════════════════════════════════════════════════════════
function AppearanceTab() {
  const { theme, setTheme } = useTheme();
  const [sidebarPos, setSidebarPos] = useState(getSidebarPosition);
  const [compact, setCompact] = useState(getCompactMode);

  const themes = [
    { value: "light" as const, label: "Light", icon: Sun },
    { value: "dark" as const, label: "Dark", icon: Moon },
    { value: "system" as const, label: "System", icon: Monitor },
  ];

  const toggleSidebar = () => {
    const next = sidebarPos === "left" ? "right" : "left";
    setSidebarPos(next);
    setSidebarPosition(next);
    window.dispatchEvent(new Event("taskflow:layout-change"));
  };

  const toggleCompact = (v: boolean) => {
    setCompact(v);
    setCompactMode(v);
    window.dispatchEvent(new Event("taskflow:layout-change"));
  };

  return (
    <div className="space-y-8">
      <Section title="Theme">
        <div className="flex gap-3">
          {themes.map((t) => (
            <button
              key={t.value}
              onClick={() => setTheme(t.value)}
              className={cn(
                "flex flex-col items-center gap-2 rounded-xl border-2 px-6 py-4 text-sm font-medium transition-all",
                theme === t.value
                  ? "border-primary bg-primary/10 text-foreground scale-[1.02]"
                  : "border-border bg-secondary text-muted-foreground hover:border-muted-foreground"
              )}
            >
              <t.icon size={20} />
              {t.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Sidebar">
        <div className="flex items-center justify-between">
          <Label className="text-sm normal-case tracking-normal">Sidebar position</Label>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setSidebarPos("left"); setSidebarPosition("left"); window.dispatchEvent(new Event("taskflow:layout-change")); }}
              className={cn("rounded-md px-3 py-1.5 text-xs font-medium border transition-all", sidebarPos === "left" ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground")}
            >Left</button>
            <button
              onClick={() => { setSidebarPos("right"); setSidebarPosition("right"); window.dispatchEvent(new Event("taskflow:layout-change")); }}
              className={cn("rounded-md px-3 py-1.5 text-xs font-medium border transition-all", sidebarPos === "right" ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground")}
            >Right</button>
          </div>
        </div>
      </Section>

      <Section title="Compact Mode">
        <div className="flex items-center justify-between">
          <Label className="text-sm normal-case tracking-normal">Compact UI</Label>
          <Switch checked={compact} onCheckedChange={toggleCompact} />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Reduce padding and spacing throughout the app</p>
      </Section>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// ACCOUNT TAB
// ══════════════════════════════════════════════════════════════════════════
function AccountTab() {
  const { user, signOut } = useAuth();
  const { data: projects = [] } = useProjects();
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwError, setPwError] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleteText, setDeleteText] = useState("");

  const updatePassword = () => {
    setPwError("");
    // Check current password
    try {
      const users = JSON.parse(localStorage.getItem("tf_mock_users") || "[]");
      const u = users.find((u: any) => u.id === user?.id);
      if (u && u.password !== currentPw) { setPwError("Current password is incorrect"); return; }
    } catch {}
    if (newPw.length < 6) { setPwError("New password must be at least 6 characters"); return; }
    if (newPw !== confirmPw) { setPwError("Passwords do not match"); return; }
    try {
      const users = JSON.parse(localStorage.getItem("tf_mock_users") || "[]");
      const idx = users.findIndex((u: any) => u.id === user?.id);
      if (idx >= 0) { users[idx].password = newPw; localStorage.setItem("tf_mock_users", JSON.stringify(users)); }
    } catch {}
    setCurrentPw(""); setNewPw(""); setConfirmPw("");
    toast({ title: "Password updated" });
  };

  const exportData = () => {
    const data: any = { profile: { name: user?.name, email: user?.email, avatar: getUserAvatar() } };
    try { data.projects = JSON.parse(localStorage.getItem("tf_mock_projects") || "[]").filter((p: any) => {
      const members = JSON.parse(localStorage.getItem("tf_mock_members") || "[]");
      return p.owner_id === user?.id || members.some((m: any) => m.project_id === p.id && m.user_id === user?.id);
    }); } catch {}
    try { data.tasks = JSON.parse(localStorage.getItem("tf_mock_tasks") || "[]").filter((t: any) =>
      t.assignee_id === user?.id || (t.assignee_ids || []).includes(user?.id)
    ); } catch {}
    try { data.comments = JSON.parse(localStorage.getItem("tf_mock_comments") || "[]").filter((c: any) => c.user_id === user?.id); } catch {}
    try { data.activities = JSON.parse(localStorage.getItem("taskflow_activities") || "[]").filter((a: any) => a.userId === user?.id); } catch {}

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(user?.name || "user").replace(/\s+/g, "_")}_taskflow_data_${format(new Date(), "yyyy-MM-dd")}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Data exported successfully" });
  };

  const deleteAccount = () => {
    if (deleteText !== "DELETE") return;
    try {
      // Remove user from all data
      const users = JSON.parse(localStorage.getItem("tf_mock_users") || "[]").filter((u: any) => u.id !== user?.id);
      localStorage.setItem("tf_mock_users", JSON.stringify(users));
      const members = JSON.parse(localStorage.getItem("tf_mock_members") || "[]").filter((m: any) => m.user_id !== user?.id);
      localStorage.setItem("tf_mock_members", JSON.stringify(members));
      // Unassign from tasks
      const tasks = JSON.parse(localStorage.getItem("tf_mock_tasks") || "[]").map((t: any) => ({
        ...t,
        assignee_id: t.assignee_id === user?.id ? null : t.assignee_id,
        assignee_ids: (t.assignee_ids || []).filter((id: string) => id !== user?.id),
      }));
      localStorage.setItem("tf_mock_tasks", JSON.stringify(tasks));
      // Remove comments
      const comments = JSON.parse(localStorage.getItem("tf_mock_comments") || "[]").filter((c: any) => c.user_id !== user?.id);
      localStorage.setItem("tf_mock_comments", JSON.stringify(comments));
      localStorage.removeItem("tf_mock_current_user");
      localStorage.removeItem("taskflow_token");
      localStorage.removeItem("taskflow_user_avatar");
    } catch {}
    toast({ title: "Account deleted" });
    signOut();
  };

  return (
    <div className="space-y-8">
      <Section title="Change Password">
        <div className="space-y-3 max-w-xs">
          <div className="relative">
            <Input type={showCurrent ? "text" : "password"} value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} placeholder="Current password" />
            <button type="button" onClick={() => setShowCurrent(!showCurrent)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              {showCurrent ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <div className="relative">
            <Input type={showNew ? "text" : "password"} value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="New password" />
            <button type="button" onClick={() => setShowNew(!showNew)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              {showNew ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <Input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} placeholder="Confirm new password" />
          {pwError && <p className="text-xs text-destructive">{pwError}</p>}
          <Button size="sm" onClick={updatePassword}>Update password</Button>
        </div>
      </Section>

      <Section title="Export My Data">
        <Button variant="outline" size="sm" onClick={exportData}>
          <Download size={14} className="mr-1.5" /> Export all my data
        </Button>
      </Section>

      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
        <h3 className="text-sm font-semibold text-destructive">Delete Account</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          This action is permanent and cannot be undone. All your data will be deleted.
        </p>
        {!deleteConfirm ? (
          <Button variant="destructive" size="sm" className="mt-3" onClick={() => setDeleteConfirm(true)}>
            <Trash2 size={14} className="mr-1.5" /> Delete my account
          </Button>
        ) : (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-foreground">Type <strong>DELETE</strong> to confirm:</p>
            <Input value={deleteText} onChange={(e) => setDeleteText(e.target.value)} className="max-w-[200px]" placeholder="DELETE" />
            <div className="flex gap-2">
              <Button variant="destructive" size="sm" disabled={deleteText !== "DELETE"} onClick={deleteAccount}>
                Confirm deletion
              </Button>
              <Button variant="ghost" size="sm" onClick={() => { setDeleteConfirm(false); setDeleteText(""); }}>Cancel</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Section wrapper ────────────────────────────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-border pb-6 last:border-0">
      <h3 className="text-sm font-semibold text-foreground mb-4">{title}</h3>
      {children}
    </div>
  );
}
