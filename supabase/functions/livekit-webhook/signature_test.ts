import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {AccessToken,WebhookReceiver,TokenVerifier,TrackSource} from 'npm:livekit-server-sdk@2.21.0';
Deno.test('official receiver rejects missing and invalid webhook signatures',async()=>{
 const receiver=new WebhookReceiver('fixture-key','fixture-secret');
 await assert.rejects(()=>receiver.receive('{}'));
 await assert.rejects(()=>receiver.receive('{}','invalid'));
});
Deno.test('official receiver accepts signed fixture body and rejects modified body',async()=>{
 const body=JSON.stringify({id:'fixture-event',event:'room_started',room:{name:'fixture-room'}});
 const token=new AccessToken('fixture-key','fixture-secret',{ttl:60});token.sha256=createHash('sha256').update(body).digest('base64');
 const jwt=await token.toJwt();const receiver=new WebhookReceiver('fixture-key','fixture-secret');
 assert.equal((await receiver.receive(body,jwt)).id,'fixture-event');
 await assert.rejects(()=>receiver.receive(body+' ',jwt));
});
Deno.test('official SDK viewer grant forbids media and data publication',async()=>{
 const token=new AccessToken('fixture-key','fixture-secret',{identity:'fixture-viewer',ttl:120});token.addGrant({roomJoin:true,room:'auction-fixture',canSubscribe:true,canPublish:false,canPublishData:false});
 const grants=await new TokenVerifier('fixture-key','fixture-secret').verify(await token.toJwt());
 assert.equal(grants.video?.canPublish,false);assert.equal(grants.video?.canPublishData,false);assert.equal(grants.video?.room,'auction-fixture');
});
Deno.test('official SDK voice grant limits publishing to microphone',async()=>{
 const token=new AccessToken('fixture-key','fixture-secret',{identity:'fixture-voice',ttl:120});token.addGrant({roomJoin:true,room:'voice-general',canSubscribe:true,canPublish:true,canPublishData:false,canPublishSources:[TrackSource.MICROPHONE]});
 const grants=await new TokenVerifier('fixture-key','fixture-secret').verify(await token.toJwt());
 assert.deepEqual(grants.video?.canPublishSources,['microphone']);
});
