import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { commentsApi, Comment } from "@/lib/api";

export type { Comment };

export function useComments(taskId: string | undefined) {
  return useQuery({
    queryKey: ["comments", taskId],
    queryFn: async () => {
      const { data } = await commentsApi.list(taskId!);
      return data;
    },
    enabled: !!taskId,
  });
}

export function useCreateComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ taskId, user_id, user_name, text, mentions }: { taskId: string; user_id: string; user_name: string; text: string; mentions?: Array<{ userId: string; name: string }> }) => {
      const { data } = await commentsApi.create(taskId, { user_id, user_name, text, mentions });
      return data;
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ["comments", v.taskId] }),
  });
}
