export const ROLES = ["OWNER", "ADMIN", "EDITOR", "VIEWER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_INFO: Record<Role, { label: string; description: string }> = {
  OWNER: { label: "Owner", description: "Full control, including billing and deleting the workspace." },
  ADMIN: { label: "Admin", description: "Manages members, settings, billing and every project." },
  EDITOR: { label: "Editor", description: "Creates and edits projects, models, materials and share links." },
  VIEWER: { label: "Viewer", description: "Opens projects and analytics. Cannot change anything." },
};

const MINIMUM_ROLE = {
  "project:read": "VIEWER",
  "analytics:read": "VIEWER",
  "project:create": "EDITOR",
  "project:edit": "EDITOR",
  "project:publish": "EDITOR",
  "share:manage": "EDITOR",
  "library:write": "EDITOR",
  "assistant:use": "EDITOR",
  "project:delete-any": "ADMIN",
  "project:read-all": "ADMIN",
  "members:manage": "ADMIN",
  "workspace:update": "ADMIN",
  "billing:manage": "ADMIN",
  "api-keys:manage": "ADMIN",
  "workspace:delete": "OWNER",
} as const satisfies Record<string, Role>;

export type Permission = keyof typeof MINIMUM_ROLE;

const rank = (role: Role) => ROLES.length - ROLES.indexOf(role);

export const can = (role: Role, permission: Permission) => rank(role) >= rank(MINIMUM_ROLE[permission]);

/** Admins manage everyone below them. Only the owner can change an admin. */
export const canManageRole = (actor: Role, target: Role) => can(actor, "members:manage") && rank(actor) > rank(target);

export const assignableRoles = (actor: Role): Role[] => ROLES.filter((role) => canManageRole(actor, role));
