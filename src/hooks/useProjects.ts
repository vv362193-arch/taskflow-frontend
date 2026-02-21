import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { projectsApi, Project, ProjectMember, MemberRole } from "@/lib/api";

export type { Project, ProjectMember, MemberRole };

export function useProjects() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["projects"],
    queryFn: async () => {
      const { data } = await projectsApi.list();
      return data;
    },
    enabled: !!user,
  });
}

export function useProjectMembers(projectId: string | undefined) {
  return useQuery({
    queryKey: ["project-members", projectId],
    queryFn: async () => {
      const { data } = await projectsApi.members(projectId!);
      return data;
    },
    enabled: !!projectId,
  });
}

export function useCurrentUserRole(projectId: string | undefined) {
  const { user } = useAuth();
  const { data: members = [] } = useProjectMembers(projectId);

  if (!user || !projectId) return "worker" as MemberRole;
  const member = Array.isArray(members) ? members.find((m) => m.user_id === user.id) : undefined;
  return (member?.role || "worker") as MemberRole;
}

export function useCreateProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ name, description, owner_id }: { name: string; description: string; owner_id: string }) => {
      const { data } = await projectsApi.create({ name, description, owner_id });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (projectId: string) => {
      await projectsApi.delete(projectId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}

export function useInviteMember() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ projectId, email, role }: { projectId: string; email: string; role?: MemberRole }) => {
      await projectsApi.invite(projectId, email, role);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["project-members", variables.projectId] });
    },
  });
}

export function useUpdateMemberRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ projectId, userId, role }: { projectId: string; userId: string; role: MemberRole }) => {
      await projectsApi.updateMemberRole(projectId, userId, role);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["project-members", variables.projectId] });
    },
  });
}

export function useTransferOwnership() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ projectId, currentOwnerId, newOwnerId, currentOwnerNewRole }: { projectId: string; currentOwnerId: string; newOwnerId: string; currentOwnerNewRole: MemberRole }) => {
      await projectsApi.transferOwnership(projectId, currentOwnerId, newOwnerId, currentOwnerNewRole);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["project-members", variables.projectId] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}
