"use client";

import { AuthGate } from "@/components/auth-gate";
import { WorkspaceView } from "@/components/workspace-view";

export function WorkspaceRoute({ workspaceId }: { workspaceId: string }) {
  return (
    <AuthGate>
      {({ session, onSignOut }) => (
        <WorkspaceView
          workspaceId={workspaceId}
          session={session}
          onSignOut={onSignOut}
        />
      )}
    </AuthGate>
  );
}
