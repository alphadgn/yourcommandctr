import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
export function useBroadcasts() {
 const client=useQueryClient();
 const query=useQuery({queryKey:['broadcasts'],refetchInterval:60000,queryFn:async()=>{const {data,error}=await supabase.from('auction_broadcasts').select('auction_id,active,viewer_count,updated_at');if(error)throw error;return data;}});
 useEffect(()=>{const sub=supabase.channel(`broadcasts:${crypto.randomUUID()}`).on('postgres_changes',{event:'*',schema:'public',table:'auction_broadcasts'},()=>void client.invalidateQueries({queryKey:['broadcasts']})).subscribe(status=>{if(status==='SUBSCRIBED')void client.invalidateQueries({queryKey:['broadcasts']});});return()=>{void supabase.removeChannel(sub);};},[client]);
 return query;
}
