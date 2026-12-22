import Link from "next/link";
import "./legal.css";

export default function LegalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="legal">
      <header className="legal-header">
        <Link className="legal-logo" href="/">
          <img src="/logo-spacecraft.webp" alt="" width={26} height={26} />
          Space<span>Craft</span>
        </Link>
        <nav className="legal-nav">
          <Link href="/legal/terms">Terms</Link>
          <Link href="/legal/privacy">Privacy</Link>
          <Link href="/legal/license">License</Link>
        </nav>
      </header>
      <main className="legal-body">{children}</main>
      <footer className="legal-footer">
        <p>Space Craft © {new Date().getFullYear()}</p>
        <p>Built in Haiti · Shipping worldwide</p>
      </footer>
    </div>
  );
}
