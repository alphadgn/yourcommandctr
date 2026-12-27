import { AccessToken, TrackSource, type ParticipantInfo } from 'npm:livekit-server-sdk@2.21.0';
import { z } from 'npm:zod@3';
import { backend, livekit, json, corsHeaders, endRoom, reconcile, rolesOf } from '../_shared/media.ts';
import { auctionMediaAccess, isApprovedHost, mediaGrant, VOICE_CHANNELS } from '../_shared/media-policy.ts';
const bodySchema = z.discriminatedUnion('kind', [z.object({kind:z.literal('auction'),auctionId:z.string().uuid(),sessionId:z.string().uuid(),action:z.enum(['join','stop','status']).default('join'),mode:z.enum(['viewer','host']).optional()}).strict(),z.object({kind:z.literal('voice'),channel:z.enum(VOICE_CHANNELS),sessionId:z.string().uuid()}).strict()]);
Deno.serve(async req=>{
 if(req.method==='OPTIONS') return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST') return json({error:'Method not allowed'},405);
 const authorization = req.headers.get('Authorization');
 if(!authorization?.startsWith('Bearer ')) return json({error:'Authentication required'},401);
 const db=backend(); const {data:auth,error:authError}=await db.auth.getUser(authorization.slice(7));
 if(authError || !auth.user) return json({error:'Invalid or expired session'},401);
 let body; try { body=bodySchema.parse(await req.json()); } catch { return json({error:'Invalid media request'},400); }
 try {
  const {data:allowed,error:limitError}=await db.rpc('take_media_request',{p_user_id:auth.user.id});
  if(limitError) return json({error:'Media authorization unavailable'},503);
  if(!allowed) return json({error:'Too many media requests. Try again shortly.'},429);
  const lk=livekit(); let room:string; let identity:string; let kind:'host'|'viewer'|'voice'; let ttl=120;
  // Removed accounts (no role left) get no media access. Stopping a broadcast stays allowed.
  if((body.kind==='voice' || body.action==='join') && !(await rolesOf(db,auth.user.id)).length) return json({error:'Your account access has been removed.'},403);
  if(body.kind==='auction') {
   const {data:auction,error}=await db.from('auctions').select('id,creator_id,status,start_time,end_time,stream_mode,stream_url,host_suspended').eq('id',body.auctionId).maybeSingle();
   if(error) return json({error:'Auction lookup failed'},503); if(!auction) return json({error:'Auction not found'},404);
   const host=auction.creator_id===auth.user.id;
   if(body.action==='stop') {
    const {data:lease,error:leaseError}=await db.from('media_host_leases').select('session_id,user_id').eq('auction_id',auction.id).maybeSingle();
    if(leaseError) return json({error:'Host lookup failed'},503);
    if(!host || (lease && (lease.session_id!==body.sessionId || lease.user_id!==auth.user.id))) return json({error:'Only the active auction host can stop this broadcast'},403);
    await endRoom(auction.id,db,lk.rooms); return json({stopped:true});
   }
   if(body.mode==='host' && !host) return json({error:'Only the auction owner can host this broadcast'},403);
   let access; try { access=auctionMediaAccess(auction,auth.user.id,Date.now(),body.mode); } catch(e) {return json({error:(e as Error).message},409);}
   if(body.action==='status') {await reconcile(auction.id,db,lk.rooms); return json({checked:true});}
   if(!isApprovedHost(await rolesOf(db,auction.creator_id))) return json({error:'This auction owner is not an approved dealer or broker host.'},403);
   room=access.room; ttl=access.ttl; kind=access.host?'host':'viewer';
   identity=`${kind}-${auth.user.id}-${body.sessionId}`;
   if(access.host) {
    let participants: ParticipantInfo[]; try {participants=await lk.rooms.listParticipants(room);} catch(e) {if((e as {code?:string}).code==='not_found')participants=[];else throw e;}
    if(participants.some(p=>p.identity.startsWith('host-')&&p.identity!==identity)) return json({error:'Another host session is broadcasting. Stop it before opening another host tab.'},409);
    const {data:claim,error:claimError}=await db.rpc('claim_media_host',{p_auction_id:auction.id,p_user_id:auth.user.id,p_session_id:body.sessionId,p_identity:identity});
    if(claimError) return json({error:'Host authorization unavailable'},503);
    if(!claim) return json({error:'Another host session is active. Stop that session or wait for its reconnection grace period.'},409);
   }
  } else { room=`voice-${body.channel}`; kind='voice'; identity=`voice-${auth.user.id}-${body.sessionId}`; }
  await lk.rooms.createRoom({name:room,emptyTimeout:120,departureTimeout:120});
  const token=new AccessToken(lk.key,lk.secret,{identity,ttl});
  const {canPublishSources,...grant}=mediaGrant(room,kind);
  token.addGrant({...grant,...(canPublishSources ? {canPublishSources:canPublishSources.map(s=>s==='camera'?TrackSource.CAMERA:TrackSource.MICROPHONE)} : {})});
  return json({url:lk.url,token:await token.toJwt(),identity,role:kind,room});
 } catch {return json({error:'Media service unavailable. Check LiveKit configuration or try again.'},503);}
});
