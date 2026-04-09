import { useState } from "react";
import { Send, Hash, Mic, MoreVertical, Edit, Trash2, Reply } from "lucide-react";
import { RoleBadge } from "@/components/shared/RoleBadge";

type Role = "customer" | "broker" | "dealer" | "admin";

const mockMessages = [
  { id: 1, user: "Jake M.", role: "customer" as Role, content: "Anyone know a good dealer in Dallas for a clean title F-150?", time: "2m ago", replies: 3 },
  { id: 2, user: "AutoMax Dealers", role: "dealer" as Role, content: "We have 3 clean title F-150s in stock right now! DM us for details.", time: "1m ago", replies: 0 },
  { id: 3, user: "BrokerTom", role: "broker" as Role, content: "I can get you a 2020 F-150 XLT for under $28K. Hit me up.", time: "45s ago", replies: 1 },
  { id: 4, user: "Sarah K.", role: "customer" as Role, content: "What's the average auction price for a 2021 Camaro right now?", time: "30s ago", replies: 0 },
  { id: 5, user: "DealerKing", role: "dealer" as Role, content: "Just dropped a batch of 10 vehicles for auction tomorrow. Check em out!", time: "15s ago", replies: 2 },
];

const channels = ["general", "auctions", "deals", "help", "off-topic"];

const MessagesPage = () => {
  const [message, setMessage] = useState("");
  const [activeChannel, setActiveChannel] = useState("general");

  return (
    <div className="flex min-h-full flex-col md:flex-row">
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
          <button className="rounded-lg p-2 text-muted-foreground hover:bg-secondary">
            <Mic className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {mockMessages.map((msg) => (
            <div key={msg.id} className="group flex gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-foreground">
                {msg.user.charAt(0)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-foreground">{msg.user}</span>
                  <RoleBadge role={msg.role} />
                  <span className="text-[10px] text-muted-foreground">{msg.time}</span>
                  <div className="ml-auto hidden items-center gap-1 group-hover:flex">
                    <button className="rounded p-1 text-muted-foreground hover:bg-secondary"><Reply className="h-3.5 w-3.5" /></button>
                    <button className="rounded p-1 text-muted-foreground hover:bg-secondary"><Edit className="h-3.5 w-3.5" /></button>
                    <button className="rounded p-1 text-muted-foreground hover:bg-secondary"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
                <p className="mt-1 text-sm text-foreground/90">{msg.content}</p>
                {msg.replies > 0 && (
                  <button className="mt-1 text-xs text-primary hover:underline">{msg.replies} {msg.replies === 1 ? "reply" : "replies"}</button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Input */}
        <div className="border-t border-border p-4">
          <div className="flex items-center gap-2">
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={`Message #${activeChannel}`}
              className="flex-1 rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
            <button className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-primary text-primary-foreground hover:opacity-90">
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MessagesPage;
