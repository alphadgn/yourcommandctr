type ClickLikeEvent = {
  preventDefault: () => void;
  stopPropagation: () => void;
};

// Universal directions link: installed maps apps can handle it, with a web fallback.
export const formatDirectionsHref = (address: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address.trim())}`;

export const formatPhoneHref = (phone: string) => {
  const normalized = phone.replace(/[^\d+]/g, "");

  if (normalized.startsWith("+")) {
    return `tel:${normalized}`;
  }

  if (normalized.length === 11 && normalized.startsWith("1")) {
    return `tel:+${normalized}`;
  }

  if (normalized.length === 10) {
    return `tel:+1${normalized}`;
  }

  return `tel:${normalized || phone}`;
};

export const formatMailtoHref = (email: string, options?: { subject?: string; body?: string }) => {
  const params = new URLSearchParams();

  if (options?.subject) {
    params.set("subject", options.subject);
  }

  if (options?.body) {
    params.set("body", options.body);
  }

  const query = params.toString();
  return `mailto:${email}${query ? `?${query}` : ""}`;
};

export const openExternalProtocol = (href: string) => {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.target = "_top";
  anchor.rel = "noopener noreferrer";
  anchor.style.position = "absolute";
  anchor.style.left = "-9999px";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => {
    if (document.visibilityState === "hidden") {
      return;
    }

    try {
      window.location.href = href;
    } catch {
      // noop
    }
  }, 250);
};

export const handleExternalProtocolClick = (event: ClickLikeEvent, href: string) => {
  event.preventDefault();
  event.stopPropagation();
  openExternalProtocol(href);
};