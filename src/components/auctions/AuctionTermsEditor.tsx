import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { canEditAuction, localDateTime, validateAuctionTerms, type EditableAuction } from '@/lib/auctionEditing';
import { toast } from 'sonner';

export function AuctionTermsEditor({ auction, userId, role, hostApproved = false, onSaved }: {
  auction: EditableAuction; userId: string | null; role: string | null; hostApproved?: boolean; onSaved: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ price: '', start: '', end: '' });
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const permitted = canEditAuction(auction, userId, role, now, hostApproved);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { setOpen(false); setError(null); }, [auction.id]);
  const save = useMutation({
    mutationFn: async () => {
      if (!canEditAuction(auction, userId, role, Date.now(), hostApproved)) throw new Error('This auction is no longer editable');
      const invalid = validateAuctionTerms(form.price, form.start, form.end, role === 'admin');
      if (invalid) throw new Error(invalid);
      // Keep the caller's authenticated client: ownership/role policy and atomic
      // database triggers are authoritative. Never accept ownership, status or bids.
      const { data, error } = await supabase.from('auctions').update({
        starting_price: Number(form.price), start_time: new Date(form.start).toISOString(),
        end_time: new Date(form.end).toISOString(),
      }).eq('id', auction.id).select('id').maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error('Auction was not saved. Your access may have changed.');
    },
    onSuccess: async () => { await onSaved(); setOpen(false); toast.success('Auction price and schedule saved'); },
    onError: (e: Error) => { setError(e.message); void onSaved(); },
  });
  if (!userId || (role !== 'admin' && auction.creatorId !== userId)) return null;
  return <div className="mt-4">
    <button type="button" disabled={!permitted} onClick={() => {
      setForm({ price: String(auction.startingPrice), start: localDateTime(auction.startTime), end: localDateTime(auction.endTime) });
      setError(null); setOpen(true);
    }} className="rounded-lg border border-primary/40 px-4 py-2 text-sm font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-50">
      Edit price & schedule
    </button>
    {!permitted && <p className="mt-2 text-xs text-muted-foreground">Editing is locked after the start or first bid, or if dealer access is removed.</p>}
    <Dialog open={open} onOpenChange={(value) => { if (!save.isPending) setOpen(value); }}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl bg-card">
        <DialogHeader><DialogTitle>Edit price & schedule</DialogTitle><DialogDescription>
          {role === 'admin' ? 'Administrator override: update the price and schedule.' : 'You can edit your own upcoming auction until it starts or receives its first bid.'}
        </DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setError(null); save.mutate(); }}>
          <label className="block text-sm">Starting price<input type="number" min="0" max="9999999999.99" step="0.01" required value={form.price}
            onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
            className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2" /></label>
          <label className="block text-sm">Starts<input type="datetime-local" required value={form.start}
            onChange={(e) => setForm((f) => ({ ...f, start: e.target.value }))}
            className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2" /></label>
          <label className="block text-sm">Ends<input type="datetime-local" required value={form.end}
            onChange={(e) => setForm((f) => ({ ...f, end: e.target.value }))}
            className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2" /></label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {!permitted && <p role="alert" className="text-sm text-destructive">This auction is no longer editable.</p>}
          <button type="submit" disabled={!permitted || save.isPending} className="w-full rounded-lg bg-gradient-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50">
            {save.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  </div>;
}
