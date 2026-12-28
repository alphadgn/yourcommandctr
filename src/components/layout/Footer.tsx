import { Link } from "@/lib/router-compat";
import { SUPPORT_EMAIL } from "@/lib/legal";

const link = "inline-flex min-h-11 items-center px-2 hover:text-foreground hover:underline";

const Footer = () => (
  <footer className="border-t border-border bg-background px-4 py-4 text-center">
    <nav aria-label="Legal and support" className="flex flex-wrap items-center justify-center gap-x-2 text-xs text-muted-foreground">
      <Link to="/privacy" className={link}>Privacy Policy</Link>
      <Link to="/terms" className={link}>Terms of Service</Link>
      <Link to="/delete-account" className={link}>Delete Account</Link>
      <a href={`mailto:${SUPPORT_EMAIL}`} className={link}>Contact Support</a>
    </nav>
    <p className="text-xs text-muted-foreground">
      © 2027 Your Automotive Command Center. All rights reserved.
    </p>
  </footer>
);

export default Footer;
