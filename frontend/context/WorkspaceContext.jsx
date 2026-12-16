"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as workspaceService from "@/services/workspaceService";
import { PERSONAL_WORKSPACE_ID, ROLES, WORKSPACE_TYPES } from "@/models/constants";
import { PERSONAL_WORKSPACE } from "@/models/workspace";
import { useAuth } from "@/context/AuthContext";
import { hasPermission, isNavItemVisible } from "@/utils/permissions";

const WorkspaceContext = createContext(null);
const EMPTY_WORKSPACES = { personal: PERSONAL_WORKSPACE, owned: [], member: [] };

export function WorkspaceProvider({ children }) {
  const { user, savePreferences } = useAuth();
  const userId = user?.id ?? null;
  const lastWorkspaceRef = useRef(null);
  lastWorkspaceRef.current = user?.preferences?.lastWorkspaceId ?? PERSONAL_WORKSPACE_ID;

  const [workspaces, setWorkspaces] = useState(EMPTY_WORKSPACES);
  const [status, setStatus] = useState("idle");
  const [activeId, setActiveId] = useState(PERSONAL_WORKSPACE_ID);
  const [modal, setModal] = useState(null);
  const [devRoleOverride, setDevRoleOverride] = useState(null);

  useEffect(() => {
    if (!userId) {
      setWorkspaces(EMPTY_WORKSPACES);
      setActiveId(PERSONAL_WORKSPACE_ID);
      setModal(null);
      setDevRoleOverride(null);
      setStatus("idle");
      return undefined;
    }

    let cancelled = false;
    setStatus("loading");
    workspaceService
      .listWorkspaces()
      .then((data) => {
        if (cancelled) return;
        const ids = [...data.owned, ...data.member].map((item) => item.id);
        const restored = ids.includes(lastWorkspaceRef.current) ? lastWorkspaceRef.current : PERSONAL_WORKSPACE_ID;
        setWorkspaces(data);
        setActiveId(restored);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const organizations = useMemo(() => [...workspaces.owned, ...workspaces.member], [workspaces]);

  const activeWorkspace = useMemo(() => {
    if (activeId === PERSONAL_WORKSPACE_ID) return workspaces.personal;
    const found = organizations.find((item) => item.id === activeId) ?? workspaces.personal;
    if (found.type === WORKSPACE_TYPES.ORGANIZATION && devRoleOverride && Object.values(ROLES).includes(devRoleOverride)) {
      return { ...found, role: devRoleOverride };
    }
    return found;
  }, [activeId, organizations, workspaces.personal, devRoleOverride]);

  const refresh = useCallback(async () => {
    const data = await workspaceService.listWorkspaces();
    setWorkspaces(data);
    return data;
  }, []);

  const selectWorkspace = useCallback(
    (workspaceId) => {
      setActiveId(workspaceId);
      setDevRoleOverride(null);
      savePreferences({ lastWorkspaceId: workspaceId }).catch(() => {});
    },
    [savePreferences]
  );

  const createOrganization = useCallback(
    async (values) => {
      const workspace = await workspaceService.createOrganization(values);
      await refresh();
      selectWorkspace(workspace.id);
      return workspace;
    },
    [refresh, selectWorkspace]
  );

  const joinOrganization = useCallback(
    async (values) => {
      const result = await workspaceService.joinOrganization(values);
      await refresh();
      if (result.workspace) selectWorkspace(result.workspace.id);
      return result;
    },
    [refresh, selectWorkspace]
  );

  const deleteOrganization = useCallback(
    async (orgId) => {
      await workspaceService.deleteOrganization(orgId);
      await refresh();
      if (activeId === orgId) {
        selectWorkspace(PERSONAL_WORKSPACE_ID);
      }
    },
    [activeId, refresh, selectWorkspace]
  );

  const value = useMemo(
    () => ({
      status,
      workspaces,
      organizations,
      activeWorkspace,
      isPersonal: activeWorkspace.type === WORKSPACE_TYPES.PERSONAL,
      selectWorkspace,
      createOrganization,
      joinOrganization,
      deleteOrganization,
      refresh,
      modal,
      openCreateOrganization: () => setModal("create"),
      openJoinOrganization: () => setModal("join"),
      closeModal: () => setModal(null),
      devRoleOverride,
      setDevRoleOverride,
    }),
    [
      status,
      workspaces,
      organizations,
      activeWorkspace,
      selectWorkspace,
      createOrganization,
      joinOrganization,
      deleteOrganization,
      refresh,
      modal,
      devRoleOverride,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside <WorkspaceProvider>");
  return context;
}

export function usePermissions() {
  const { activeWorkspace } = useWorkspace();
  const { role, type } = activeWorkspace;

  return useMemo(
    () => ({
      role,
      workspaceType: type,
      can: (permission, context) => hasPermission(role, permission, context),
      isNavItemVisible: (itemId) => isNavItemVisible(itemId, { workspaceType: type, role }),
    }),
    [role, type]
  );
}
