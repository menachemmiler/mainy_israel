export const CONTACT_ROLE_HE: Record<string, string> = {
  donor: "תורם",
  vendor: "ספק",
  staff: "צוות",
};

export function contactRoleLabel(role: string) {
  return CONTACT_ROLE_HE[role] ?? role;
}

export function contactRolesLabel(roles: { role: string }[]) {
  if (roles.length === 0) return "—";
  return roles.map((r) => contactRoleLabel(r.role)).join(", ");
}
