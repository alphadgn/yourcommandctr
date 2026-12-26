import { Bell, CheckCheck } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { BackButton } from '@/components/layout/BackButton';
import Footer from '@/components/layout/Footer';
const NotificationsPage=()=>{
 const {user}=useAuth(); const client=useQueryClient(); const key=['notifications',user?.id];
 const query=useQuery({queryKey:key,enabled:!!user,queryFn:async()=>{const {data,error}=await supabase.from('notifications').select('*').eq('user_id',user!.id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100);if(error)throw error;return data;}});
 useEffect(()=>{if(!user)return;const sub=supabase.channel(`notifications:${crypto.randomUUID()}`).on('postgres_changes',{event:'*',schema:'public',table:'notifications',filter:`user_id=eq.${user.id}`},()=>void client.invalidateQueries({queryKey:key})).subscribe(status=>{if(status==='SUBSCRIBED')void client.invalidateQueries({queryKey:key});});return()=>{void supabase.removeChannel(sub);};},[user?.id,client]);
 const mark=useMutation({mutationFn:async()=>{const {error}=await supabase.from('notifications').update({read_status:true}).eq('user_id',user!.id).eq('read_status',false);if(error)throw error;},onSuccess:()=>void client.invalidateQueries({queryKey:key}),onError:()=>toast.error('Could not mark notifications read.')});
 const notifications=query.data??[];
 return <div className="min-h-full flex flex-col"><div className="flex-1 p-4 md:p-6"><BackButton /><div className="flex items-center justify-between mb-6"><div><h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">Notifications</h1><p className="text-sm text-muted-foreground">{notifications.filter(n=>!n.read_status).length} unread</p></div><button onClick={()=>mark.mutate()} disabled={mark.isPending||!notifications.some(n=>!n.read_status)} className="flex items-center gap-2 rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-muted-foreground hover:text-foreground"><CheckCheck className="h-4 w-4" />Mark all read</button></div><div className="space-y-2">{query.isLoading?<p className="text-sm text-muted-foreground">Loading notifications…</p>:query.isError?<p role="alert" className="text-sm text-destructive">Could not load notifications.</p>:!notifications.length?<p className="text-sm text-muted-foreground">No notifications yet.</p>:notifications.map(n=><div key={n.id} className={`flex items-start gap-4 rounded-xl border p-4 ${n.read_status?'border-border bg-card':'border-primary/20 bg-primary/5'}`}><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary"><Bell className="h-5 w-5 text-primary" /></div><div className="flex-1 min-w-0"><p className="text-sm font-semibold text-foreground">{n.content}</p><p className="mt-1 text-[10px] text-muted-foreground">{formatDistanceToNow(new Date(n.created_at),{addSuffix:true})}</p></div></div>)}</div></div><Footer /></div>;
};
export default NotificationsPage;
