import Link from "next/link";
import { createTemplateProject, exportPageToHtml } from "@spacecraft/components";
import { auth } from "@/auth";
import { getProfile } from "@/lib/profiles";
import FaqAccordion from "./components/faq-accordion";
import PricingPlans from "./components/pricing-plans";
import StepsProgress from "./components/steps-progress";
import StudioMockup from "./components/studio-mockup";
import TemplateCard from "./components/template-card";

// Aperçus réels générés depuis les templates du studio (plus de blocs factices).
const TEMPLATE_SOURCES = [
  {
    source: "restaurant",
    name: "Restaurant Classic",
    category: "Restaurant",
    price: "$39",
    tags: ["Menu", "WhatsApp", "Ordering"],
  },
  {
    source: "showcase",
    name: "Agency Showcase",
    category: "Agency",
    price: "$19",
    tags: ["Services", "Team", "Contact"],
  },
  {
    source: "portfolio",
    name: "Developer Portfolio",
    category: "Portfolio",
    price: "$29",
    tags: ["Projects", "Gallery", "Contact"],
  },
] as const;

const templates = TEMPLATE_SOURCES.map((item) => {
  const project = createTemplateProject(item.source);
  return {
    name: item.name,
    category: item.category,
    price: item.price,
    available: true,
    tags: [...item.tags],
    previewHtml: project
      ? exportPageToHtml(project, project.pages[0].id)
      : undefined,
  };
});

const features = [
  {
    n: "01",
    title: "Customize live",
    text: "Change texts, colors, images and sections with a live preview. No code needed, no page reload.",
  },
  {
    n: "02",
    title: "Real code, not a plugin",
    text: "You get clean HTML, CSS and JS. No builder runtime, no hidden dependency, no monthly fee.",
  },
  {
    n: "03",
    title: "Deploy anywhere",
    text: "Netlify, Cloudflare Pages, GitHub Pages, cPanel - a static site runs everywhere, fast and cheap.",
  },
  {
    n: "04",
    title: "Cancel anytime, keep the code",
    text: "Plans are monthly and scale with you - but every site you export is yours forever, subscription or not.",
  },
];

const faqs = [
  {
    q: "How do I sign in?",
    a: "With your email and password, with Google, or with a magic link sent to your email. Accounts created with a password must confirm their email address first - publishing and purchases require a verified email.",
  },
  {
    q: "Do I need to know how to code?",
    a: "No. You build and customize everything in the visual studio, then export a ready-to-host site. Developers can still edit the clean HTML, CSS and JS afterwards.",
  },
  {
    q: "What can I build in the studio?",
    a: "Any static website: restaurant, portfolio, agency, SaaS, blog, school, real estate, event... Start from a template or a ready-made section (hero, services, pricing, FAQ, testimonials, contact), then edit texts, colors, layout, animations and responsive behavior element by element.",
  },
  {
    q: "Where can I host my site?",
    a: "Anywhere: Netlify, Cloudflare Pages, GitHub Pages, Vercel, OVH, cPanel... It is a static site (HTML, CSS, JS), so even the cheapest hosting works.",
  },
  {
    q: "What exactly do I get when I buy?",
    a: "A ZIP with the complete code of every page, optimized assets, a README with hosting guides, and your license file.",
  },
  {
    q: "Who owns the sites I build?",
    a: "You do: the generated code is yours. The template source itself stays Space Craft's and cannot be resold as a template. Client work requires the Commercial license - one site per license.",
  },
  {
    q: "Can I sell my own templates?",
    a: "Yes. Submit a project from your Creator Studio - after review it appears in the marketplace. Creators keep 80% of each sale (Space Craft takes 20%), and earnings can be paid out once the minimum is reached.",
  },
  {
    q: "What do the plans include?",
    a: "Free lets you explore with one project and Space Craft branding. Personal, Commercial and Agency unlock more projects, code export, custom branding and team seats - see the pricing section for the details.",
  },
  {
    q: "Can I work with a team?",
    a: "Yes: create a workspace, invite collaborators by email and manage their roles. Members can read shared projects; editing, moving or deleting them requires the workspace owner or an admin.",
  },
  {
    q: "Do I need an account to buy a template?",
    a: "Yes - purchases, downloads and licenses are tied to your account. Signing up is free and takes seconds, and you can re-download your files anytime.",
  },
  {
    q: "How do I get my files again after purchase?",
    a: "Sign in and open your account page: every purchase stays available there with its license - you never lose your ZIP.",
  },
  {
    q: "Can I get a refund?",
    a: "The code is delivered instantly, so purchases are final - that is why every template has a live preview before you buy.",
  },
  {
    q: "What happens to my data?",
    a: "Your account, projects and purchases are stored to run the service; passwords are hashed and never stored in clear. See the Privacy Policy for what is collected and how to request deletion.",
  },
];

export default async function Home() {
  const session = await auth();
  const owner = session?.user?.email ?? null;
  const profile = owner ? await getProfile(owner) : undefined;
  const name =
    profile?.displayName ||
    session?.user?.name ||
    owner?.split("@")[0] ||
    "";
  const initials = name.slice(0, 2).toUpperCase();

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <a className="logo" href="#top" aria-label="Space Craft home">
            <img
              className="logo-mark"
              src="/logo-spacecraft.webp"
              alt=""
              width={34}
              height={34}
            />
            <span className="logo-word">
              Space<span>Craft</span>
            </span>
          </a>
          <nav className="nav" aria-label="Main">
            <a href="#templates">Templates</a>
            <a href="#features">Features</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
            <Link href="/marketplace">Marketplace</Link>
            <a href="/studio">Studio</a>
            <Link href="/support">Support</Link>
          </nav>
          <div className="header-actions">
            {owner ? (
              <Link
                className="header-user"
                href="/dashboard"
                title={`${name} - open your dashboard`}
                aria-label={`${name} - open your dashboard`}
              >
                {profile?.avatarUrl ? (
                  <img className="header-avatar" src={profile.avatarUrl} alt="" />
                ) : (
                  <span className="header-avatar header-avatar-fallback">
                    {initials}
                  </span>
                )}
              </Link>
            ) : (
              <a className="signin-link" href="/signin">
                Sign in
              </a>
            )}
            <a className="btn btn-primary btn-sm" href="/studio">
              Start crafting
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        {/* ---------- Hero ---------- */}
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <p className="badge">
                <span className="badge-dot" /> Static sites · Real code
              </p>
              <h1>
                Craft your space.
                <br />
                <span className="hl">Own your code.</span>
              </h1>
              <p className="lede">
                Pick a template, customize it live, and download the full
                HTML, CSS and JS. Host it anywhere, edit anything, no lock-in.
              </p>
              <div className="hero-actions">
                <a className="btn btn-primary" href="#templates">
                  Browse templates
                </a>
                <a className="btn btn-ghost" href="#how">
                  How it works
                </a>
              </div>
              <p className="hero-note">
                No vendor lock-in · Your files, forever
              </p>
              <div className="hero-proof" aria-label="Platform benefits">
                <div>
                  <strong>100%</strong>
                  <span>Real code</span>
                </div>
                <div>
                  <strong>3 steps</strong>
                  <span>From idea to launch</span>
                </div>
                <div>
                  <strong>Own</strong>
                  <span>Every file</span>
                </div>
              </div>
            </div>

            <div className="hero-visual">
              <StudioMockup />
              <div className="float-card float-card-1">
                <span className="float-icon">⚡</span>
                <div>
                  <strong>Static &amp; fast</strong>
                  <span>Lighthouse 95+</span>
                </div>
              </div>
              <div className="float-card float-card-2">
                <span className="float-icon float-icon-yellow">🔓</span>
                <div>
                  <strong>No lock-in</strong>
                  <span>Your code, your rules</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Marquee ---------- */}
        <div className="marquee" aria-hidden="true">
          <div className="marquee-track">
            {[0, 1].map((copy) => (
              <div className="marquee-group" key={copy}>
                {[
                  "HTML",
                  "CSS",
                  "JS",
                  "ZERO LOCK-IN",
                  "ONE-TIME PRICE",
                  "DEPLOY ANYWHERE",
                  "YOUR CODE, YOUR RULES",
                ].map((item) => (
                  <span className="marquee-item" key={`${copy}-${item}`}>
                    {item}
                    <b className="marquee-dot">·</b>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* ---------- Templates ---------- */}
        <section id="templates" className="section">
          <div className="container">
            <div className="section-head" data-reveal>
              <div>
                <p className="eyebrow">Templates</p>
                <h2>
                  Start with a craft,
                  <br />
                  make it <span className="hl">yours</span>.
                </h2>
              </div>
              <Link className="btn btn-ghost btn-sm" href="/marketplace">
                Explore marketplace ↗
              </Link>
            </div>
            <div className="templates-grid">
              {templates.map((template) => (
                <TemplateCard key={template.name} template={template} />
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Features ---------- */}
        <section id="features" className="section section-surface">
          <div className="container">
            <div className="section-head" data-reveal>
              <p className="eyebrow">Why Space Craft</p>
              <h2>
                Built for makers who want to <span className="hl">own</span>{" "}
                their work.
              </h2>
            </div>
            <div className="features-grid">
              {features.map((feature) => (
                <article className="feature" key={feature.n} data-reveal>
                  <span className="feature-n">{feature.n}</span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- How it works ---------- */}
        <section id="how" className="section">
          <div className="container">
            <div className="section-head" data-reveal>
              <p className="eyebrow">How it works</p>
              <h2>Three steps to launch.</h2>
            </div>
            <StepsProgress />
          </div>
        </section>

        {/* ---------- Pricing ---------- */}
        <section id="pricing" className="section section-dark">
          <div className="container">
            <div className="section-head section-head-invert" data-reveal>
              <p className="eyebrow">Pricing</p>
              <h2>
                Simple pricing. <span className="hl">Scale as you ship.</span>
              </h2>
            </div>
            <PricingPlans />
          </div>
        </section>

        {/* ---------- FAQ ---------- */}
        <section id="faq" className="section">
          <div className="container container-narrow">
            <div className="section-head" data-reveal>
              <p className="eyebrow">FAQ</p>
              <h2>Good questions.</h2>
            </div>
            <div data-reveal>
              <FaqAccordion items={faqs} />
            </div>
          </div>
        </section>

        {/* ---------- CTA ---------- */}
        <section className="cta-band">
          <div className="container cta-inner" data-reveal>
            <h2>
              Ready to launch <span className="hl">your space</span>?
            </h2>
            <a className="btn btn-primary" href="/studio">
              Start crafting
            </a>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div className="footer-brand">
            <span className="logo-word logo-word-light">
              Space<span>Craft</span>
            </span>
            <p>Craft your space. Own your code.</p>
            <p className="footer-made">Built in Haiti · Shipping worldwide</p>
          </div>
          <nav className="footer-col" aria-label="Product">
            <h4>Product</h4>
            <a href="#templates">Templates</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
          </nav>
          <nav className="footer-col" aria-label="Company">
            <h4>Company</h4>
            <a href="https://github.com/Christian667z" target="_blank" rel="noopener">
              GitHub
            </a>
            <a href="#top">Contact</a>
            <Link href="/support">Support</Link>
          </nav>
          <nav className="footer-col" aria-label="Legal">
            <h4>Legal</h4>
            <a href="/legal/license">License</a>
            <a href="/legal/terms">Terms</a>
            <a href="/legal/privacy">Privacy</a>
          </nav>
        </div>
        <div className="container footer-bottom">
          <p>© {new Date().getFullYear()} Space Craft. All rights reserved.</p>
          <p className="footer-code">HTML · CSS · JS · no lock-in</p>
        </div>
      </footer>
    </>
  );
}
