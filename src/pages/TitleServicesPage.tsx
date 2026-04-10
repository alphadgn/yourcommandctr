import { FileText, Phone, ArrowRight } from "lucide-react";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { motion } from "framer-motion";

const services = [
  { name: "Abandonment", price: "Starting at $500", desc: "Complete abandonment title processing for vehicles with unclear ownership history." },
  { name: "Title Bond", price: "Starting at $325", desc: "Surety bond titles for vehicles missing proper documentation." },
  { name: "Vehicle Registration", price: "$170", desc: "Full vehicle registration services including plates and tags." },
];

const TitleServicesPage = () => {
  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />
        <div className="mb-6">
          <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">Title Services</h1>
          <p className="text-sm text-muted-foreground">Provided by Associates Networking Team</p>
        </div>

        <div className="max-w-2xl space-y-4">
          {services.map((svc, i) => (
            <motion.div
              key={svc.name}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1, duration: 0.4 }}
              className="rounded-xl border border-border bg-card p-5 shadow-card"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary">
                    <FileText className="h-5 w-5 text-badge-broker" />
                  </div>
                  <div>
                    <h3 className="font-heading text-lg font-bold text-foreground">{svc.name}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{svc.desc}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-sm font-bold text-primary">
                  {svc.price}
                </span>
              </div>
            </motion.div>
          ))}

          {/* Contact */}
          <div className="mt-6 rounded-xl border border-badge-broker/30 bg-card p-6 shadow-card">
            <h3 className="font-heading text-lg font-bold text-foreground mb-3">Contact</h3>
            <p className="text-sm text-foreground font-semibold">Jennifer C. Lusk</p>
            <p className="text-xs text-muted-foreground mb-3">The Title Specialist</p>
            <a
              href="tel:+14708455673"
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              <Phone className="h-4 w-4" /> (470) 845-5673
            </a>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default TitleServicesPage;
