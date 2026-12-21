/**
 * Catalogue des plans - constantes partagées serveur/client.
 * Aucun import de code serveur ici.
 */
export type PlanId = "free" | "personal" | "commercial" | "agency";

export type Plan = {
  id: PlanId;
  name: string;
  price: number;
  period: "month";
  tagline: string;
  features: string[];
  featured?: boolean;
};

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    price: 0,
    period: "month",
    tagline: "Discover Space Craft.",
    features: [
      "1 project",
      "Visual editor",
      "Free templates",
      "Space Craft subdomain with branding",
    ],
  },
  {
    id: "personal",
    name: "Personal",
    price: 39,
    period: "month",
    tagline: "For individuals and small businesses.",
    features: [
      "5 projects",
      "Advanced customization",
      "HTML/CSS/JS export",
      "Custom domain",
      "Personal license",
    ],
  },
  {
    id: "commercial",
    name: "Commercial",
    price: 99,
    period: "month",
    tagline: "For freelancers.",
    features: [
      "Everything in Personal",
      "Client creation license",
      "Multiple projects",
      "Component reuse",
      "Extended commercial rights",
    ],
    featured: true,
  },
  {
    id: "agency",
    name: "Agency",
    price: 200,
    period: "month",
    tagline: "For agencies.",
    features: [
      "Everything in Commercial",
      "Unlimited projects (fair use)",
      "Team & collaborators",
      "Client management",
      "Priority support",
    ],
  },
];

export function getPlan(id: string): Plan | undefined {
  return PLANS.find((plan) => plan.id === id);
}

/** Limites appliquées côté serveur pour chaque plan. */
export type PlanLimits = {
  /** Nombre de projets. */
  projects: number;
  /** Export du code HTML/CSS/JS. */
  exportCode: boolean;
  /** Domaine personnalisé. */
  customDomain: boolean;
  /** Bandeau "Made with Space Craft" sur les sites publiés. */
  branding: boolean;
  /** Sièges dans une organisation. */
  teamSeats: number;
};

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  free: {
    projects: 1,
    exportCode: false,
    customDomain: false,
    branding: true,
    teamSeats: 1,
  },
  personal: {
    projects: 5,
    exportCode: true,
    customDomain: true,
    branding: false,
    teamSeats: 1,
  },
  commercial: {
    projects: 20,
    exportCode: true,
    customDomain: true,
    branding: false,
    teamSeats: 1,
  },
  agency: {
    projects: Number.POSITIVE_INFINITY,
    exportCode: true,
    customDomain: true,
    branding: false,
    teamSeats: 5,
  },
};

export function limitsFor(planId: string | undefined): PlanLimits {
  return PLAN_LIMITS[(planId as PlanId) ?? "free"] ?? PLAN_LIMITS.free;
}
