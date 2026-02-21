import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useProjects, useProjectMembers } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import {
  SquareCheckBig, FolderKanban, Zap, Users, LayoutDashboard, Columns3, BarChart3, Plus, ArrowRight, Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onCreateTask: () => void;
  onCreateProject: () => void;
  currentProjectId?: string;
}

type ResultItem =
  | { kind: "task"; id: string; title: string; status: string; projectName: string; projectId: string }
  | { kind: "project"; id: string; name: string }
  | { kind: "action"; id: string; label: string; icon: React.ReactNode; shortcut?: string; action: () => void }
  | { kind: "member"; id: string; name: string; projectName: string };

const STATUS_LABELS: Record<string, string> = {
  todo: "To Do", in_progress: "In Progress", review: "Review", done: "Done",
};
const STATUS_COLORS: Record<string, string> = {
  todo: "bg-muted text-muted-foreground",
  in_progress: "bg-blue-500/20 text-blue-400",
  review: "bg-yellow-500/20 text-yellow-400",
  done: "bg-green-500/20 text-green-400",
};

function highlight(text: string, query: string) {
  if (!query.trim()) return <span>{text}</span>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return <span>{text}</span>;
  return (
    <span>
      {text.slice(0, idx)}
      <mark className="bg-primary/30 text-foreground rounded-[2px] px-0">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </span>
  );
}

export default function CommandPalette({ open, onClose, onCreateTask, onCreateProject, currentProjectId }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks(currentProjectId);
  const { data: rawMembers } = useProjectMembers(currentProjectId);
  const members = Array.isArray(rawMembers) ? rawMembers : [];

  // All tasks across all projects — we use currentProjectId tasks for now;
  // a real multi-project fetch would be separate but this covers the common case
  const allTasks = tasks;

  const actions = useMemo<ResultItem[]>(() => [
    {
      kind: "action", id: "a-new-task", label: "Create new task", icon: <Plus size={14} />, shortcut: "⌘N",
      action: () => { onClose(); onCreateTask(); },
    },
    {
      kind: "action", id: "a-new-project", label: "Create new project", icon: <Plus size={14} />, shortcut: "⌘⇧N",
      action: () => { onClose(); onCreateProject(); },
    },
    {
      kind: "action", id: "a-dashboard", label: "Go to Dashboard", icon: <LayoutDashboard size={14} />, shortcut: "GD",
      action: () => { onClose(); navigate("/"); },
    },
    {
      kind: "action", id: "a-board", label: "Go to Board", icon: <Columns3 size={14} />, shortcut: "GB",
      action: () => { onClose(); navigate("/board"); },
    },
    {
      kind: "action", id: "a-analytics", label: "Go to Analytics", icon: <BarChart3 size={14} />, shortcut: "GA",
      action: () => { onClose(); navigate("/analytics"); },
    },
    {
      kind: "action", id: "a-settings", label: "Go to Settings", icon: <Settings size={14} />,
      action: () => { onClose(); navigate("/settings"); },
    },
  ], [onClose, onCreateTask, onCreateProject, navigate]);

  const results = useMemo<{ heading: string; items: ResultItem[] }[]>(() => {
    const q = query.toLowerCase().trim();

    const taskResults: ResultItem[] = allTasks
      .filter((t) => !q || t.title.toLowerCase().includes(q))
      .slice(0, 5)
      .map((t) => ({
        kind: "task",
        id: t.id,
        title: t.title,
        status: t.status,
        projectName: projects.find((p) => p.id === t.project_id)?.name || "",
        projectId: t.project_id,
      }));

    const projectResults: ResultItem[] = projects
      .filter((p) => !q || p.name.toLowerCase().includes(q))
      .slice(0, 4)
      .map((p) => ({ kind: "project", id: p.id, name: p.name }));

    const actionResults: ResultItem[] = actions.filter(
      (a) => !q || (a as { label: string }).label.toLowerCase().includes(q)
    );

    const memberResults: ResultItem[] = members
      .filter((m) => m.profile && (!q || m.profile.name.toLowerCase().includes(q)))
      .slice(0, 4)
      .map((m) => ({
        kind: "member",
        id: m.user_id,
        name: m.profile!.name,
        projectName: projects.find((p) => p.id === currentProjectId)?.name || "",
      }));

    const sections: { heading: string; items: ResultItem[] }[] = [];
    if (taskResults.length) sections.push({ heading: "Tasks", items: taskResults });
    if (projectResults.length) sections.push({ heading: "Projects", items: projectResults });
    if (actionResults.length) sections.push({ heading: "Actions", items: actionResults });
    if (memberResults.length) sections.push({ heading: "Members", items: memberResults });
    return sections;
  }, [query, allTasks, projects, actions, members, currentProjectId]);

  const flatItems = useMemo(() => results.flatMap((s) => s.items), [results]);

  useEffect(() => { setSelectedIdx(0); }, [query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const executeItem = useCallback((item: ResultItem) => {
    if (item.kind === "task") {
      onClose();
      navigate(`/board/${item.projectId}`);
    } else if (item.kind === "project") {
      onClose();
      navigate(`/board/${item.id}`);
    } else if (item.kind === "action") {
      item.action();
    }
  }, [onClose, navigate]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(i + 1, flatItems.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = flatItems[selectedIdx];
      if (item) executeItem(item);
    } else if (e.key === "Escape") {
      onClose();
    }
  }, [flatItems, selectedIdx, executeItem, onClose]);

  // Scroll selected item into view
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${selectedIdx}"]`) as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedIdx]);

  if (!open) return null;

  let globalIdx = 0;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-start justify-center pt-[15vh]"
      style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)" }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="w-[560px] max-h-[420px] flex flex-col rounded-xl shadow-2xl overflow-hidden"
        style={{
          background: "hsl(240 10% 6%)",
          border: "1px solid hsl(0 0% 100% / 0.1)",
        }}
        onKeyDown={handleKeyDown}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/5">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted-foreground shrink-0">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search..."
            className="flex-1 bg-transparent text-base text-foreground placeholder:text-muted-foreground outline-none"
          />
          <kbd className="hidden sm:flex h-5 items-center rounded border border-white/10 bg-white/5 px-1.5 text-[10px] text-muted-foreground font-mono">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="flex-1 overflow-y-auto scrollbar-hide py-2">
          {results.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">No results found.</p>
          )}
          {results.map((section) => (
            <div key={section.heading}>
              <p className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                {section.heading}
              </p>
              {section.items.map((item) => {
                const idx = globalIdx++;
                const isSelected = idx === selectedIdx;
                return (
                  <button
                    key={item.id}
                    data-idx={idx}
                    onMouseEnter={() => setSelectedIdx(idx)}
                    onClick={() => executeItem(item)}
                    className={cn(
                      "relative flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors",
                      isSelected ? "bg-white/10 border-l-2 border-primary" : "border-l-2 border-transparent hover:bg-white/5"
                    )}
                  >
                    {/* Icon */}
                    <span className="shrink-0 text-muted-foreground">
                      {item.kind === "task" && <SquareCheckBig size={14} />}
                      {item.kind === "project" && <FolderKanban size={14} />}
                      {item.kind === "action" && <span className="text-primary">{(item as { icon: React.ReactNode }).icon}</span>}
                      {item.kind === "member" && <Users size={14} />}
                    </span>

                    {/* Label */}
                    <span className="flex-1 truncate text-foreground">
                      {item.kind === "task" && highlight(item.title, query)}
                      {item.kind === "project" && highlight(item.name, query)}
                      {item.kind === "action" && highlight((item as { label: string }).label, query)}
                      {item.kind === "member" && highlight(item.name, query)}
                    </span>

                    {/* Right meta */}
                    <span className="shrink-0 flex items-center gap-2 text-xs text-muted-foreground">
                      {item.kind === "task" && (
                        <>
                          <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-medium", STATUS_COLORS[item.status])}>
                            {STATUS_LABELS[item.status]}
                          </span>
                          {item.projectName && <span className="opacity-60">{item.projectName}</span>}
                        </>
                      )}
                      {item.kind === "project" && <ArrowRight size={12} className="opacity-40" />}
                      {item.kind === "action" && (item as { shortcut?: string }).shortcut && (
                        <kbd className="flex items-center rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-mono">
                          {(item as { shortcut: string }).shortcut}
                        </kbd>
                      )}
                      {item.kind === "member" && item.projectName && (
                        <span className="opacity-60">{item.projectName}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Footer hint */}
        <div className="flex items-center gap-4 border-t border-white/5 px-4 py-2">
          {[["↑↓", "navigate"], ["↵", "select"], ["esc", "close"]].map(([key, label]) => (
            <span key={key} className="flex items-center gap-1 text-[10px] text-muted-foreground">
              <kbd className="rounded border border-white/10 bg-white/5 px-1 py-0.5 font-mono">{key}</kbd>
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
