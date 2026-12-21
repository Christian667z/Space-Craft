import FaqAccordion from "./components/faq-accordion";
import PricingPlans from "./components/pricing-plans";
import StepsProgress from "./components/steps-progress";
import TemplateCard from "./components/template-card";
import Terminal from "./components/terminal";

const templates = [
  {
    name: "Restaurant Classic",
    category: "Restaurant",
    price: "$39",
    status: "Available now",
    available: true,
    mock: "mock-restaurant",
    tags: ["Menu", "WhatsApp", "Gallery"],
  },
  {
    name: "Church Light",
    category: "Church",
    price: "$29",
    status: "Coming soon",
    available: false,
    mock: "mock-church",
    tags: ["Sermons", "Events", "Contact"],
  },
  {
    name: "Portfolio Dev",
    category: "Portfolio",
    price: "$29",
    status: "Coming soon",
    available: false,
    mock: "mock-portfolio",
    tags: ["Projects", "About", "Contact"],
  },
];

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
    title: "Pay once, keep forever",
    text: "One-time price. Personal or commercial license. The files are yours, and they never expire.",
  },
];

const faqs = [
  {
    q: "Do I need to know how to code?",
    a: "No. You customize everything from the editor and download a ready-to-host site. Coding skills only help if you want to modify the code afterwards.",
  },
  {
    q: "Where can I host my site?",
    a: "Anywhere: Netlify, Cloudflare Pages, GitHub Pages, Vercel, OVH, cPanel... It is a static site (HTML, CSS, JS), so even the cheapest hosting works.",
  },
  {
    q: "What exactly do I get when I buy?",
    a: "A ZIP file with the complete site code, optimized assets, a README with step-by-step hosting guides, and your license file.",
  },
  {
    q: "Can I use the site for a client?",
    a: "Yes, with the Commercial license. Each generated site needs its own license.",
  },
  {
    q: "Can I resell the template itself?",
    a: "No. You own the site you build, but the template cannot be resold or redistributed as a template.",
  },
  {
    q: "Can I get a refund?",
    a: "The code is delivered instantly, so purchases are final - that is why every template has a live demo before you buy.",
  },
  {
    q: "Do I need an account to buy a template?",
    a: "No - you can customize and buy without one. But with an account (email or Google) your purchases are saved: you can re-download your files and manage your licenses anytime.",
  },
  {
    q: "How do I get my files again after purchase?",
    a: "Sign in with the same email you used at checkout (or with Google) and open your account page. Every purchase stays available there - you never lose your ZIP.",
  },
];

export default function Home() {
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
            <a href="/marketplace">Marketplace</a>
            <a href="/studio">Studio</a>
          </nav>
          <div className="header-actions">
            <a className="signin-link" href="/signin">
              Sign in
            </a>
            <a className="btn btn-primary btn-sm" href="#pricing">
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
                Pick a template, customize it live, pay once - and download the
                full HTML, CSS and JS. Host it anywhere, edit anything, no
                lock-in.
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
                No subscription · No vendor lock-in · Your files, forever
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
              <Terminal />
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
              <a className="btn btn-ghost btn-sm" href="/marketplace">
                Explore marketplace ↗
              </a>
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
                Pay once. <span className="hl">Keep forever.</span>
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
            <a className="btn btn-primary" href="#templates">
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
          </nav>
          <nav className="footer-col" aria-label="Legal">
            <h4>Legal</h4>
            <a href="#faq">License</a>
            <a href="#faq">Terms</a>
            <a href="#faq">Privacy</a>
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
