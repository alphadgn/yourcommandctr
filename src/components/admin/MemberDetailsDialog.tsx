import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RoleBadge } from "@/components/shared/RoleBadge";
import type { Enums } from "@/integrations/supabase/types";
import { formatPhoneHref, handleExternalProtocolClick } from "@/lib/contactLinks";

interface Member {
  user_id: string;
  name: string | null;
  role: Enums<"app_role">;
}

export function MemberDetailsDialog({ member, businesses, onClose }: {
  member: Member;
  /** The member's own listings with a public number. */
  businesses: { id: string; name: string; phone: string }[];
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl bg-card">
        <DialogHeader>
          <DialogTitle>{member.name || "Unnamed"}</DialogTitle>
          <DialogDescription>Business contact numbers</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-center gap-2">
          <RoleBadge role={member.role} />
          <span className="text-xs text-muted-foreground">{member.user_id.slice(0, 8)}…</span>
        </div>

        {businesses.length > 0 ? (
          <ul className="divide-y divide-border rounded-lg border border-border text-center">
            {businesses.map((business) => (
              <li key={business.id} className="p-3">
                <p className="text-xs text-muted-foreground">Business phone · {business.name}</p>
                <a
                  href={formatPhoneHref(business.phone)}
                  onClick={(event) => handleExternalProtocolClick(event, formatPhoneHref(business.phone))}
                  className="text-lg font-semibold text-primary hover:underline"
                >
                  {business.phone}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-center text-sm text-muted-foreground">No business phone number on file.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
