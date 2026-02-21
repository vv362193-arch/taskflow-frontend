import { useState, useRef, useEffect } from "react";
import { Download, ChevronDown, FileText, FileJson, Printer } from "lucide-react";
import { Task } from "@/lib/api";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface Props {
  tasks: Task[];
  projectName: string;
  memberMap: Record<string, string>;
  labelMap?: Record<string, string>;
}

function escapeCSV(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}


export default function ExportButton({ tasks, projectName, memberMap, labelMap = {} }: Props) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const dateStr = format(new Date(), "yyyy-MM-dd");
  const filename = `${projectName.replace(/\s+/g, "_")}_tasks_${dateStr}`;

  const buildRows = () =>
    tasks.map((t) => {
      const assignees = (t.assignee_ids || []).map((id) => memberMap[id] || id).join("; ");
      const labels = (t.labels || []).map((id) => labelMap[id] || id).join("; ");
      const subtasksDone = (t.subtasks || []).filter((s) => s.completed).length;
      const subtasksTotal = (t.subtasks || []).length;
      const subtaskProgress = subtasksTotal > 0 ? `${subtasksDone}/${subtasksTotal}` : "";
      return {
        title: t.title,
        description: t.description || "",
        status: t.status,
        priority: t.priority,
        assignees,
        labels,
        deadline: t.deadline || "",
        subtasks: subtaskProgress,
        created: t.created_at ? format(new Date(t.created_at), "yyyy-MM-dd") : "",
      };
    });

  const exportCSV = () => {
    const headers = ["Title", "Description", "Status", "Priority", "Assignees", "Labels", "Deadline", "Subtasks Progress", "Created"];
    const rows = buildRows();
    const lines = [
      headers.join(","),
      ...rows.map((r) =>
        [r.title, r.description, r.status, r.priority, r.assignees, r.labels, r.deadline, r.subtasks, r.created]
          .map(escapeCSV)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setOpen(false);
  };

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setOpen(false);
  };

  const printReport = () => {
    const rows = buildRows();
    const statusOrder = ["todo", "in_progress", "review", "done"];
    const statusLabels: Record<string, string> = { todo: "To Do", in_progress: "In Progress", review: "Review", done: "Done" };
    const grouped: Record<string, typeof rows> = {};
    statusOrder.forEach((s) => { grouped[s] = []; });
    rows.forEach((r, i) => { if (grouped[tasks[i].status]) grouped[tasks[i].status].push(r); });

    const totalDone = rows.filter((_, i) => tasks[i].status === "done").length;
    const overdue = tasks.filter((t) => t.deadline && new Date(t.deadline) < new Date() && t.status !== "done").length;

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>${projectName} — Task Report</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #111; background: #fff; padding: 40px; max-width: 900px; margin: 0 auto; }
    h1 { font-size: 24px; font-weight: 700; margin-bottom: 4px; }
    .meta { font-size: 13px; color: #666; margin-bottom: 32px; }
    .stats { display: flex; gap: 24px; margin-bottom: 36px; }
    .stat { background: #f5f5f5; border-radius: 8px; padding: 16px 24px; }
    .stat-value { font-size: 28px; font-weight: 700; }
    .stat-label { font-size: 12px; color: #666; margin-top: 2px; }
    h2 { font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: #666; border-bottom: 1px solid #e5e5e5; padding-bottom: 8px; margin-bottom: 12px; margin-top: 28px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { text-align: left; padding: 8px 12px; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: #888; border-bottom: 1px solid #e5e5e5; }
    td { padding: 8px 12px; border-bottom: 1px solid #f0f0f0; vertical-align: top; }
    tr:last-child td { border-bottom: none; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 500; }
    .priority-low { background: #f0f0f0; } .priority-medium { background: #dbeafe; color: #1d4ed8; }
    .priority-high { background: #fef3c7; color: #b45309; } .priority-urgent { background: #fee2e2; color: #b91c1c; }
    @media print { body { padding: 20px; } }
  </style>
</head>
<body>
  <h1>${projectName}</h1>
  <p class="meta">Task Report · Generated ${format(new Date(), "MMMM d, yyyy")}</p>
  <div class="stats">
    <div class="stat"><div class="stat-value">${tasks.length}</div><div class="stat-label">Total Tasks</div></div>
    <div class="stat"><div class="stat-value">${totalDone}</div><div class="stat-label">Completed</div></div>
    <div class="stat"><div class="stat-value">${tasks.length > 0 ? Math.round((totalDone / tasks.length) * 100) : 0}%</div><div class="stat-label">Completion Rate</div></div>
    <div class="stat"><div class="stat-value">${overdue}</div><div class="stat-label">Overdue</div></div>
  </div>
  ${statusOrder.map((s) => grouped[s].length === 0 ? "" : `
  <h2>${statusLabels[s]} (${grouped[s].length})</h2>
  <table>
    <thead><tr><th>Title</th><th>Priority</th><th>Assignees</th><th>Deadline</th><th>Subtasks</th></tr></thead>
    <tbody>
      ${grouped[s].map((r) => `
      <tr>
        <td>${r.title}${r.description ? `<br/><span style="color:#888;font-size:11px">${r.description.slice(0, 80)}${r.description.length > 80 ? "…" : ""}</span>` : ""}</td>
        <td><span class="badge priority-${r.priority}">${r.priority}</span></td>
        <td>${r.assignees || "—"}</td>
        <td>${r.deadline ? new Date(r.deadline + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"}</td>
        <td>${r.subtasks || "—"}</td>
      </tr>`).join("")}
    </tbody>
  </table>`).join("")}
</body>
</html>`;

    const win = window.open("", "_blank");
    if (win) {
      win.document.write(html);
      win.document.close();
      win.print();
    }
    setOpen(false);
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        title="Export"
        className="flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium border border-border bg-secondary text-muted-foreground hover:text-foreground transition-colors"
      >
        <Download size={13} />
        <span className="hidden sm:inline">Export</span>
        <ChevronDown size={11} className={cn("transition-transform duration-150", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-48 rounded-lg border border-border bg-popover shadow-xl overflow-hidden">
          <button
            onClick={exportCSV}
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-foreground hover:bg-accent/50 transition-colors"
          >
            <FileText size={14} className="text-muted-foreground" />
            Export as CSV
          </button>
          <button
            onClick={exportJSON}
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-foreground hover:bg-accent/50 transition-colors"
          >
            <FileJson size={14} className="text-muted-foreground" />
            Export as JSON
          </button>
          <div className="border-t border-border" />
          <button
            onClick={printReport}
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-foreground hover:bg-accent/50 transition-colors"
          >
            <Printer size={14} className="text-muted-foreground" />
            Print report
          </button>
        </div>
      )}
    </div>
  );
}
