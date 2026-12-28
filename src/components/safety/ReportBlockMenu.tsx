import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/useAuth";
import { useBlockedUsers } from "@/hooks/useBlockedUsers";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { REPORT_REASONS } from "@/lib/reportReasons";

interface Props {
  targetType: "message" | "review" | "review_response";
  targetId: string;
  authorId: string;
  authorName: string;
}

export const ReportBlockMenu = ({ targetType, targetId, authorId, authorName }: Props) => {
  const { user } = useAuth();
  const { block } = useBlockedUsers();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>(REPORT_REASONS[0].value);
  const [sending, setSending] = useState(false);

  if (!user || user.id === authorId) return null;

  const report = async (event: React.FormEvent) => {
    event.preventDefault();
    setSending(true);
    // The database fills in the reported member and the post text.
    const { error } = await supabase
      .from("content_reports")
      .insert({ target_type: targetType, target_id: targetId, reason } as TablesInsert<"content_reports">);
    setSending(false);
    if (error && error.code !== "23505") {
      toast.error("Could not send the report. Try again.");
      return;
    }
    setOpen(false);
    toast.success(error ? "You already reported this post." : "Report sent. We aim to review reports within 24 hours.");
  };

  const blockAuthor = async () => {
    if (!window.confirm(`Block ${authorName}? Their messages and reviews will be hidden from you.`)) return;
    try {
      await block(authorId);
      toast.success("Member blocked. You can unblock them in your Profile.");
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label={`Report or block ${authorName}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setOpen(true)}>Report post</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void blockAuthor()} className="text-destructive focus:text-destructive">
            Block member
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Report this post</DialogTitle>
            <DialogDescription>Tell us what is wrong. {authorName} won't see who reported it.</DialogDescription>
          </DialogHeader>
          <form onSubmit={report} className="space-y-4">
            <label className="block text-sm text-foreground">
              Reason
              <select value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-hidden">
                {REPORT_REASONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <Button type="submit" disabled={sending} className="w-full">{sending ? "Sending..." : "Send report"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
};
