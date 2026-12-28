import { useEffect, useRef, useState } from "react";
import { Send, Hash, Mic, Edit, Trash2, Reply, Check, X } from "lucide-react";
import { useLiveMedia } from "@/hooks/useLiveMedia";
import { toast } from "sonner";
import { useMessages } from "@/hooks/useMessages";
import { useAuth } from "@/hooks/useAuth";
import { formatDistanceToNow } from "date-fns";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { ReportBlockMenu } from "@/components/safety/ReportBlockMenu";
import { useBlockedUsers } from "@/hooks/useBlockedUsers";
import { withoutBlocked } from "@/lib/blocks";

const channels = ["general", "auctions", "deals", "help", "off-topic"];

const MessagesPage = () => {
  const [messageInput, setMessageInput] = useState("");
  const [activeChannel, setActiveChannel] = useState("general");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const { user, role } = useAuth();
  const { messages: allMessages, loading: messagesLoading, error:messageError, sendMessage, updateMessage, deleteMessage } = useMessages(activeChannel);

  const { blocked, loading: blocksLoading } = useBlockedUsers();
  const messages = withoutBlocked(allMessages, (m) => m.user_id, blocked);
  const loading = messagesLoading || blocksLoading;

  const voice = useLiveMedia({kind: 'voice', channel: activeChannel}, user?.id ?? null, false, blocked);
  const [sending, setSending] = useState(false);
  const channelRef = useRef(activeChannel); channelRef.current = activeChannel;
  useEffect(() => { setEditingId(null); setEditContent(""); }, [activeChannel]);
  const handleSend = async () => {
    if (!messageInput.trim()) return;
    if(sending) return;
    const sentChannel = activeChannel; setSending(true);
    try { await sendMessage(messageInput.trim()); if(channelRef.current === sentChannel) setMessageInput(""); }
    catch(e) { toast.error((e as Error).message); } finally { setSending(false); }
  };

  const handleEdit = (id: string, content: string) => {
    setEditingId(id);
    setEditContent(content);
  };

  const handleSaveEdit = async () => {
    if (editingId && editContent.trim()) {
      try { await updateMessage(editingId, editContent.trim()); } catch(e) { toast.error((e as Error).message); return; }
    }
    setEditingId(null);
    setEditContent("");
  };

  return (
    <div className="flex min-h-full flex-col">
      <div className="px-4 pt-4 md:px-6">
        <BackButton />
      </div>
      <div className="flex flex-1 flex-col md:flex-row">
        {/* Channels sidebar */}
        <div className="border-b border-border bg-card md:w-48 md:border-b-0 md:border-r">
          <div className="p-3">
            <h3 className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Channels</h3>
            <div className="mt-2 flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
              {channels.map((ch) => (
                <button
                  key={ch}
                  onClick={() => setActiveChannel(ch)}
                  className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
                    activeChannel === ch
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  <Hash className="h-4 w-4" />
                  {ch}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Chat area */}
        <div className="flex flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <Hash className="h-5 w-5 text-muted-foreground" />
              <h2 className="font-heading text-lg font-bold text-foreground">{activeChannel}</h2>
            </div>
            <button type="button" aria-label="Join voice channel" onClick={() => void voice.join()} disabled={!user || ["connecting", "connected"].includes(voice.status)} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary disabled:opacity-50">
              <Mic className="h-5 w-5" />
            </button>
          </div>

          {(voice.status !== 'idle' && voice.status !== 'sign-in-required') && <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 text-xs text-foreground" aria-label="Voice channel controls">
            <span>{voice.status} · {voice.viewerCount} participants</span>
            {voice.status === 'connected' && <>
              <button type="button" className="min-h-10 rounded-lg bg-secondary px-3" onClick={() => void voice.toggleMicrophone()}>{voice.muted ? 'Unmute microphone' : 'Mute microphone'}</button>
              <button type="button" className="min-h-10 rounded-lg bg-secondary px-3" onClick={() => void voice.enableAudio()}>{voice.audioEnabled ? 'Sound enabled' : 'Tap to Enable Sound'}</button>
              {voice.speakers.length > 0 && <span>{voice.speakers.length} speaking</span>}
            </>}
            <button type="button" className="min-h-10 rounded-lg bg-secondary px-3" onClick={() => void voice.leave()}>Leave voice</button>
            {voice.error && <p role="alert" className="w-full text-destructive">{voice.error}</p>}
          </div>}
          {messageError && <p role="alert" className="p-4 text-sm text-destructive">{messageError}</p>}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {loading ? (
              <div className="flex justify-center py-8">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              </div>
            ) : messages.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-8">No messages yet. Start the conversation!</p>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className="group flex gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-foreground">
                    {(msg.profile_name || "?").charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-foreground">{msg.profile_name || "Unknown"}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {formatDistanceToNow(new Date(msg.created_at), { addSuffix: true })}
                      </span>
                      {user && (user.id === msg.user_id || role === "admin") && (
                        <div className="ml-auto flex items-center gap-1">
                          <button onClick={() => handleEdit(msg.id, msg.content)} className="rounded p-1 text-muted-foreground hover:bg-secondary">
                            <Edit className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => void deleteMessage(msg.id).catch(e => toast.error(e.message))} className="rounded p-1 text-muted-foreground hover:bg-secondary">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                      {user && user.id !== msg.user_id && (
                        <div className={role === "admin" ? "" : "ml-auto"}>
                          <ReportBlockMenu targetType="message" targetId={msg.id} authorId={msg.user_id} authorName={msg.profile_name || "this member"} />
                        </div>
                      )}
                    </div>
                    {editingId === msg.id ? (
                      <div className="mt-1 flex gap-2">
                        <input
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          className="flex-1 rounded-lg border border-border bg-secondary px-3 py-1.5 text-sm text-foreground focus:border-primary focus:outline-hidden"
                          autoFocus
                        />
                        <button onClick={handleSaveEdit} className="rounded p-1 text-badge-customer"><Check className="h-4 w-4" /></button>
                        <button onClick={() => setEditingId(null)} className="rounded p-1 text-destructive"><X className="h-4 w-4" /></button>
                      </div>
                    ) : (
                      <p className="mt-1 text-sm text-foreground/90">{msg.content}</p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Input */}
          <div className="border-t border-border p-4">
            {user ? (
              <div className="flex items-center gap-2">
                <input
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSend()}
                  placeholder={`Message #${activeChannel}`}
                  className="flex-1 rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden"
                />
                <button
                  onClick={handleSend}
                  disabled={sending}
                  aria-label="Send message"
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-primary text-primary-foreground hover:opacity-90"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <p className="text-center text-sm text-muted-foreground">
                <a href="/auth" className="text-primary hover:underline">Sign in</a> to send messages
              </p>
            )}
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default MessagesPage;
