import {act,renderHook} from '@testing-library/react';
import {beforeEach,describe,it,expect,vi} from 'vitest';
const harness=vi.hoisted(()=>({rooms:[] as any[],invoke:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{functions:{invoke:harness.invoke}}}));
vi.mock('livekit-client',()=>({
 ConnectionState:{Connected:'connected'},Track:{Source:{Camera:'camera'},Kind:{Audio:'audio'}},VideoPresets:{h720:{resolution:{width:1280,height:720}}},
 RoomEvent:{TrackSubscribed:'subscribed',TrackUnsubscribed:'unsubscribed',ParticipantConnected:'participant',ParticipantDisconnected:'left',LocalTrackPublished:'published',LocalTrackUnpublished:'unpublished',TrackMuted:'muted',TrackUnmuted:'unmuted',TrackPublished:'track',TrackUnpublished:'untrack',ActiveSpeakersChanged:'speakers',Reconnecting:'reconnecting',Reconnected:'reconnected',Disconnected:'disconnected',MediaDevicesError:'deviceError'},
 Room:class {
  state='connected'; remoteParticipants=new Map();events=new Map();
  localParticipant={trackPublications:new Map(),isMicrophoneEnabled:false,isCameraEnabled:false,setCameraEnabled:vi.fn(async()=>{}),setMicrophoneEnabled:vi.fn(async(enabled:boolean)=>{this.localParticipant.isMicrophoneEnabled=enabled;}),getTrackPublication:()=>undefined};
  connect=vi.fn(async()=>{});disconnect=vi.fn(async()=>{});removeAllListeners=vi.fn();startAudio=vi.fn(async()=>{});
  on(event:string,fn:Function){this.events.set(event,fn);return this;}
  constructor(){harness.rooms.push(this);}
 }
}));
import {useLiveMedia} from './useLiveMedia';
beforeEach(()=>{harness.rooms.length=0;harness.invoke.mockReset();harness.invoke.mockResolvedValue({data:{url:'wss://fixture.invalid',token:'mock-token'},error:null});});
describe('LiveKit client lifecycle (mocked)',()=>{
 it('voice connects without requesting microphone on join',async()=>{const hook=renderHook(()=>useLiveMedia({kind:'voice',channel:'general'},'user'));await act(async()=>{await hook.result.current.join();});expect(hook.result.current.status).toBe('connected');expect(hook.result.current.muted).toBe(true);expect(harness.rooms[0].localParticipant.setMicrophoneEnabled).not.toHaveBeenCalled();hook.unmount();});
 it('channel switching disconnects the previous room and resets audio',async()=>{const hook=renderHook(({channel})=>useLiveMedia({kind:'voice',channel},'user'),{initialProps:{channel:'general'}});await act(async()=>{await hook.result.current.join();});const room=harness.rooms[0];hook.rerender({channel:'deals'});expect(room.disconnect).toHaveBeenCalledWith(true);expect(hook.result.current.status).toBe('idle');expect(hook.result.current.audioEnabled).toBe(false);hook.unmount();});
 it('sign-out stops local tracks and disconnects media',async()=>{const hook=renderHook(({user})=>useLiveMedia({kind:'voice',channel:'general'},user),{initialProps:{user:'user' as string|null}});await act(async()=>{await hook.result.current.join();});const stop=vi.fn();harness.rooms[0].localParticipant.trackPublications.set('track',{track:{stop}});hook.rerender({user:null});expect(stop).toHaveBeenCalled();expect(harness.rooms[0].disconnect).toHaveBeenCalledWith(true);expect(hook.result.current.status).toBe('sign-in-required');hook.unmount();});
 it('an auction viewer asks for viewer access and never opens the camera or microphone',async()=>{const hook=renderHook(()=>useLiveMedia({kind:'auction',auctionId:'a'},'owner'));await act(async()=>{await hook.result.current.join();});expect(harness.invoke.mock.calls[0]![1].body).toMatchObject({mode:'viewer'});const local=harness.rooms[0].localParticipant;expect(local.setCameraEnabled).not.toHaveBeenCalled();expect(local.setMicrophoneEnabled).not.toHaveBeenCalled();hook.unmount();});
 it('leaving host mode stops the camera tracks',async()=>{const hook=renderHook(({host})=>useLiveMedia({kind:'auction',auctionId:'a'},'owner',host),{initialProps:{host:true}});await act(async()=>{await hook.result.current.join();});expect(harness.invoke.mock.calls[0]![1].body).toMatchObject({mode:'host'});const stop=vi.fn();harness.rooms[0].localParticipant.trackPublications.set('track',{track:{stop}});hook.rerender({host:false});expect(stop).toHaveBeenCalled();expect(harness.rooms[0].disconnect).toHaveBeenCalledWith(true);hook.unmount();});
 it('prevents duplicate joins and conflicting microphone sessions',async()=>{const first=renderHook(()=>useLiveMedia({kind:'voice',channel:'general'},'user'));const second=renderHook(()=>useLiveMedia({kind:'voice',channel:'deals'},'user'));await act(async()=>{await first.result.current.join();await first.result.current.join();await second.result.current.join();});expect(harness.rooms).toHaveLength(1);expect(second.result.current.error).toContain('other voice or auction');first.unmount();second.unmount();});
});
