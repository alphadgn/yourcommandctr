import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { latestMessages } from '@/lib/messageHistory';
type Message = Tables<'messages'> & {profile_name?:string};
export const useMessages=(channel:string)=>{
 const {user}=useAuth();const client=useQueryClient();const key=['messages',channel,user?.id];
 const pending=useRef({channel,revision:0,events:new Map<string,{row:Message|null;revision:number}>()});
 if(pending.current.channel!==channel) pending.current={channel,revision:0,events:new Map()};
 const query=useQuery({queryKey:key,enabled:!!user,queryFn:async()=>{
  const snapshot=pending.current; const revision=snapshot.revision;
  const {data,error}=await supabase.from('messages').select('*').eq('channel',channel).is('parent_id',null).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100);
  if(error)throw new Error('Could not load messages.');
  const ids=[...new Set(data.map(m=>m.user_id))];
  const {data:profiles}=ids.length?await supabase.from('profiles_public').select('user_id,name').in('user_id',ids):{data:[]};
  const names=new Map(profiles?.map(p=>[p.user_id,p.name] as const)??[]);
  const records=new Map(data.map(m=>[m.id,{...m,profile_name:names.get(m.user_id)||'Unknown'} as Message]));
  snapshot.events.forEach((entry,id)=>{if(entry.revision<=revision)return;if(entry.row)records.set(id,entry.row);else records.delete(id);});
  return latestMessages([...records.values()]);
 }});
 useEffect(()=>{
  if(!user)return;let active=true;const state=pending.current;const queue=state.events;
  const merge=(id:string,row:Message|null)=>{if(!active)return;queue.set(id,{row,revision:++state.revision});client.setQueryData<Message[]>(key,prev=>latestMessages(row?[...(prev??[]).filter(m=>m.id!==id),row]:(prev??[]).filter(m=>m.id!==id)));};
  const sub=supabase.channel(`messages:${channel}:${crypto.randomUUID()}`).on('postgres_changes',{event:'*',schema:'public',table:'messages',filter:`channel=eq.${channel}`},async payload=>{
   if(!active)return;
   if(payload.eventType==='DELETE'){merge((payload.old as {id:string}).id,null);return;}
   const row=payload.new as Tables<'messages'>;if(row.channel!==channel)return;if(row.parent_id){merge(row.id,null);return;}
   const old=client.getQueryData<Message[]>(key)?.find(m=>m.id===row.id);
   merge(row.id,{...row,profile_name:old?.profile_name||'Unknown'});
   const {data}=await supabase.from('profiles_public').select('name').eq('user_id',row.user_id).maybeSingle();
   const current=queue.get(row.id)?.row;if(active&&current&&current.updated_at===row.updated_at)merge(row.id,{...current,profile_name:data?.name||'Unknown'});
  }).subscribe(status=>{if(active&&status==='SUBSCRIBED')void client.invalidateQueries({queryKey:key});});
  return()=>{active=false;void supabase.removeChannel(sub);};
 },[channel,user?.id,client]);
 const write=async(op:PromiseLike<{error:unknown}>)=>{const {error}=await op;if(!error)return;const refused=error as {code?:string;message?:string};throw new Error(refused.code==='PT422'&&refused.message?refused.message:'Message could not be saved. Please try again.');};
 const sendMessage=async(content:string)=>{if(!user)throw new Error('Sign in to send messages.');await write(supabase.from('messages').insert({user_id:user.id,channel,content}));};
 const updateMessage=async(id:string,content:string)=>{await write(supabase.from('messages').update({content}).eq('id',id));};
 const deleteMessage=async(id:string)=>{await write(supabase.from('messages').delete().eq('id',id));client.setQueryData<Message[]>(key,prev=>(prev??[]).filter(m=>m.id!==id));};
 return {messages:query.data??[],loading:!!user&&query.isLoading,error:query.error?.message,sendMessage,updateMessage,deleteMessage};
};
