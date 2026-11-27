"use client";

import { useEffect, useState } from "react";

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

let cache: Promise<CurrentUser | null> | null = null;

/** Signed-in user (cached per page load). `canEdit` is false for view-only staff ("Other"). */
export function useCurrentUser() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  useEffect(() => {
    if (!cache) {
      cache = fetch("/api/auth/me")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => (j?.user as CurrentUser) ?? null)
        .catch(() => null);
    }
    cache.then(setUser);
  }, []);
  return {
    user,
    isSuperAdmin: user?.role === "SUPER_ADMIN",
    canEdit: !!user && user.role !== "OTHER",
  };
}
