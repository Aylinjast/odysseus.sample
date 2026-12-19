"use client";

import { useParams } from "next/navigation";
import TeamWorkspaceView from "@/components/TeamWorkspaceView";

// Standalone team route directly under an organization (/organizations/teams/[teamId]).
export default function StandaloneTeamPage() {
  const params = useParams();
  const teamId = params?.teamId ? decodeURIComponent(String(params.teamId)) : "";

  return <TeamWorkspaceView deptId={null} teamId={teamId} />;
}
