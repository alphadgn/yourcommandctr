import { Bell, Gavel, MessageSquare, Shield, Mic, CheckCheck } from "lucide-react";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";

const notifications = [
  { id: 1, type: "auction", icon: Gavel, title: "Outbid on 2021 BMW M4", desc: "Someone placed a bid of $43,000", time: "2 min ago", read: false },
  { id: 2, type: "message", icon: MessageSquare, title: "New reply from BrokerTom", desc: "\"I can get you a better deal...\"", time: "5 min ago", read: false },
  { id: 3, type: "voice", icon: Mic, title: "Voice chat request", desc: "DealerKing wants to connect", time: "10 min ago", read: false },
  { id: 4, type: "security", icon: Shield, title: "Security scan complete", desc: "No vulnerabilities found", time: "1h ago", read: true },
  { id: 5, type: "auction", icon: Gavel, title: "Auction ending soon!", desc: "2019 Ford F-150 Raptor - 45m left", time: "2h ago", read: true },
];

const NotificationsPage = () => (
  <div className="min-h-full flex flex-col">
    <div className="flex-1 p-4 md:p-6">
      <BackButton />
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">Notifications</h1>
          <p className="text-sm text-muted-foreground">{notifications.filter(n => !n.read).length} unread</p>
        </div>
        <button className="flex items-center gap-2 rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-muted-foreground hover:text-foreground">
          <CheckCheck className="h-4 w-4" /> Mark all read
        </button>
      </div>

      <div className="space-y-2">
        {notifications.map((n) => (
          <div
            key={n.id}
            className={`flex items-start gap-4 rounded-xl border p-4 transition-colors ${
              n.read ? "border-border bg-card" : "border-primary/20 bg-primary/5"
            }`}
          >
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${n.read ? "bg-secondary" : "bg-primary/10"}`}>
              <n.icon className={`h-5 w-5 ${n.read ? "text-muted-foreground" : "text-primary"}`} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className={`text-sm font-semibold ${n.read ? "text-foreground/70" : "text-foreground"}`}>{n.title}</p>
                {!n.read && <span className="h-2 w-2 rounded-full bg-primary" />}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">{n.desc}</p>
              <p className="mt-1 text-[10px] text-muted-foreground">{n.time}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
    <Footer />
  </div>
);

export default NotificationsPage;
