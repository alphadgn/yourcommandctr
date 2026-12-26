import { WebhookReceiver } from 'npm:livekit-server-sdk@2.21.0';
import { backend, livekit, json, reconcile } from '../_shared/media.ts';
Deno.serve(async req=>{
 if(req.method!=='POST') return json({error:'Method not allowed'},405);
 let event; try {const lk=livekit(); event=await new WebhookReceiver(lk.key,lk.secret).receive(await req.text(),req.headers.get('Authorization')??undefined);} catch {return json({error:'Invalid webhook signature'},401);}
 if(!event.id) return json({error:'Missing event identifier'},400);
 const db=backend(); const {data:receipt,error:readError}=await db.from('livekit_webhook_receipts').select('event_id').eq('event_id',event.id).maybeSingle();
 if(readError) return json({error:'Event storage unavailable'},503); if(receipt) return json({received:true,duplicate:true});
 try {
  const match=/^auction-([0-9a-f-]{36})$/i.exec(event.room?.name??'');
  if(match && ['room_started','room_finished','participant_joined','participant_left','track_published','track_unpublished'].includes(event.event)) await reconcile(match[1],db);
  const {error}=await db.from('livekit_webhook_receipts').upsert({event_id:event.id},{onConflict:'event_id',ignoreDuplicates:true});
  if(error) throw new Error('Receipt failed'); return json({received:true});
 } catch { return json({error:'Webhook reconciliation failed; retry required'},503); }
});
