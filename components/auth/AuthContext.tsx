"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ActionCode, DomainCode } from "@prisma/client";

type PermissionMap = Partial<Record<DomainCode, ActionCode[]>>;

const AuthContext = createContext<{
  permissions: PermissionMap;
  can: (action: ActionCode, domain: DomainCode) => boolean;
}>({
  permissions: {},
  can: () => false,
});

export function AuthProvider({
  permissions,
  children,
}: {
  permissions: PermissionMap;
  children: ReactNode;
}) {
  const can = (action: ActionCode, domain: DomainCode) =>
    Boolean(permissions[domain]?.includes(action));
  return <AuthContext.Provider value={{ permissions, can }}>{children}</AuthContext.Provider>;
}

export function useCan() {
  return useContext(AuthContext).can;
}

export function Can({
  action,
  domain,
  children,
}: {
  action: ActionCode;
  domain: DomainCode;
  children: ReactNode;
}) {
  const allowed = useCan()(action, domain);
  if (!allowed) return null;
  return <>{children}</>;
}
