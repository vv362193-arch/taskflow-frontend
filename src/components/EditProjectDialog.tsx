import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon, Trash2, X } from "lucide-react";
import { format, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import { Project, ProjectColor } from "@/lib/api";
import { projectsApi } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { useDeleteProject } from "@/hooks/useProjects";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

const COLOR_OPTIONS: { value: ProjectColor; bg: string; ring: string; label: string }[] = [
  { value: "indigo",  bg: "bg-indigo-500",  ring: "ring-indigo-400",  label: "Indigo"  },
  { value: "emerald", bg: "bg-emerald-500", ring: "ring-emerald-400", label: "Emerald" },
  { value: "amber",   bg: "bg-amber-500",   ring: "ring-amber-400",   label: "Amber"   },
  { value: "red",     bg: "bg-red-500",     ring: "ring-red-400",     label: "Red"     },
  { value: "pink",    bg: "bg-pink-500",    ring: "ring-pink-400",    label: "Pink"    },
  { value: "cyan",    bg: "bg-cyan-500",    ring: "ring-cyan-400",    label: "Cyan"    },
];

export { COLOR_OPTIONS };

export function getProjectColorClass(color?: ProjectColor | null) {
  return COLOR_OPTIONS.find((c) => c.value === color)?.bg || "bg-primary";
}

interface Props {
  project: Project;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isOwner: boolean;
}

export default function EditProjectDialog({ project, open, onOpenChange, isOwner }: Props) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState<Date | undefined>();
  const [color, setColor] = useState<ProjectColor>("indigo");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const qc = useQueryClient();
  const deleteProject = useDeleteProject();
  const { user } = useAuth();

  useEffect(() => {
    if (open) {
      setName(project.name);
      setDescription(project.description || "");
      setDeadline(project.deadline ? parseISO(project.deadline) : undefined);
      setColor(project.color || "indigo");
      setConfirmDelete(false);
    }
  }, [open, project]);

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await projectsApi.update(project.id, {
        name: name.trim(),
        description: description.trim(),
        deadline: deadline ? format(deadline, "yyyy-MM-dd") : null,
        color,
      });
      qc.invalidateQueries({ queryKey: ["projects"] });
      toast({ title: "Project updated" });
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Error", description: err?.response?.data?.message || err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    try {
      await deleteProject.mutateAsync(project.id);
      toast({ title: "Project deleted" });
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Error", description: err?.response?.data?.message || err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-zinc-900 border border-white/10">
        <DialogHeader>
          <DialogTitle className="text-foreground">Edit Project</DialogTitle>
          <DialogDescription className="text-muted-foreground">Update project details, deadline and color.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Name */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Project Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Project name"
              className="bg-zinc-800/60 border-white/10"
              autoFocus
            />
          </div>

          {/* Description */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Description</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this project about?"
              rows={3}
              className="bg-zinc-800/60 border-white/10 resize-none"
            />
          </div>

          {/* Deadline */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Deadline</label>
            <div className="flex gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className={cn(
                      "flex-1 justify-start text-left font-normal bg-zinc-800/60 border-white/10 h-9",
                      !deadline && "text-muted-foreground"
                    )}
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
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
              {deadline && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeadline(undefined)}
                  className="shrink-0 h-9 w-9 p-0 text-muted-foreground hover:text-foreground"
                >
                  <X size={14} />
                </Button>
              )}
            </div>
          </div>

          {/* Color */}
          <div>
            <label className="mb-2 block text-xs font-medium text-muted-foreground">Project Color</label>
            <div className="flex gap-2.5">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => setColor(c.value)}
                  className={cn(
                    "h-7 w-7 rounded-full transition-all",
                    c.bg,
                    color === c.value
                      ? `ring-2 ring-offset-2 ring-offset-zinc-900 ${c.ring} scale-110`
                      : "opacity-60 hover:opacity-100 hover:scale-105"
                  )}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-2 border-t border-white/5">
          {isOwner ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleDelete}
              disabled={deleteProject.isPending}
              className={cn(
                "text-sm transition-colors",
                confirmDelete
                  ? "text-red-400 bg-red-500/10 hover:bg-red-500/20"
                  : "text-muted-foreground hover:text-red-400"
              )}
            >
              <Trash2 size={14} />
              {confirmDelete ? "Confirm delete?" : "Delete project"}
            </Button>
          ) : <div />}
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSave} disabled={!name.trim() || saving}>
              {saving ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
