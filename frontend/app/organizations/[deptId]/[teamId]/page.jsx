"use client";

import { useParams } from "next/navigation";
import TeamWorkspaceView from "@/components/TeamWorkspaceView";

// Team route nested under a department (/organizations/[deptId]/[teamId]).
export default function DepartmentTeamPage() {
  const params = useParams();
  const deptId = params?.deptId ? decodeURIComponent(String(params.deptId)) : null;
  const teamId = params?.teamId ? decodeURIComponent(String(params.teamId)) : "";

  return <TeamWorkspaceView deptId={deptId} teamId={teamId} />;
}
