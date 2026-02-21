import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProjectMembers, useInviteMember, useUpdateMemberRole, useTransferOwnership, MemberRole } from "@/hooks/useProjects";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { UserPlus, ShieldAlert } from "lucide-react";
import { ROLE_LABELS } from "@/lib/workflow";
import { addActivity } from "@/lib/activity";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
}

export default function InviteMemberDialog({ open, onOpenChange, projectId }: Props) {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("worker");
  const { data: members = [] } = useProjectMembers(projectId);
  const inviteMember = useInviteMember();
  const updateMemberRole = useUpdateMemberRole();
  const transferOwnership = useTransferOwnership();

  // Transfer ownership state
  const [transferTarget, setTransferTarget] = useState<{ userId: string; name: string } | null>(null);
  const [newRoleAfterTransfer, setNewRoleAfterTransfer] = useState<MemberRole>("worker");

  const currentUserMember = members.find((m) => m.user_id === user?.id);
  const isOwner = currentUserMember?.role === "owner";

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !user) return;

    try {
      await inviteMember.mutateAsync({ projectId, email: email.trim(), role });
      toast({ title: "Member invited" });
      addActivity({
        projectId,
        userId: user.id,
        userName: user.name,
        userInitial: user.name.charAt(0).toUpperCase(),
        action: "member_invited",
        details: `${user.name} invited ${email.trim()} to the project`,
      });
      setEmail("");
      setRole("worker");
    } catch (err: any) {
      toast({ title: "Error", description: err.response?.data?.message || err.message, variant: "destructive" });
    }
  };

  const handleRoleChange = async (memberId: string, userId: string, newRole: MemberRole, currentRole: string) => {
    if (newRole === "owner") {
      const member = members.find((m) => m.user_id === userId);
      setTransferTarget({ userId, name: member?.profile?.name || "Unknown" });
      setNewRoleAfterTransfer("worker");
      return;
    }

    try {
      await updateMemberRole.mutateAsync({ projectId, userId, role: newRole });
      toast({ title: "Role updated" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleTransferConfirm = async () => {
    if (!transferTarget || !user) return;
    try {
      await transferOwnership.mutateAsync({
        projectId,
        currentOwnerId: user.id,
        newOwnerId: transferTarget.userId,
        currentOwnerNewRole: newRoleAfterTransfer,
      });
      toast({ title: "Ownership transferred" });
      setTransferTarget(null);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Team</DialogTitle>
            <DialogDescription>Invite members to collaborate on this project.</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleInvite} className="flex gap-2">
            <Input placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="flex-1" />
            <Select value={role} onValueChange={(v) => setRole(v as MemberRole)}>
              <SelectTrigger className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="responsible">Responsible</SelectItem>
                <SelectItem value="worker">Worker</SelectItem>
              </SelectContent>
            </Select>
            <Button type="submit" size="sm" disabled={!email.trim() || inviteMember.isPending}>
              <UserPlus size={14} />
            </Button>
          </form>

          <div className="mt-2 space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-2">Members</p>
            {members.map((m) => {
              const isSelf = m.user_id === user?.id;
              const isMemberOwner = m.role === "owner";

              return (
                <div key={m.id} className="flex items-center gap-3 rounded-md px-2 py-1.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium text-foreground">
                    {m.profile?.name?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <p className="truncate text-sm text-foreground">{m.profile?.name || "Unknown"}</p>
                    <p className="truncate text-xs text-muted-foreground">{m.profile?.email}</p>
                  </div>
                  {isOwner && !isSelf ? (
                    <Select
                      value={m.role}
                      onValueChange={(v) => handleRoleChange(m.id, m.user_id, v as MemberRole, m.role)}
                    >
                      <SelectTrigger className="w-[130px] h-7 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                        <SelectContent>
                        <SelectItem value="owner">Owner</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="responsible">Responsible</SelectItem>
                        <SelectItem value="worker">Worker</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="text-xs text-muted-foreground">{ROLE_LABELS[m.role] || m.role}</span>
                  )}
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Transfer ownership confirmation */}
      <AlertDialog open={!!transferTarget} onOpenChange={(o) => !o && setTransferTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert size={18} className="text-destructive" />
              Transfer Ownership
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <p>
                You are about to transfer ownership to <span className="font-semibold text-foreground">{transferTarget?.name}</span>.
              </p>
              <p className="text-destructive font-medium">
                ⚠️ Warning: You will lose all Owner privileges and will not be able to reclaim the Owner role. This action cannot be undone.
              </p>
              <div className="pt-2">
                <label className="block text-xs font-medium text-muted-foreground mb-1">Your new role after transfer:</label>
                <Select value={newRoleAfterTransfer} onValueChange={(v) => setNewRoleAfterTransfer(v as MemberRole)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="responsible">Responsible</SelectItem>
                    <SelectItem value="worker">Worker</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleTransferConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Transfer Ownership
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
