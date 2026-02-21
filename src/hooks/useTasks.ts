import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { tasksApi, Task, TaskStatus, TaskPriority, Subtask, TaskAttachment } from "@/lib/api";

export type { Task, TaskStatus, TaskPriority, Subtask, TaskAttachment };

export function useTasks(projectId: string | undefined) {
  return useQuery({
    queryKey: ["tasks", projectId],
    queryFn: async () => {
      const { data } = await tasksApi.list(projectId!);
      return data;
    },
    enabled: !!projectId,
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (task: Omit<Task, "id" | "created_at">) => {
      const { data } = await tasksApi.create(task.project_id, task);
      return data;
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ["tasks", v.project_id] }),
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Task> & { id: string; project_id: string }) => {
      await tasksApi.update(id, updates);
    },
    onMutate: async (variables) => {
      const { id, project_id, ...updates } = variables;
      await qc.cancelQueries({ queryKey: ["tasks", project_id] });
      const previous = qc.getQueryData<Task[]>(["tasks", project_id]);
      qc.setQueryData<Task[]>(["tasks", project_id], (old) =>
        old?.map((t) => (t.id === id ? { ...t, ...updates } : t)) ?? []
      );
      return { previous, project_id };
    },
    onError: (_err, _v, context) => {
      if (context?.previous) {
        qc.setQueryData(["tasks", context.project_id], context.previous);
      }
    },
    onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: ["tasks", v.project_id] }),
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, project_id }: { id: string; project_id: string }) => {
      await tasksApi.delete(id);
      return project_id;
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ["tasks", v] }),
  });
}
