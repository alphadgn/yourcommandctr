import { Building2, Phone } from "lucide-react";
import { Link } from "react-router-dom";

import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { useTitleProviders } from "@/hooks/useTitleProviders";
import { formatBusinessAddress, formatPhoneHref } from "@/lib/titleServices";

const OtherTitleServicesPage = () => {
  const { titleProviders, loading } = useTitleProviders();

  const handleCall = (phone: string) => {
    window.location.assign(formatPhoneHref(phone));
  };

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />

        <div className="mb-6 space-y-3">
          <div>
            <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">Other Title Services</h1>
            <p className="text-sm text-muted-foreground">Browse registered title service companies in alphabetical order.</p>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            <Link
              to="/title-services"
              className="shrink-0 rounded-full bg-secondary px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Services
            </Link>
            <Link
              to="/title-services/providers"
              className="shrink-0 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              Other Title Services
            </Link>
          </div>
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
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary">
                        <Building2 className="h-5 w-5 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate font-heading text-lg font-bold text-foreground">{provider.name}</h2>
                        <p className="text-sm text-muted-foreground">{formatBusinessAddress(provider)}</p>
                      </div>
                    </div>
                  </div>

                  {provider.phone ? (
                    <button
                      type="button"
                      onClick={() => handleCall(provider.phone!)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 sm:w-auto"
                    >
                      <Phone className="h-4 w-4" />
                      Call Company
                    </button>
                  ) : null}
                </div>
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