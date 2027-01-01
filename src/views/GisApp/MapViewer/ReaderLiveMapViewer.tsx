import { getRouteApi } from "@tanstack/react-router";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { ReaderMapViewerAccess } from "@/views/GisApp/MapViewer/ReaderMapViewerAccess";
import type { User } from "$/models/User/User";
import type {
  MapViewerSource,
  ReaderLiveMapViewerResult,
} from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactNode } from "react";

const ROOT_ROUTE = getRouteApi("__root__");

type Props = {
  source: Extract<MapViewerSource, { type: "live" }>;
  render: (result: ReaderLiveMapViewerResult) => ReactNode;
};

/** Starts a live map access check for the reader's current permission scope. */
export function ReaderLiveMapViewer({
  source,
  render,
}: Readonly<Props>): ReactNode {
  const { user } = ROOT_ROUTE.useRouteContext();
  const userId = user?.id as User.Id | undefined;
  const [roles, , rolesQuery] = PermissionsClient.useGetMemberAppRoles({
    workspaceId: source.workspaceId,
    userId,
    // Observe changes from the workspace role query. The map and dataset
    // responses, which enforce their own permissions, decide access.
    useQueryOptions: { enabled: false },
  });
  if (!userId) {
    return render({ kind: "noAccess" });
  }
  if (rolesQuery.isFetching) {
    return render({ kind: "loading" });
  }
  const scope = JSON.stringify([
    userId,
    source.workspaceId,
    source.mapId,
    roles,
  ]);
  return (
    <ReaderMapViewerAccess
      key={scope}
      source={source}
      userId={userId}
      render={render}
    />
  );
}
