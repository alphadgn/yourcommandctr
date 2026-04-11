import { ArrowRight, Building2, FileText, Mail, Phone, Send, X } from "lucide-react";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { formatMailtoHref, handleExternalProtocolClick } from "@/lib/contactLinks";
import { useTitleProviders } from "@/hooks/useTitleProviders";
import { formatBusinessAddress, titleServicesContact } from "@/lib/titleServices";

const services = [
  { name: "Abandonment", price: "Starting at $500", desc: "Complete abandonment title processing for vehicles with unclear ownership history." },
  { name: "Title Bond", price: "Starting at $325", desc: "Surety bond titles for vehicles missing proper documentation." },
  { name: "Vehicle Registration", price: "$170", desc: "Full vehicle registration services including plates and tags." },
  { name: "Lien Foreclosure", price: "Starting at $500", desc: "Lien foreclosure processing for vehicles with outstanding liens." },
  { name: "Affidavit Corrections", price: "Starting at $200", desc: "Affidavit correction services for title errors and discrepancies." },
];

const TitleServicesPage = () => {
  const [selectedService, setSelectedService] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name: "", email: "", phone: "", details: "" });
  const { titleProviders, loading } = useTitleProviders();
  const contactEmailHref = formatMailtoHref(titleServicesContact.email);

  const serviceRequestHref = selectedService
    ? formatMailtoHref(titleServicesContact.email, {
        subject: `Title Service Request: ${selectedService}`,
        body: `Name: ${formData.name}\nEmail: ${formData.email}\nPhone: ${formData.phone}\nService: ${selectedService}\n\nDetails:\n${formData.details}`,
      })
    : contactEmailHref;

  const handleRequestEmailClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!formData.name || !formData.email) {
      e.preventDefault();
      toast.error("Name and email are required");
      return;
    }

    handleExternalProtocolClick(e, serviceRequestHref);
    toast.success("Opening your email client to send the request.");
    setSelectedService(null);
    setFormData({ name: "", email: "", phone: "", details: "" });
  };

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
              className="rounded-xl border border-border bg-card p-5 shadow-card cursor-pointer hover:border-primary/40 transition-colors"
              onClick={() => setSelectedService(svc.name)}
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

          {/* Other Title Service Providers */}
          <Link
            to="/title-services/providers"
            className="group mt-6 block rounded-xl border border-border bg-card p-6 shadow-card transition-colors hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Open other title service providers"
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h3 className="font-heading text-lg font-bold text-foreground flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  Other Title Service Providers
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">Tap anywhere on this card to open the full alphabetical company list.</p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-primary transition-transform group-hover:translate-x-1">
                <ArrowRight className="h-4 w-4" />
              </div>
            </div>

            {loading ? (
              <p className="text-xs text-muted-foreground">Loading registered title service providers...</p>
            ) : titleProviders.length === 0 ? (
              <p className="text-xs text-muted-foreground">No other title service providers registered yet.</p>
            ) : (
              <div className="space-y-2">
                {titleProviders.slice(0, 3).map((provider) => (
                  <div key={provider.id} className="flex items-center justify-between rounded-lg bg-secondary p-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{provider.name}</p>
                      <p className="text-xs text-muted-foreground">{formatBusinessAddress(provider)}</p>
                    </div>
                    <span className="text-xs text-muted-foreground">Listed</span>
                  </div>
                ))}
              </div>
            )}
          </Link>

          {/* Contact */}
          <div className="mt-6 rounded-xl border border-badge-broker/30 bg-card p-6 shadow-card space-y-3">
            <h3 className="font-heading text-lg font-bold text-foreground mb-3">Contact</h3>
            <p className="text-sm text-foreground font-semibold">Jennifer C. Lusk</p>
            <p className="text-xs text-muted-foreground">The Title Specialist</p>

            <a
              href={contactEmailHref}
              onClick={(event) => handleExternalProtocolClick(event, contactEmailHref)}
              target="_top"
              rel="noopener noreferrer"
              className="flex w-full items-center gap-2 rounded-lg border border-border bg-secondary px-4 py-3 text-left text-sm text-primary transition-colors hover:bg-secondary/80 active:opacity-70"
              aria-label={`Email ${titleServicesContact.email}`}
            >
              <Mail className="h-4 w-4 shrink-0" />
              {titleServicesContact.email}
            </a>

            <a
              href={titleServicesContact.phoneHref}
              onClick={(event) => handleExternalProtocolClick(event, titleServicesContact.phoneHref)}
              target="_top"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 active:opacity-70"
              aria-label={`Call ${titleServicesContact.phoneDisplay}`}
            >
              <Phone className="h-4 w-4" /> {titleServicesContact.phoneDisplay}
            </a>
          </div>
        </div>
      </div>

      {/* Contact Form Modal */}
      <AnimatePresence>
        {selectedService && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onClick={() => setSelectedService(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-heading text-lg font-bold text-foreground">
                  Request: {selectedService}
                </h3>
                <button onClick={() => setSelectedService(null)} className="text-muted-foreground hover:text-foreground">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="text-xs text-muted-foreground mb-4">
                Fill out the form below and we'll send your request to Associates Networking Team.
              </p>
              <div className="space-y-3">
                <input
                  value={formData.name}
                  onChange={(e) => setFormData((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Your Name *"
                  required
                  className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
                <input
                  value={formData.email}
                  onChange={(e) => setFormData((f) => ({ ...f, email: e.target.value }))}
                  placeholder="Your Email *"
                  type="email"
                  required
                  className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
                <input
                  value={formData.phone}
                  onChange={(e) => setFormData((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="Your Phone"
                  className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
                <textarea
                  value={formData.details}
                  onChange={(e) => setFormData((f) => ({ ...f, details: e.target.value }))}
                  placeholder="Additional details (VIN, vehicle info, etc.)"
                  rows={3}
                  className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none resize-none"
                />
                <a
                  href={serviceRequestHref}
                  onClick={handleRequestEmailClick}
                  target="_top"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  Send Request
                </a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Footer />
    </div>
  );
};

export default TitleServicesPage;
