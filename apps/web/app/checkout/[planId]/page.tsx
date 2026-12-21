import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getPlan } from "@/lib/plans";
import "../../dashboard/dashboard.css";
import "../../marketplace/marketplace.css";
import "../../billing/billing.css";
import CheckoutActions from "./checkout-actions";

export default async function CheckoutPage({
  params,
}: {
  params: Promise<{ planId: string }>;
}) {
  const { planId } = await params;
  const plan = getPlan(planId);
  if (!plan || plan.price <= 0) notFound();

  const session = await auth();
  if (!session?.user?.email) redirect("/signin");

  const providers = {
    stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    moncash: Boolean(
      process.env.MONCASH_CLIENT_ID && process.env.MONCASH_CLIENT_SECRET,
    ),
    natcash: Boolean(
      process.env.NATCASH_MERCHANT_ID && process.env.NATCASH_API_KEY,
    ),
    simulation: process.env.PAYMENT_SIMULATION === "1",
  };

  return (
    <main className="dash">
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link className="dash-logo" href="/">
            Space<span>Craft</span>
          </Link>
          <nav className="dash-nav">
            <Link className="btn btn-ghost btn-sm" href="/pricing">
              ← Pricing
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <div className="checkout-layout">
          <section className="checkout-card">
            <p className="eyebrow">Checkout</p>
            <h1>Choose payment</h1>
            <p className="auth-sub">
              Complete your {plan.name} subscription securely.
            </p>
            <CheckoutActions
              planId={plan.id}
              price={plan.price}
              providers={providers}
            />
            <p className="checkout-security">
              <span aria-hidden="true">◆</span>
              Secure billing · Cancel anytime
            </p>
          </section>

          <aside className="checkout-summary">
            <span className="checkout-summary-label">Your plan</span>
            <div className="checkout-summary-head">
              <div>
                <h2>{plan.name}</h2>
                <p>{plan.tagline}</p>
              </div>
              {plan.featured && <span className="checkout-popular">Popular</span>}
            </div>
            <div className="checkout-price">
              ${plan.price}
              <span>/month</span>
            </div>
            <ul className="checkout-features">
              {plan.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
            <div className="checkout-total">
              <span>Due today</span>
              <strong>${plan.price}.00</strong>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
