import { Link } from "@/lib/router-compat";
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { OPERATOR_NAME, SUPPORT_EMAIL } from "@/lib/legal";

const TermsPage = () => (
  <LegalPage title="Terms of Service">
    <LegalSection title="Agreement">
      <p>AutoHub is run by {OPERATOR_NAME}. By creating an account or using AutoHub you agree to these terms and the <Link to="/privacy">Privacy Policy</Link>.</p>
    </LegalSection>

    <LegalSection title="Accounts">
      <p>You must be 18 or older. Give accurate information, keep your password private, and tell us if someone else uses your account. Some features, such as hosting auctions, need approval.</p>
    </LegalSection>

    <LegalSection title="Rules for posting and behaviour">
      <p>There is no tolerance for objectionable content or abusive members. Do not post or stream:</p>
      <ul>
        <li>harassment, threats, hate speech or sexual content;</li>
        <li>scams, spam, false listings or fake reviews;</li>
        <li>anything illegal, or that you have no right to share.</li>
      </ul>
      <p>You can report a post or block its author from the menu beside it. We aim to review reports within 24 hours, and may remove content or end access for anyone who breaks these rules.</p>
    </LegalSection>

    <LegalSection title="Listings, auctions and bids">
      <p>Listings are provided by businesses and other sources and may change. AutoHub connects people and is not the seller of vehicles or services. Check a vehicle's condition, history and title yourself. Bid only if you intend to buy.</p>
    </LegalSection>

    <LegalSection title="Subscriptions">
      <p>The premium plan costs $29.99 per month, billed through Stripe, and renews each month until cancelled. You can cancel from your Profile. Deleting your account also cancels it.</p>
    </LegalSection>

    <LegalSection title="Ending your account">
      <p>You can <Link to="/delete-account">delete your account</Link> at any time. We may suspend or close accounts that break these terms.</p>
    </LegalSection>

    <LegalSection title="Disclaimers">
      <p>AutoHub is provided as it is, without warranties that it will be uninterrupted or error-free. As far as the law allows, {OPERATOR_NAME} is not liable for indirect losses or for dealings between members, buyers, sellers and businesses.</p>
    </LegalSection>

    <LegalSection title="Changes and contact">
      <p>We may update these terms and will change the date above. Contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
    </LegalSection>
  </LegalPage>
);

export default TermsPage;
