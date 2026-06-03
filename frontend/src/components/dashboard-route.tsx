"use client";

import { AuthGate } from "@/components/auth-gate";
import { Dashboard } from "@/components/dashboard";

export function DashboardRoute() {
  return (
    <AuthGate>
      {(props) => <Dashboard {...props} />}
    </AuthGate>
  );
}
