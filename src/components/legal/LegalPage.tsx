import type { ReactNode } from "react";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { LEGAL_UPDATED } from "@/lib/legal";

export const LegalPage = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="min-h-full flex flex-col">
    <div className="flex-1 p-4 md:p-6">
      <BackButton />
      <article className="mx-auto max-w-2xl space-y-6">
        <header className="text-center">
          <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">{title}</h1>
          <p className="mt-1 text-xs text-muted-foreground">Last updated {LEGAL_UPDATED}</p>
        </header>
        {children}
      </article>
    </div>
    <Footer />
  </div>
);

export const LegalSection = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-2 text-sm leading-relaxed text-muted-foreground [&_a]:text-primary [&_a]:underline [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
    <h2 className="font-heading text-lg font-bold text-foreground">{title}</h2>
    {children}
  </section>
);
