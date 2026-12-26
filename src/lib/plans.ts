export const PLAN_IDS = ["FREE", "PRO", "BUSINESS", "ENTERPRISE"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

const MB = 1024 ** 2;
const GB = 1024 ** 3;

export interface Plan {
  id: PlanId;
  name: string;
  audience: string;
  /** Monthly price in US dollars per workspace. Null means agreed by contract. */
  price: number | null;
  limits: {
    projects: number;
    members: number;
    storage: number;
    uploadSize: number;
    embeds: boolean;
    api: boolean;
    restrictedProjects: boolean;
  };
  features: string[];
}

/** The single source for pricing pages, limits enforced on the server, and Stripe price mapping. */
export const PLANS: Record<PlanId, Plan> = {
  FREE: {
    id: "FREE",
    name: "Free",
    audience: "For trying FORM3D with a real product",
    price: 0,
    limits: { projects: 3, members: 2, storage: 500 * MB, uploadSize: 50 * MB, embeds: false, api: false, restrictedProjects: false },
    features: ["3 projects", "2 members", "500 MB storage", "Private and public links"],
  },
  PRO: {
    id: "PRO",
    name: "Pro",
    audience: "For small teams selling online",
    price: 49,
    limits: { projects: 50, members: 5, storage: 20 * GB, uploadSize: 100 * MB, embeds: true, api: false, restrictedProjects: false },
    features: ["50 projects", "5 members", "20 GB storage", "Website embeds with domain control", "Analytics by project"],
  },
  BUSINESS: {
    id: "BUSINESS",
    name: "Business",
    audience: "For catalogues managed by several teams",
    price: 199,
    limits: { projects: 1000, members: 25, storage: 200 * GB, uploadSize: 250 * MB, embeds: true, api: true, restrictedProjects: true },
    features: ["1,000 projects", "25 members", "200 GB storage", "REST API and API keys", "Restricted projects"],
  },
  ENTERPRISE: {
    id: "ENTERPRISE",
    name: "Enterprise",
    audience: "For company-wide rollouts",
    price: null,
    limits: { projects: Infinity, members: Infinity, storage: 2048 * GB, uploadSize: 500 * MB, embeds: true, api: true, restrictedProjects: true },
    features: ["Unlimited projects and members", "2 TB storage", "Everything in Business", "Volume pricing by contract"],
  },
};

export const ACTIVE_STATUSES = ["active", "trialing", "past_due"];
