"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/account", label: "Account settings" },
  { href: "/billing", label: "Billing & plan" },
  { href: "/team", label: "Team & workspaces" },
  { href: "/admin", label: "Admin", adminOnly: true },
];

/** Navigation latérale avec onglet actif clairement indiqué. */
export default function WorkspaceSideLinks({ admin }: { admin: boolean }) {
  const pathname = usePathname();
  return (
    <nav className="workspace-side-links" aria-label="Workspace">
      {LINKS.filter((link) => !link.adminOnly || admin).map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={active ? "workspace-side-link-active" : undefined}
            aria-current={active ? "page" : undefined}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
