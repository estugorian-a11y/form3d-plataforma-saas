import { Box, ChartNoAxesColumn, CreditCard, FolderClosed, House, Image, LayoutTemplate, LifeBuoy, Link2, Settings, Users, type LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

export const NAV: { label?: string; items: NavItem[] }[] = [
  {
    items: [
      { label: "Home", path: "", icon: House },
      { label: "Projects", path: "/projects", icon: FolderClosed },
    ],
  },
  {
    label: "Library",
    items: [
      { label: "Models", path: "/models", icon: Box },
      { label: "Assets", path: "/assets", icon: Image },
      { label: "Templates", path: "/templates", icon: LayoutTemplate },
    ],
  },
  {
    label: "Reach",
    items: [
      { label: "Shared", path: "/shared", icon: Link2 },
      { label: "Analytics", path: "/analytics", icon: ChartNoAxesColumn },
    ],
  },
  {
    label: "Workspace",
    items: [
      { label: "Team", path: "/team", icon: Users },
      { label: "Settings", path: "/settings", icon: Settings },
      { label: "Billing", path: "/settings/billing", icon: CreditCard },
      { label: "Help", path: "/help", icon: LifeBuoy },
    ],
  },
];

/** Billing lives under Settings but has its own entry, so the longest matching path wins. */
export function activePath(pathname: string, base: string): string {
  const matches = NAV.flatMap((group) => group.items.map((item) => item.path)).filter((path) => (path ? pathname.startsWith(base + path) : pathname === base));
  return matches.sort((a, b) => b.length - a.length)[0] ?? "";
}
