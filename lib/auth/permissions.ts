import type { ActionCode, DomainCode } from "@prisma/client";
import { can } from "@/lib/rbac/engine";
import { ACTION_LABEL_HE, DOMAIN_LABEL_HE } from "@/lib/rbac/policy";
import type { AuthPrincipal } from "@/lib/rbac/types";

export type PermissionMap = Record<DomainCode, ActionCode[]>;

export function permissionsFor(principal: AuthPrincipal): PermissionMap {
  const domains = Object.keys(DOMAIN_LABEL_HE) as DomainCode[];
  const actions = Object.keys(ACTION_LABEL_HE) as ActionCode[];
  return Object.fromEntries(
    domains.map((domain) => [domain, actions.filter((action) => can(principal, action, domain))]),
  ) as PermissionMap;
}
