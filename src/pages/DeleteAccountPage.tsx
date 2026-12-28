import { Link } from "@/lib/router-compat";
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { DeleteAccountCard } from "@/components/account/DeleteAccountCard";
import { useAuth } from "@/hooks/useAuth";
import { SUPPORT_EMAIL } from "@/lib/legal";

const DeleteAccountPage = () => {
  const { user, loading } = useAuth();

  return (
    <LegalPage title="Delete Your Account">
      <LegalSection title="How to delete your AutoHub account">
        <ul>
          <li>Sign in.</li>
          <li>Open Profile, or stay on this page.</li>
          <li>Choose Delete my account, enter your password and type DELETE.</li>
        </ul>
        <p>Your subscription is cancelled and your personal information removed. See the <Link to="/privacy">Privacy Policy</Link> for the few records we keep.</p>
        <p>Can't sign in? Email <a href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20account`}>{SUPPORT_EMAIL}</a> from the address on your account.</p>
      </LegalSection>

      {loading ? null : user ? (
        <DeleteAccountCard />
      ) : (
        <p className="text-center">
          <Link to="/auth" className="inline-flex min-h-11 items-center rounded-lg bg-gradient-primary px-4 text-sm font-semibold text-primary-foreground">Sign in to delete</Link>
        </p>
      )}
    </LegalPage>
  );
};

export default DeleteAccountPage;
