"use client";

import { MotionConfig } from "motion/react";
import { createContext, useContext, type ReactNode } from "react";
import { ConfirmProvider, ToastProvider } from "./overlay";
import type { AdminUser, Permission } from "./types";

const UserCtx = createContext<AdminUser | null>(null);

export function useAdminUser(): AdminUser {
  const u = useContext(UserCtx);
  if (!u) throw new Error("useAdminUser outside AdminProviders");
  return u;
}

/** `can("content.publish")` for hiding/disabling actions. The server enforces permissions regardless. */
export function useCan() {
  const u = useContext(UserCtx);
  return (p: Permission) => !!u && u.permissions.includes(p);
}

export function AdminProviders({ user, children }: { user: AdminUser | null; children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <UserCtx.Provider value={user}>
        <ToastProvider>
          <ConfirmProvider>{children}</ConfirmProvider>
        </ToastProvider>
      </UserCtx.Provider>
    </MotionConfig>
  );
}
