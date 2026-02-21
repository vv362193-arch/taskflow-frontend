import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { labelsApi, Label } from "@/lib/labels";

export type { Label };

export function useLabels() {
  return useQuery({
    queryKey: ["labels"],
    queryFn: async () => {
      const { data } = await labelsApi.list();
      return data;
    },
  });
}

export function useCreateLabel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string; color: string }) => {
      const { data: label } = await labelsApi.create(data);
      return label;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["labels"] }),
  });
}

export function useDeleteLabel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await labelsApi.delete(id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["labels"] }),
  });
}
