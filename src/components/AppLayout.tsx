import { useState, useCallback, useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useProjects } from "@/hooks/useProjects";
import {
  LayoutDashboard, FolderKanban, Columns3, BarChart3, History, Settings, Plus, LogOut, ChevronLeft, ChevronRight, HelpCircle, Sun, Moon, AlertTriangle, Volume2, VolumeOff,
} from "lucide-react";
import { getSoundEnabled, setSoundEnabled } from "@/utils/sounds";
import { getSidebarPosition, getCompactMode, getUserAvatar } from "@/pages/Settings";
import { NavLink } from "@/components/NavLink";
import CreateProjectDialog from "@/components/CreateProjectDialog";
import CommandPalette from "@/components/CommandPalette";
import ShortcutsModal from "@/components/ShortcutsModal";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useParams } from "react-router-dom";
import { getProjectColorClass } from "@/components/EditProjectDialog";
import { isPast, parseISO, differenceInCalendarDays } from "date-fns";

const navItems = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard },
  { title: "Projects", url: "/projects", icon: FolderKanban },
  { title: "Board", url: "/board", icon: Columns3 },
  { title: "Analytics", url: "/analytics", icon: BarChart3 },
  { title: "Activity", url: "/activity", icon: History },
  { title: "Settings", url: "/settings", icon: Settings },
];

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [soundEnabled, setSoundState] = useState(getSoundEnabled);
  const [sidebarPos, setSidebarPos] = useState(getSidebarPosition);
  const [avatar, setAvatarState] = useState(getUserAvatar);
  const [, forceUpdate] = useState(0);

  const { user, signOut } = useAuth();

  // Listen for layout/avatar changes from Settings
  useEffect(() => {
    const handler = () => { setSidebarPos(getSidebarPosition()); forceUpdate((n) => n + 1); };
    const avatarHandler = () => setAvatarState(getUserAvatar());
    window.addEventListener("taskflow:layout-change", handler);
    window.addEventListener("taskflow:avatar-change", avatarHandler);
    return () => { window.removeEventListener("taskflow:layout-change", handler); window.removeEventListener("taskflow:avatar-change", avatarHandler); };
  }, []);
  const { theme, toggleTheme } = useTheme();
  const { data: projects = [] } = useProjects();
  const navigate = useNavigate();
  const location = useLocation();
  const { projectId } = useParams<{ projectId: string }>();
  const currentProjectId = projectId || projects[0]?.id;

  const anyModalOpen = createOpen || shortcutsOpen;

  const handleNewTask = useCallback(() => {
    // If on a board page, trigger task dialog via a custom event
    window.dispatchEvent(new CustomEvent("taskflow:new-task"));
  }, []);

  useKeyboardShortcuts({
    onCommandPalette: () => setCmdOpen(true),
    onNewTask: handleNewTask,
    onNewProject: () => setCreateOpen(true),
    onShortcuts: () => setShortcutsOpen(true),
    isModalOpen: anyModalOpen || cmdOpen,
  });

  const handleSignOut = () => {
    signOut();
    navigate("/login");
  };

  const initials = user?.name
    ? user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : "U";

  const sidebarElement = (
    <aside className={`relative flex flex-col border-r border-border bg-sidebar transition-all duration-200 ${collapsed ? "w-14" : "w-60"}`}>
      {/* sidebar header */}
      <div className="flex h-14 items-center gap-2 border-b border-border px-3">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-primary to-accent">
          <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
            <path d="M3 4h14l-2 12H5L3 4z" stroke="white" strokeWidth="1.5" fill="none" />
            <path d="M7 8l3 3 3-3" stroke="white" strokeWidth="1.5" fill="none" />
          </svg>
        </div>
        {!collapsed && <span className="text-sm font-semibold text-foreground">TaskFlow</span>}
        <button onClick={() => setCollapsed(!collapsed)} className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground">
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {navItems.map((item) => (
          <NavLink
            key={item.title}
            to={item.url}
            end={item.url === "/"}
            className="relative flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
            activeClassName="bg-primary/10 text-foreground before:absolute before:left-0 before:top-1 before:bottom-1 before:w-[3px] before:rounded-full before:bg-primary"
          >
            <item.icon size={16} className="shrink-0" />
            {!collapsed && <span>{item.title}</span>}
          </NavLink>
        ))}

        {!collapsed && (
          <div className="mt-4 pt-4 border-t border-[hsl(0_0%_100%/0.05)]">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Projects</span>
              <button onClick={() => setCreateOpen(true)} className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-foreground">
                <Plus size={14} />
              </button>
            </div>
            {projects.length === 0 ? (
              <p className="px-2 py-3 text-xs text-muted-foreground">No projects yet</p>
            ) : (
              <div className="mt-1 space-y-0.5">
                {projects.map((p) => {
                  const isActive = location.pathname === `/board/${p.id}`;
                  const isOverdue = p.deadline && isPast(parseISO(p.deadline));
                  const daysLeft = p.deadline ? differenceInCalendarDays(parseISO(p.deadline), new Date()) : null;
                  const warnDeadline = !isOverdue && daysLeft !== null && daysLeft <= 3;
                  const dotClass = getProjectColorClass(p.color);
                  return (
                    <button key={p.id} onClick={() => navigate(`/board/${p.id}`)} className={`relative flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-sm text-left transition-all duration-150 ${isActive ? "bg-primary/10 text-foreground before:absolute before:left-0 before:top-1 before:bottom-1 before:w-[3px] before:rounded-full before:bg-primary" : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"}`}>
                      <div className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
                      <span className="truncate flex-1 text-left">{p.name}</span>
                      {(isOverdue || warnDeadline) && (
                        <AlertTriangle size={11} className={isOverdue ? "text-red-400 shrink-0" : "text-amber-400 shrink-0"} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </nav>

      <div className="border-t border-border p-2">
        <div className={`mb-1 flex ${collapsed ? "flex-col items-center gap-1" : "justify-between"} px-2`}>
          <button
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-all duration-200"
          >
            <Sun size={14} className={`absolute transition-all duration-300 ${theme === "light" ? "opacity-100 rotate-0 scale-100" : "opacity-0 rotate-90 scale-75"}`} />
            <Moon size={14} className={`absolute transition-all duration-300 ${theme === "dark" ? "opacity-100 rotate-0 scale-100" : "opacity-0 -rotate-90 scale-75"}`} />
          </button>
          <button
            onClick={() => { const next = !soundEnabled; setSoundState(next); setSoundEnabled(next); }}
            title={`Sound notifications: ${soundEnabled ? "On" : "Off"}`}
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors"
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeOff size={14} />}
          </button>
          <button
            onClick={() => setShortcutsOpen(true)}
            title="Keyboard shortcuts (?)"
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors"
          >
            <HelpCircle size={14} />
          </button>
        </div>

        <div className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${collapsed ? "justify-center" : ""}`}>
          {avatar ? (
            <img src={avatar} alt="Avatar" className="h-7 w-7 shrink-0 rounded-full object-cover" />
          ) : (
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-foreground">{initials}</div>
          )}
          {!collapsed && (
            <div className="flex-1 overflow-hidden">
              <p className="truncate text-sm font-medium text-foreground">{user?.name || "User"}</p>
              <p className="truncate text-xs text-muted-foreground" title={user?.email || ""}>{user?.email || ""}</p>
            </div>
          )}
          <button onClick={handleSignOut} className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground" title="Sign out">
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className={`flex h-screen w-full overflow-hidden bg-background ${sidebarPos === "right" ? "flex-row-reverse" : ""}`}
    >
      {sidebarElement}

      <main className="flex-1 overflow-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="h-full"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} />

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onCreateTask={handleNewTask}
        onCreateProject={() => { setCmdOpen(false); setCreateOpen(true); }}
        currentProjectId={currentProjectId}
      />

      <ShortcutsModal open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </motion.div>
  );
}
