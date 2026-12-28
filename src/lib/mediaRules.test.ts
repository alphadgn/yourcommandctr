import {describe,it,expect} from 'vitest';
import {auctionMediaAccess,mediaGrant,VOICE_CHANNELS} from '../../supabase/functions/_shared/media-policy';
import {validateMediaUrl} from './mediaUrls';
import {latestMessages} from './messageHistory';
const auction={id:'a',creator_id:'owner',status:'live',start_time:'2026-12-26T12:00:00Z',end_time:'2026-12-26T14:00:00Z',stream_mode:'webrtc'};
const now=Date.parse('2026-12-26T13:00:00Z');
describe('media authorization rules',()=>{
 it('only the stored auction creator is a host',()=>{expect(auctionMediaAccess(auction,'owner',now).host).toBe(true);expect(auctionMediaAccess(auction,'viewer',now).host).toBe(false);});
 it('an owner who joins as a viewer gets no publishing rights',()=>{expect(auctionMediaAccess(auction,'owner',now,'viewer').host).toBe(false);});
 it('hosting needs the owner to ask for it explicitly',()=>{expect(auctionMediaAccess(auction,'owner',now,'host').host).toBe(true);expect(()=>auctionMediaAccess(auction,'someone-else',now,'host')).toThrow('owner');});
 it('rooms are isolated by auction id',()=>{expect(auctionMediaAccess(auction,'owner',now).room).toBe('auction-a');expect(auctionMediaAccess({...auction,id:'b'},'owner',now).room).toBe('auction-b');});
 it.each(['ended','cancelled','canceled'])('rejects %s auctions',(status)=>{expect(()=>auctionMediaAccess({...auction,status},'owner',now)).toThrow('ended');});
 it('gives no media access to a suspended auction, the host included',()=>{expect(()=>auctionMediaAccess({...auction,host_suspended:true},'owner',now)).toThrow('not available');expect(()=>auctionMediaAccess({...auction,host_suspended:true},'viewer',now)).toThrow('not available');});
 it('rejects elapsed deadlines regardless of status',()=>{expect(()=>auctionMediaAccess(auction,'owner',Date.parse(auction.end_time))).toThrow('ended');});
 it('rejects auctions before the scheduled start',()=>{expect(()=>auctionMediaAccess(auction,'owner',Date.parse(auction.start_time)-1)).toThrow('not started');});
 it.each(['none','external'])('rejects %s media modes',(stream_mode)=>{expect(()=>auctionMediaAccess({...auction,stream_mode},'owner',now)).toThrow('camera');});
 it('viewers may subscribe but cannot publish media or data',()=>{expect(mediaGrant('auction-a','viewer')).toMatchObject({canPublish:false,canSubscribe:true,canPublishData:false,roomAdmin:false,roomCreate:false});expect(mediaGrant('auction-a','viewer')).not.toHaveProperty('canPublishSources');});
 it('hosts can publish camera and microphone only',()=>{expect(mediaGrant('auction-a','host').canPublishSources).toEqual(['camera','microphone']);});
 it('voice publishing is restricted to microphone audio',()=>{expect(mediaGrant('voice-general','voice').canPublishSources).toEqual(['microphone']);expect(VOICE_CHANNELS).toEqual(['general','auctions','deals','help','off-topic']);});
 it('tokens are short lived and never extend past auction deadline',()=>{expect(auctionMediaAccess(auction,'owner',now).ttl).toBe(120);expect(auctionMediaAccess(auction,'owner',Date.parse(auction.end_time)-10000).ttl).toBe(10);});
});
describe('external media URL safety',()=>{
 it('supports HTTPS HLS and direct browser video',()=>{expect(validateMediaUrl('https://cdn.example.com/live.m3u8?x=1')).toBeNull();expect(validateMediaUrl('https://cdn.example.com/video.mp4')).toBeNull();});
 it('rejects insecure production media',()=>{expect(validateMediaUrl('http://example.com/live.m3u8')).toContain('HTTPS');});
 it.each(['https://youtube.com/watch?v=x','https://youtu.be/x','https://www.facebook.com/watch/x'])('rejects watch pages: %s',url=>{expect(validateMediaUrl(url)).toContain('watch page');});
});
describe('latest message history',()=>{
 it('keeps the latest 100 messages in chronological order',()=>{const rows=Array.from({length:105},(_,i)=>({id:String(i).padStart(3,'0'),created_at:new Date(i*1000).toISOString()}));const result=latestMessages(rows.reverse());expect(result).toHaveLength(100);expect(result[0]!.id).toBe('005');expect(result[99]!.id).toBe('104');});
 it('deduplicates messages while preserving the newest update',()=>{expect(latestMessages([{id:'a',created_at:'1',content:'old'},{id:'a',created_at:'1',content:'new'}])).toEqual([{id:'a',created_at:'1',content:'new'}]);});
});
