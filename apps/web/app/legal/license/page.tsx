import type { Metadata } from "next";

export const metadata: Metadata = { title: "License - Space Craft" };

export default function LicensePage() {
  return (
    <>
      <h1>Template License</h1>
      <p className="legal-date">Last updated: December 22, 2026</p>
      <p className="legal-intro">
        Every template purchased on Space Craft comes with a license. Here is
        what each one allows.
      </p>

      <section>
        <h2>Personal license</h2>
        <ul>
          <li>Use on one website you own or operate.</li>
          <li>Modify the code freely for that website.</li>
          <li>No resale or redistribution of the template.</li>
          <li>No use to build websites for third parties.</li>
        </ul>
      </section>

      <section>
        <h2>Commercial license</h2>
        <ul>
          <li>Everything in the personal license.</li>
          <li>Use for client projects - one generated site per license.</li>
          <li>
            You can hand the finished site to your client, but not the template
            itself.
          </li>
          <li>No resale, sublicensing or redistribution as a template.</li>
        </ul>
      </section>

      <section>
        <h2>What you own</h2>
        <p>
          You own the website you generate from a template: its HTML, CSS, JS
          and your content. Space Craft keeps the ownership of the template
          source and of the studio that produced it.
        </p>
      </section>

      <section>
        <h2>Third-party assets</h2>
        <p>
          Fonts, images and icons added to a template remain subject to their
          own licenses. Check them before commercial use.
        </p>
      </section>

      <section>
        <h2>Updates, refunds and warranty</h2>
        <p>
          Templates are delivered instantly and sold as is, without warranty;
          purchases are final. Each license file is included in the ZIP you
          download. For any licensing question, contact{" "}
          <span className="legal-placeholder">[contact email]</span>.
        </p>
      </section>
    </>
  );
}
