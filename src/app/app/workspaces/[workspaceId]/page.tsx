import { WorkspaceRoute } from "@/components/workspace-route";

export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  return <WorkspaceRoute workspaceId={workspaceId} />;
}
