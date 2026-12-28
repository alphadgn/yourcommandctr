import { Link } from "@/lib/router-compat";
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { OPERATOR_NAME, SITE_HOST, SUPPORT_EMAIL } from "@/lib/legal";

const PrivacyPage = () => (
  <LegalPage title="Privacy Policy">
    <LegalSection title="Who we are">
      <p>{OPERATOR_NAME} runs AutoHub at {SITE_HOST}. Questions about your information: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
    </LegalSection>

    <LegalSection title="Information you give us">
      <ul>
        <li>Account details: email, password, name, account type, and any phone number or photo you add.</li>
        <li>Business listings: name, type, address, phone, opening hours and map location.</li>
        <li>What you post: messages, reviews, replies and reports, and who you have blocked.</li>
        <li>Auctions: listings, vehicle details including VIN, and bids.</li>
      </ul>
      <p>If you sign up without a name, your email address is used as your display name and appears with your posts.</p>
    </LegalSection>

    <LegalSection title="Bank verification and payments">
      <ul>
        <li>To verify funds for bidding, you connect your bank through <a href="https://plaid.com/legal/" target="_blank" rel="noopener noreferrer">Plaid</a>. We receive and store a connection key, a connection identifier and your available balance.</li>
        <li>Subscriptions are paid through <a href="https://stripe.com/privacy" target="_blank" rel="noopener noreferrer">Stripe</a>. We send Stripe your email address. You enter card details on Stripe's pages; we don't receive your card number.</li>
      </ul>
    </LegalSection>

    <LegalSection title="Location, camera and microphone">
      <ul>
        <li>If you allow location access, your browser's location is used on your device to show businesses within your search radius. We don't save it to your account.</li>
        <li>The camera and microphone are used only when you host an auction or speak in a voice channel. Audio and video are carried by <a href="https://livekit.io/legal/privacy-policy" target="_blank" rel="noopener noreferrer">LiveKit</a>. AutoHub does not record auctions or voice channels.</li>
      </ul>
    </LegalSection>

    <LegalSection title="Who can see what">
      <ul>
        <li>Business listings, including their address and phone, reviews and auctions are public.</li>
        <li>Channel messages are visible to signed-in members.</li>
        <li>Your personal phone number is not shown to other members.</li>
        <li>A bid can be linked to you by you and administrators. A dealer hosting the auction can see who placed the winning bid after it ends.</li>
        <li>Administrators can access account information and reported posts to run and moderate the service.</li>
      </ul>
    </LegalSection>

    <LegalSection title="Services that receive information">
      <ul>
        <li>Lovable provides hosting, sign-in, the database, file storage and account emails. See <a href="https://lovable.dev/privacy" target="_blank" rel="noopener noreferrer">Lovable's privacy policy</a>.</li>
        <li>Stripe, Plaid and LiveKit, as described above.</li>
        <li><a href="https://osmfoundation.org/wiki/Privacy_Policy" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> supplies map images, and receives business addresses when we look up their map position.</li>
        <li>Google Fonts supplies the app's lettering. See <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google's privacy policy</a>.</li>
        <li>If an auction host links an outside video stream, your browser loads it from that source.</li>
      </ul>
    </LegalSection>

    <LegalSection title="Visit statistics and cookies">
      <p>Lovable's analytics uses no cookies, stores nothing on your device, doesn't keep IP addresses and doesn't identify visitors. Lovable collects this data for us. <a href="https://lovable.dev/privacy" target="_blank" rel="noopener noreferrer">Lovable's privacy policy</a> explains how it handles it.</p>
      <p>It records the pages visited, where visitors came from, their country, browser, operating system and device type, how long they stay, how fast pages load, errors and clicks. Detailed data is kept for 90 days and daily summaries for a year.</p>
      <p>We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control signal. We count basic visit statistics for every visitor: pages visited, time on page, page speed and errors. This uses no cookies and doesn't identify you.</p>
      <p>Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.</p>
      <p>The app also saves your sign-in session and light or dark choice on your device.</p>
    </LegalSection>

    <LegalSection title="Keeping and deleting information">
      <p>We keep your information while your account is open. You can <Link to="/delete-account">delete your account</Link> at any time. That cancels your subscription and removes your profile, photo, business listings and their reviews, your messages and reviews, notifications and bank connection.</p>
      <p>We keep bids and finished auction records, safety reports, bidding-ban records and security logs, without your profile attached, and a list of email addresses that asked not to receive mail. Payment records held by Stripe are not erased by deleting your account.</p>
    </LegalSection>

    <LegalSection title="Your choices and age limit">
      <p>You can edit your profile, delete your posts and listings, and block other members. To ask for a copy or correction of your information, email us.</p>
      <p>AutoHub is for people aged 18 and over.</p>
    </LegalSection>

    <LegalSection title="Changes">
      <p>If this policy changes, we update the date above.</p>
    </LegalSection>
  </LegalPage>
);

export default PrivacyPage;
