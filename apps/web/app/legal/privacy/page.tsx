import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy - Space Craft" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="legal-date">Last updated: December 22, 2026</p>
      <p className="legal-intro">
        This policy explains which data Space Craft collects, why, and the
        rights you have over it.
      </p>

      <section>
        <h2>1. Data we collect</h2>
        <ul>
          <li>
            <strong>Account:</strong> email address, display name, handle,
            biography, avatar and banner, preferences (language, theme, email
            notifications), sign-in methods (Google, magic link, password hash).
          </li>
          <li>
            <strong>Your work:</strong> projects, pages, templates you publish,
            uploaded images and published sites.
          </li>
          <li>
            <strong>Commercial data:</strong> purchases, licenses,
            subscriptions and payouts. Card details are handled by our payment
            providers - Space Craft never stores card numbers.
          </li>
          <li>
            <strong>Technical data:</strong> session cookie, security logs
            (rate limiting, admin audit trail).
          </li>
        </ul>
      </section>

      <section>
        <h2>2. Why we use it</h2>
        <ul>
          <li>To run your account, save your projects and publish your sites.</li>
          <li>To process purchases, licenses, subscriptions and creator payouts.</li>
          <li>To keep the platform secure (hashed passwords, hashed tokens, rate limiting).</li>
          <li>To send transactional emails (verification, password reset, receipts) when an email service is configured.</li>
        </ul>
      </section>

      <section>
        <h2>3. What we never do</h2>
        <ul>
          <li>We never store passwords in clear: only bcrypt hashes.</li>
          <li>We never store card numbers.</li>
          <li>We never sell your personal data.</li>
        </ul>
      </section>

      <section>
        <h2>4. Sharing</h2>
        <p>
          Data is shared only with the providers needed to run the service:
          hosting and database, payment providers (Stripe, MonCash, NatCash),
          email delivery (Resend) and Google for sign-in when you use it. Each
          provider processes only what is necessary.
        </p>
      </section>

      <section>
        <h2>5. Retention and deletion</h2>
        <p>
          Your data is kept while your account is active. You can delete your
          projects yourself, and you can request the deletion of your account
          and personal data at any time. Transaction records may be kept longer
          when the law requires it.
        </p>
      </section>

      <section>
        <h2>6. Your rights</h2>
        <p>
          You can access, correct, export or delete your data from your account
          settings, or by contacting{" "}
          <span className="legal-placeholder">[contact email]</span>. Depending
          on where you live (GDPR, CCPA…), you may also object to certain
          processing. We answer within the legal deadlines.
        </p>
      </section>

      <section>
        <h2>7. Security</h2>
        <p>
          Passwords are hashed with bcrypt, reset and verification tokens are
          stored hashed and single-use, attempts are rate limited, and admin
          actions are logged. No system is perfect: report any issue to{" "}
          <span className="legal-placeholder">[contact email]</span>.
        </p>
      </section>

      <section>
        <h2>8. Cookies</h2>
        <p>
          Space Craft uses a session cookie to keep you signed in. No
          advertising cookies are used.
        </p>
      </section>

      <section>
        <h2>9. Contact</h2>
        <p>
          Space Craft is operated by{" "}
          <span className="legal-placeholder">[company name, address]</span>.
          Questions: <span className="legal-placeholder">[contact email]</span>.
        </p>
      </section>
    </>
  );
}
