import type { Metadata } from "next";
import Link from "next/link";
import { PLANS } from "@/lib/plans";
import "../dashboard/dashboard.css";

export const metadata: Metadata = { title: "Pricing - Space Craft" };

export default function PricingPage() {
  return (
    <main className="dash">
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link className="dash-logo" href="/">
            Space<span>Craft</span>
          </Link>
          <nav className="dash-nav">
            <Link className="btn btn-ghost btn-sm" href="/marketplace">
              Marketplace
            </Link>
            <Link className="btn btn-ghost btn-sm" href="/dashboard">
              Dashboard
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <div className="mkt-head">
          <h1>Pricing</h1>
          <p>Pay monthly, cancel anytime. Marketplace purchases are separate.</p>
        </div>

        <section className="section-dark" style={{ padding: "48px 24px", borderRadius: "24px" }}>
          <div className="plans">
            {PLANS.map((plan) => (
              <article
                className={`plan${plan.featured ? " plan-featured" : ""}`}
                key={plan.id}
              >
                {plan.featured && <span className="plan-flag">Most popular</span>}
                <h3>{plan.name}</h3>
                <p className="plan-price">
                  ${plan.price}
                  <span>/{plan.period}</span>
                </p>
                <p className="plan-text">{plan.tagline}</p>
                <ul className="plan-features">
                  {plan.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
                {plan.price === 0 ? (
                  <Link className="btn btn-outline-light btn-block" href="/studio">
                    Start free
                  </Link>
                ) : (
                  <Link
                    className={`btn btn-block ${plan.featured ? "btn-accent" : "btn-outline-light"}`}
                    href={`/checkout/${plan.id}`}
                  >
                    Choose {plan.name}
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
