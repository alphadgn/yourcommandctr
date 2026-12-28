import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, ConnectionState, Track, VideoPresets } from 'livekit-client';
import { supabase } from '@/integrations/supabase/client';
import { participantUserId } from '@/lib/blocks';
type MediaRequest = {kind:'auction';auctionId:string} | {kind:'voice';channel:string};
let microphoneOwner: symbol | null = null;
export function useLiveMedia(request: MediaRequest, userId: string | null, isHost = false, blocked?: ReadonlySet<string>) {
 const blockedRef=useRef(blocked); blockedRef.current=blocked;
 const key=request.kind==='auction'?`auction:${request.auctionId}`:`voice:${request.channel}`;
 const requestRef=useRef(request); requestRef.current=request;
 const roomRef=useRef<Room|null>(null); const epoch=useRef(0); const busy=useRef(false);
 const session=useRef(crypto.randomUUID()); const owner=useRef(Symbol('media'));
 const audioElements=useRef(new Map<string,HTMLMediaElement>());
 const [status,setStatus]=useState('idle'); const [error,setError]=useState<string|null>(null);
 const [localStream,setLocalStream]=useState<MediaStream|null>(null); const [remoteStream,setRemoteStream]=useState<MediaStream|null>(null);
 const [viewerCount,setViewerCount]=useState(0); const [muted,setMuted]=useState(true); const [speakers,setSpeakers]=useState<string[]>([]);
 const [audioEnabled,setAudioEnabled]=useState(false); const audioReady=useRef(false);
 const cleanup=useCallback(()=>{
  epoch.current++; busy.current=false;
  const room=roomRef.current; roomRef.current=null;
  room?.localParticipant.trackPublications.forEach(p=>p.track?.stop());
  if(room) {room.removeAllListeners(); void room.disconnect(true);}
  audioElements.current.forEach(el=>{el.pause(); el.srcObject=null; el.remove();}); audioElements.current.clear();
  if(microphoneOwner===owner.current) microphoneOwner=null;
  setLocalStream(null);setRemoteStream(null);setViewerCount(0);setMuted(true);setAudioEnabled(false);audioReady.current=false;setSpeakers([]);
 },[]);
 useEffect(()=>{cleanup();setStatus(userId?'idle':'sign-in-required');setError(null);return cleanup;},[key,userId,isHost,cleanup]);
 const invoke=useCallback(async(action='join')=>{
  const req=requestRef.current;
  const {data,error:invokeError}=await supabase.functions.invoke('media-token',{body:{...req,sessionId:session.current,...(req.kind==='auction'?{action,mode:isHost?'host':'viewer'}:{})}});
  if(invokeError) {
   let message='Could not authorize media. Sign in again or try shortly.';
   const context=(invokeError as {context?:Response}).context;
   if(context) {try {const body=await context.json(); if(typeof body.error==='string') message=body.error;}catch{/* no tokens logged */}}
   throw new Error(message);
  } return data;
 },[isHost]);
 const join=useCallback(async()=>{
  if(busy.current || roomRef.current) return false;
  if(!userId) {setStatus('sign-in-required');return false;}
  const needsMic=isHost || requestRef.current.kind==='voice';
  if(needsMic && microphoneOwner && microphoneOwner!==owner.current) {setError('Leave your other voice or auction session before using the microphone.');setStatus('error');return false;}
  if(needsMic) microphoneOwner=owner.current;
  busy.current=true; const attempt=++epoch.current;
  setError(null);setStatus('connecting');
  let room:Room|null=null;
  try {
   const credentials=await invoke(); if(attempt!==epoch.current)return false;
   room=new Room({adaptiveStream:true,dynacast:true,videoCaptureDefaults:{resolution:VideoPresets.h720.resolution,facingMode:'environment'},audioCaptureDefaults:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},publishDefaults:{simulcast:true}});
   roomRef.current=room;
   const current=()=>epoch.current===attempt && roomRef.current===room;
   const update=()=>{
    if(!current() || !room)return;
    const local=Array.from(room.localParticipant.trackPublications.values()).flatMap(p=>p.track?[p.track.mediaStreamTrack]:[]);
    setLocalStream(local.length?new MediaStream(local):null);
    const remote=Array.from(room.remoteParticipants.values()).flatMap(p=>Array.from(p.trackPublications.values()).flatMap(pub=>pub.track&&!pub.isMuted?[pub.track.mediaStreamTrack]:[]));
    setRemoteStream(remote.length?new MediaStream(remote):null);
    setViewerCount(requestRef.current.kind==='voice'?room.remoteParticipants.size+1:Array.from(room.remoteParticipants.values()).filter(p=>!p.identity.startsWith('host-')).length);
    setMuted(!room.localParticipant.isMicrophoneEnabled);
    const hostVideo=isHost && room.localParticipant.getTrackPublication(Track.Source.Camera)?.track && room.localParticipant.isCameraEnabled;
    const viewerVideo=!isHost && remote.some(t=>t.kind==='video');
    if(room.state===ConnectionState.Connected) setStatus(requestRef.current.kind==='voice'?'connected':hostVideo||viewerVideo?'live':'waiting-for-host');
   };
   room.on(RoomEvent.TrackSubscribed,(track,publication,participant)=>{
    // Blocked members are never played to the person who blocked them.
    if(requestRef.current.kind==='voice' && participant && blockedRef.current?.has(participantUserId(participant.identity))) {publication.setSubscribed(false);return;}
    if(requestRef.current.kind==='voice' && track.kind===Track.Kind.Audio) {const el=track.attach();el.muted=!audioReady.current;el.style.display='none';document.body.append(el);audioElements.current.set(publication.trackSid,el);}
    update();
   });
   room.on(RoomEvent.TrackUnsubscribed,(track,publication)=>{track.detach().forEach(el=>el.remove());audioElements.current.delete(publication.trackSid);update();});
   [RoomEvent.ParticipantConnected,RoomEvent.ParticipantDisconnected,RoomEvent.LocalTrackPublished,RoomEvent.LocalTrackUnpublished,RoomEvent.TrackMuted,RoomEvent.TrackUnmuted,RoomEvent.TrackPublished,RoomEvent.TrackUnpublished].forEach(event=>room!.on(event,update));
   room.on(RoomEvent.ActiveSpeakersChanged,p=>{if(current())setSpeakers(p.map(s=>s.identity));});
   room.on(RoomEvent.Reconnecting,()=>{if(current())setStatus('reconnecting');});
   room.on(RoomEvent.Reconnected,update);
   room.on(RoomEvent.Disconnected,()=>{if(current()){cleanup();setStatus('stopped');setError('Media disconnected. Rejoin to continue.');}});
   room.on(RoomEvent.MediaDevicesError,()=>{if(current())setError('Camera or microphone permission was denied or the device is unavailable.');});
   await room.connect(credentials.url,credentials.token);
   if(!current()){await room.disconnect(true);return false;}
   if(isHost){setStatus('requesting-permission');await room.localParticipant.setCameraEnabled(true);if(!current()){room.localParticipant.trackPublications.forEach(p=>p.track?.stop());await room.disconnect(true);return false;}await room.localParticipant.setMicrophoneEnabled(true);}
   if(!current()){room.localParticipant.trackPublications.forEach(p=>p.track?.stop());await room.disconnect(true);return false;}
   update();return true;
  }catch(e){
   if(attempt===epoch.current){cleanup();setStatus('error');setError(e instanceof DOMException ? e.name==='NotAllowedError'?'Allow camera and microphone access in browser settings.':e.name==='NotReadableError'?'Camera or microphone is already in use.':'Camera or microphone is unavailable.':e instanceof Error?e.message:'Media connection failed.');}
   else if(room) await room.disconnect(true);
   return false;
  }finally{if(attempt===epoch.current)busy.current=false;}
 },[userId,isHost,invoke,cleanup]);
 const leave=useCallback(async()=>{cleanup();setStatus('stopped');setError(null);if(isHost&&requestRef.current.kind==='auction'){try{await invoke('stop');}catch(e){setError((e as Error).message);}}},[cleanup,isHost,invoke]);
 const toggleMicrophone=useCallback(async()=>{const room=roomRef.current;if(!room)return;try{await room.localParticipant.setMicrophoneEnabled(!room.localParticipant.isMicrophoneEnabled);setMuted(!room.localParticipant.isMicrophoneEnabled);}catch{setError('Microphone access failed. Check permission or another app using it.');}},[]);
 const facing=useRef<'environment'|'user'>('environment');
 const switchCamera=useCallback(async()=>{const room=roomRef.current;if(!room)return;facing.current=facing.current==='environment'?'user':'environment';try{await room.localParticipant.setCameraEnabled(false);await room.localParticipant.setCameraEnabled(true,{facingMode:facing.current,resolution:VideoPresets.h720.resolution});}catch{setError('Unable to switch camera on this device.');}},[]);
 const enableAudio=useCallback(async()=>{const room=roomRef.current;if(!room)return;try{await room.startAudio();await Promise.all(Array.from(audioElements.current.values()).map(el=>{el.muted=false;return el.play();}));audioReady.current=true;setAudioEnabled(true);}catch{setError('Tap Enable Sound again to allow audio playback.');}},[]);
 // Apply a block or unblock to a voice room that is already connected.
 useEffect(()=>{if(requestRef.current.kind!=='voice')return;roomRef.current?.remoteParticipants.forEach(p=>{const off=Boolean(blocked?.has(participantUserId(p.identity)));p.trackPublications.forEach(pub=>pub.setSubscribed(!off));});},[blocked]);
 // Reconcile actual room publication independently of webhook delivery; never infer live from local preview.
 useEffect(()=>{if(!isHost||status!=='live')return;void invoke('status').catch(()=>undefined);const t=setInterval(()=>void invoke('status').catch(()=>undefined),30000);return()=>clearInterval(t);},[isHost,status,invoke]);
 useEffect(()=>{const unload=()=>{roomRef.current?.localParticipant.trackPublications.forEach(p=>p.track?.stop());void roomRef.current?.disconnect(true);};window.addEventListener('pagehide',unload);return()=>window.removeEventListener('pagehide',unload);},[]);
 return {status,error,localStream,remoteStream,viewerCount,muted,speakers,audioEnabled,join,leave,toggleMicrophone,switchCamera,enableAudio,isStreaming:isHost&&status==='live'};
}
