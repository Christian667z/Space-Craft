import Link from "next/link";
import type { AdminRole } from "@/lib/admin";

const LINKS: { href: string; label: string; permission: "read" | "moderate" | "finance" | "support" }[] = [
  { href: "/admin", label: "Overview", permission: "read" },
  { href: "/admin/users", label: "Users", permission: "read" },
  { href: "/admin/marketplace", label: "Marketplace", permission: "moderate" },
  { href: "/admin/transactions", label: "Transactions", permission: "read" },
  { href: "/admin/payouts", label: "Payouts", permission: "finance" },
  { href: "/admin/support", label: "Support", permission: "support" },
];

export function AdminNav({
  current,
  role,
}: {
  current: string;
  role: AdminRole;
}) {
  const allowed = LINKS.filter((link) => {
    if (link.permission === "read") return true;
    if (link.permission === "moderate") {
      return role === "super_admin" || role === "moderator";
    }
    if (link.permission === "support") {
      return (
        role === "super_admin" || role === "moderator" || role === "support"
      );
    }
    return role === "super_admin";
  });

  return (
    <nav className="admin-nav" aria-label="Admin">
      {allowed.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={`admin-nav-link${current === link.href ? " admin-nav-link-active" : ""}`}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
