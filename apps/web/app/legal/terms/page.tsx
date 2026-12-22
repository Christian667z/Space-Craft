import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Service - Space Craft" };

export default function TermsPage() {
  return (
    <>
      <h1>Terms of Service</h1>
      <p className="legal-date">Last updated: December 22, 2026</p>
      <p className="legal-intro">
        These terms govern the use of Space Craft, a website creation platform
        (studio, marketplace, templates and publishing). By creating an account
        or using the service, you accept them.
      </p>

      <section>
        <h2>1. Accounts</h2>
        <p>
          You can sign in with an email and password, with Google, or with a
          magic link. You are responsible for the security of your account and
          must provide accurate information. Accounts created with a password
          must confirm their email address; publishing, subscriptions and
          purchases require a verified email.
        </p>
      </section>

      <section>
        <h2>2. Your content</h2>
        <p>
          You keep ownership of the sites you create and the content you
          upload. You grant Space Craft the technical permission needed to
          store, process and display that content in order to run the service.
          You must have the rights on everything you upload (texts, images,
          fonts, templates).
        </p>
      </section>

      <section>
        <h2>3. Templates, licenses and marketplace</h2>
        <p>
          Templates are licensed, not sold: one site per license. The generated
          site code belongs to the buyer; the template source remains Space
          Craft&apos;s and cannot be resold or redistributed as a template.
          Commercial licenses are required to build sites for clients.
        </p>
        <p>
          Creators can submit templates through the Creator Studio. Each
          submission is reviewed before publication. Creators keep 80% of each
          sale (Space Craft keeps 20%), before payment provider fees, and can
          request payouts once the minimum threshold is reached, subject to
          identity verification.
        </p>
      </section>

      <section>
        <h2>4. Plans and payments</h2>
        <p>
          Paid plans are billed monthly through our payment providers (card,
          MonCash, NatCash where available). You can cancel at any time; access
          continues until the end of the paid period. Prices are shown in USD.
        </p>
        <p>
          Digital products are delivered instantly, so purchases are final.
          Every template can be previewed for free before buying. Refund
          requests for a technical defect are reviewed case by case.
        </p>
      </section>

      <section>
        <h2>5. Acceptable use</h2>
        <ul>
          <li>Do not publish illegal, harmful, hateful or deceptive content.</li>
          <li>Do not attempt to break, overload or bypass the platform.</li>
          <li>Do not upload templates you do not own.</li>
          <li>Do not resell templates obtained from the marketplace.</li>
        </ul>
      </section>

      <section>
        <h2>6. Availability and changes</h2>
        <p>
          We work to keep the service available and may improve or change
          features. We can suspend an account that violates these terms. You
          can delete your projects at any time, and request the deletion of
          your account and data.
        </p>
      </section>

      <section>
        <h2>7. Liability</h2>
        <p>
          The service is provided &quot;as is&quot;. To the extent permitted by
          law, Space Craft is not liable for indirect damages or for the
          content published on sites created by users. Nothing here limits
          rights that consumer law gives you.
        </p>
      </section>

      <section>
        <h2>8. Contact</h2>
        <p>
          For any question about these terms:{" "}
          <span className="legal-placeholder">[contact email]</span>. Space
          Craft is operated by{" "}
          <span className="legal-placeholder">[company name, address]</span>.
        </p>
      </section>
    </>
  );
}
