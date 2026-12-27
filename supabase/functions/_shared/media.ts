import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { RoomServiceClient, TrackSource, type ParticipantInfo, type TrackInfo } from 'npm:livekit-server-sdk@2.21.0';
import { isApprovedHost } from './media-policy.ts';
export { corsHeaders };
export const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export function backend() { return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } }); }
export function livekit() {
 const url = Deno.env.get('LIVEKIT_URL'); const key = Deno.env.get('LIVEKIT_API_KEY'); const secret = Deno.env.get('LIVEKIT_API_SECRET');
 if (!url || !key || !secret || new URL(url).protocol !== 'wss:') throw new Error('LiveKit configuration unavailable');
 return { url, key, secret, rooms: new RoomServiceClient(url.replace(/^wss:/, 'https:'), key, secret) };
}
export async function rolesOf(db: ReturnType<typeof backend>, userId: string) {
 const { data, error } = await db.from('user_roles').select('role,auction_host_approved').eq('user_id', userId);
 if (error) throw new Error('Role lookup failed');
 return (data ?? []) as { role: string; auction_host_approved: boolean }[];
}
export async function reconcile(auctionId: string, db = backend(), rooms = livekit().rooms) {
 const started = new Date().toISOString();
 const { data: auction, error } = await db.from('auctions').select('id,creator_id,status,start_time,end_time,stream_mode,host_suspended').eq('id',auctionId).maybeSingle();
 if (error) throw new Error('Auction lookup failed'); if (!auction) return;
 const { data: lease, error: leaseError } = await db.from('media_host_leases').select('*').eq('auction_id',auctionId).maybeSingle();
 if (leaseError) throw new Error('Host lookup failed');
 let participants: ParticipantInfo[];
 try { participants = await rooms.listParticipants(`auction-${auctionId}`); }
 catch (e) { if ((e as {code?:string}).code === 'not_found') participants = []; else throw new Error('LiveKit room lookup failed'); }
 const eligible = !auction.host_suspended && !['ended','cancelled','canceled'].includes(auction.status) && Date.parse(auction.start_time)<=Date.now() && Date.parse(auction.end_time)>Date.now() && auction.stream_mode==='webrtc' && isApprovedHost(await rolesOf(db,auction.creator_id));
 const host = lease && participants.find(p=>p.identity===lease.identity && lease.user_id===auction.creator_id);
 const active = Boolean(eligible && host?.tracks.some((t: TrackInfo)=>t.source===TrackSource.CAMERA && !t.muted));
 const { error: writeError } = await db.from('auction_broadcasts').upsert({ auction_id:auctionId,active,viewer_count:eligible ? participants.filter(p=>p.identity!==lease?.identity).length : 0,updated_at:started });
 if (writeError) throw new Error('Broadcast status update failed');
 if (lease && host && eligible) await db.from('media_host_leases').update({missing_since:null,expires_at:new Date(Date.now()+120000).toISOString()}).eq('auction_id',auctionId).eq('session_id',lease.session_id);
 if (lease && !host && !lease.missing_since) await db.from('media_host_leases').update({missing_since:started}).eq('auction_id',auctionId).eq('session_id',lease.session_id);
 return { auction, lease, host, participants, eligible };
}
export async function endRoom(auctionId: string, db = backend(), rooms = livekit().rooms) {
 try { await rooms.deleteRoom(`auction-${auctionId}`); } catch(e) { if ((e as {code?:string}).code !== 'not_found') throw new Error('LiveKit room termination failed'); }
 const {error} = await db.from('auction_broadcasts').upsert({auction_id:auctionId,active:false,viewer_count:0,updated_at:new Date().toISOString()});
 if (error) throw new Error('Broadcast status update failed');
 await db.from('media_host_leases').delete().eq('auction_id',auctionId);
}
