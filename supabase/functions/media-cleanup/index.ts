import { authenticateCronRequest } from '../_shared/cron-auth.ts';
import { backend, livekit, json, reconcile, endRoom } from '../_shared/media.ts';
Deno.serve(async req=>{
 const denied=authenticateCronRequest(req); if(denied) return denied;
 if(req.method!=='POST') return json({error:'Method not allowed'},405);
 try {
  const db=backend(); const lk=livekit(); const rooms=await lk.rooms.listRooms(); let ended=0;
  for(const room of rooms) {
   const match=/^auction-([0-9a-f-]{36})$/i.exec(room.name); if(!match) continue;
   const state=await reconcile(match[1],db,lk.rooms);
   if(!state) {await lk.rooms.deleteRoom(room.name); continue;}
   const hostMissing=state.lease?.missing_since && Date.now()-Date.parse(state.lease.missing_since)>120000;
   const unhosted=!state.lease && Date.now()-Number(room.creationTime)*1000>120000;
   if(!state.eligible || hostMissing || unhosted) {await endRoom(match[1],db,lk.rooms); ended++;}
  }
  await db.from('media_request_limits').delete().lt('window_start',new Date(Date.now()-86400000).toISOString());
  await db.from('livekit_webhook_receipts').delete().lt('processed_at',new Date(Date.now()-7*86400000).toISOString());
  return json({checked:true,roomsTerminated:ended});
 }catch{return json({error:'Media cleanup failed'},503);}
});
