import { Building2, MapPin, Phone } from "lucide-react";

import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { useTitleProviders } from "@/hooks/useTitleProviders";
import { formatDirectionsHref, handleExternalProtocolClick } from "@/lib/contactLinks";
import { formatBusinessAddress, formatPhoneHref } from "@/lib/titleServices";

const OtherTitleServicesPage = () => {
  const { titleProviders, loading } = useTitleProviders();

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />

        <div className="mb-6">
          <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">Other Title Services</h1>
          <p className="text-sm text-muted-foreground">Browse registered title service companies in alphabetical order.</p>
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground shadow-card">
              Loading title service companies...
            </div>
          ) : titleProviders.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-6 shadow-card">
              <p className="text-sm text-muted-foreground">No other title service companies are registered yet.</p>
            </div>
          ) : (
            titleProviders.map((provider) => (
              <div key={provider.id} className="rounded-xl border border-border bg-card p-5 shadow-card">
                <div className="flex items-start gap-3 mb-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary">
                    <Building2 className="h-5 w-5 text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-heading text-lg font-bold text-foreground">{provider.name}</h2>
                    <div className="flex items-center gap-1.5 mt-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3 shrink-0" />
                      {[provider.street_address, provider.city, provider.state].some(Boolean) ? (
                        <a href={formatDirectionsHref(formatBusinessAddress(provider))} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${provider.name}: ${formatBusinessAddress(provider)}`} className="text-primary hover:underline">{formatBusinessAddress(provider)}</a>
                      ) : <span>No address</span>}
                    </div>
                  </div>
                </div>

                {provider.phone ? (
                  <a
                    href={formatPhoneHref(provider.phone)}
                    onClick={(event) => handleExternalProtocolClick(event, formatPhoneHref(provider.phone ?? ""))}
                    target="_top"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 sm:w-auto"
                  >
                    <Phone className="h-4 w-4" />
                    {provider.phone}
                  </a>
                ) : null}
              </div>
            ))
          )}
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default OtherTitleServicesPage;