import { motion } from "framer-motion";
import { Car, Gavel, Map, MessageSquare, ArrowRight, Users, Zap, FileText, Radio } from "lucide-react";
import { Link } from "@/lib/router-compat";
import { StatCard } from "@/components/shared/StatCard";
import Footer from "@/components/layout/Footer";
import { useAuth } from "@/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useBroadcasts } from "@/hooks/useBroadcasts";

const HomePage = () => {
  const { user, canHostAuctions } = useAuth();
  const isAuthenticated = !!user;
  const broadcasts = useBroadcasts();
  const liveAuctions = useQuery({queryKey: ['home-live-auctions'], refetchInterval: 60000, queryFn: async () => {
    const {data,error} = await supabase.from('auctions').select('id,title,end_time').lte('start_time',new Date().toISOString()).gt('end_time',new Date().toISOString()).not('status','in','(ended,cancelled,canceled)').order('start_time').limit(3);
    if(error) throw error; return data;
  }});

  // Counted from real records; nothing on this page is a made-up figure.
  const totals = useQuery({queryKey: ['home-totals', user?.id ?? null], refetchInterval: 60000, queryFn: async () => {
    const now = new Date().toISOString();
    const results = await Promise.all([
      supabase.from('auctions').select('id',{count:'exact',head:true}).lte('start_time',now).gt('end_time',now).not('status','in','(ended,cancelled,canceled)'),
      supabase.from('vehicles').select('id',{count:'exact',head:true}),
      supabase.from('businesses').select('id',{count:'exact',head:true}),
    ]);
    const [live, vehicles, businesses] = results.map(r => r.error || r.count === null ? "—" : r.count.toLocaleString());
    return { live, vehicles, businesses };
  }});

  const quickActions = [
    { to: "/discover", icon: Map, title: "Find Services", desc: "Dealers, brokers & more near you", color: "text-accent" },
    { to: "/title-services", icon: FileText, title: "Title Services", desc: "Vehicle title processing & transfers", color: "text-badge-broker" },
    { to: "/auctions", icon: Gavel, title: "Join Auction", desc: "Bid on live vehicle auctions", color: "text-primary" },
    ...(canHostAuctions ? [{ to: "/manage-auctions", icon: Radio, title: "Host & Manage Auctions", desc: "Go live and edit your auctions", color: "text-primary" }] : []),
    ...(isAuthenticated ? [{ to: "/messages", icon: MessageSquare, title: "Messages", desc: "Chat with the community", color: "text-badge-customer" }] : []),
  ];

  return (
    <div className="bg-gradient-hero min-h-full flex flex-col">
      <div className="flex-1">
        {/* Hero */}
        <section className="px-4 pt-8 pb-6 md:px-8 md:pt-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center"
          >
            <h1 className="text-3xl font-heading font-bold leading-tight md:text-5xl">
              Your Automotive
              <br />
              <span className="text-gradient-primary">Command Center</span>
            </h1>
            <p className="mt-3 mx-auto max-w-lg text-sm text-muted-foreground md:text-base">
              titles, towing, repair, lockouts, locksmiths, glass repair, mechanical repairs, tires, auto brokers, local auctions, dealerships, auto parts - new and used, insurance, and much more, all in one place
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/auctions"
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              >
                <Gavel className="h-4 w-4" /> Live Auctions
              </Link>
              <Link
                to="/discover"
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-secondary px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
              >
                <Map className="h-4 w-4" /> Explore Map
              </Link>
            </div>
          </motion.div>
        </section>

        {/* Stats */}
        <section className="grid grid-cols-2 gap-3 px-4 md:grid-cols-4 md:px-8">
          <StatCard icon={Gavel} label="Live Auctions" value={totals.data?.live ?? "…"} />
          <StatCard icon={Radio} label="Live Broadcasts" value={broadcasts.isError ? "—" : String((broadcasts.data ?? []).filter(b => b.active && Date.now() - Date.parse(b.updated_at) < 120000).length)} />
          <StatCard icon={Car} label="Vehicles Listed" value={totals.data?.vehicles ?? "…"} />
          <StatCard icon={Users} label="Businesses Listed" value={totals.data?.businesses ?? "…"} />
        </section>

        {/* Quick Actions */}
        <section className="mt-8 px-4 md:px-8">
          <h2 className="text-xl font-heading font-bold text-foreground text-center">Quick Actions</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {quickActions.map((item) => (
              <Link key={item.title} to={item.to}>
                <motion.div
                  whileHover={{ scale: 1.02 }}
                  className="group flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-card transition-colors hover:border-primary/30"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-secondary">
                    <item.icon className={`h-6 w-6 ${item.color}`} />
                  </div>
                  <div className="flex-1">
                    <p className="font-heading text-lg font-bold text-foreground">{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.desc}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
                </motion.div>
              </Link>
            ))}
          </div>
        </section>

        {/* Live Auction Preview */}
        <section className="mt-8 px-4 pb-8 md:px-8">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-heading font-bold text-foreground mx-auto text-center flex-1">🔴 Live Auctions</h2>
            <Link to="/auctions" className="text-xs text-primary hover:underline shrink-0">View all →</Link>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {liveAuctions.isLoading && <p className="text-sm text-muted-foreground">Loading auctions…</p>}
            {liveAuctions.isError && <p className="text-sm text-muted-foreground">Auction information is unavailable.</p>}
            {!liveAuctions.isLoading && !liveAuctions.isError && !liveAuctions.data?.length && <p className="text-sm text-muted-foreground">No live auctions right now.</p>}
            {(liveAuctions.data ?? []).map((auction, i) => {
              const broadcast = broadcasts.data?.find(b => b.auction_id === auction.id);
              const streaming = broadcast?.active && Date.now() - Date.parse(broadcast.updated_at) < 120000;
              return (
              <motion.div
                key={auction.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1, duration: 0.4 }}
                className="group rounded-xl border border-border bg-card overflow-hidden shadow-card"
              >
                <div className="relative h-36 bg-secondary flex items-center justify-center">
                  {streaming ? (
                    <>
                      <Car className="h-12 w-12 text-muted-foreground/30" />
                      <div className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-destructive/90 px-2 py-0.5 text-[10px] font-bold text-destructive-foreground">
                        <Zap className="h-3 w-3" /> LIVE
                      </div>
                    </>
                  ) : (
                    <p className="px-4 text-center text-xs text-muted-foreground">
                      The auction host for this auction is not streaming this auction
                    </p>
                  )}
                  <div className="absolute top-2 right-2 rounded-full bg-surface-overlay/80 px-2 py-0.5 text-[10px] font-medium text-foreground">
                    {Math.max(0,Math.ceil((Date.parse(auction.end_time)-Date.now())/60000))}m left
                  </div>
                </div>
                <div className="p-4 text-center">
                  <h3 className="font-heading text-base font-bold text-foreground">{auction.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">{streaming ? `${broadcast.viewer_count} viewers` : "Camera offline"}</p>
                  <div className="mt-3 flex items-center justify-center gap-4">
                    
                    <Link to="/auctions" className="rounded-lg bg-gradient-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90">
                      View Auction
                    </Link>
                  </div>
                </div>
              </motion.div>
            );})}
          </div>
        </section>
      </div>
      <Footer />
    </div>
  );
};

export default HomePage;
