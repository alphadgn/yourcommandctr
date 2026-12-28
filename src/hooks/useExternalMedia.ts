import { useEffect, useState, type RefObject } from 'react';
import Hls from 'hls.js';
import { validateMediaUrl } from '@/lib/mediaUrls';
export function useExternalMedia(ref:RefObject<HTMLVideoElement|null>,url:string|null,enabled:boolean) {
 const [error,setError]=useState<string|null>(null);
 useEffect(()=>{
  setError(null);if(!enabled||!url)return;
  const invalid=validateMediaUrl(url);if(invalid){setError(invalid);return;}
  const video=ref.current;if(!video)return;let hls:Hls|null=null;
  const isHls=new URL(url).pathname.toLowerCase().endsWith('.m3u8');
  if(isHls&&!video.canPlayType('application/vnd.apple.mpegurl')){
   if(!Hls.isSupported()){setError('HLS playback is not supported by this browser.');return;}
   hls=new Hls({enableWorker:true});hls.loadSource(url);hls.attachMedia(video);
   hls.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)setError('Live video playback failed. Check that the source is online and permits browser playback.');});
  }else{video.src=url;}
  return()=>{hls?.destroy();video.pause();video.removeAttribute('src');video.load();};
 },[ref,url,enabled]);
 return error;
}
