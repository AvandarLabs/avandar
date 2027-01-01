import { hashKey } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { LiveMapViewerCanvas } from "./LiveMapViewerCanvas";
import { ReaderMapInteractionContext } from "./ReaderMapInteractionContext";
import { useReaderMapGrant } from "./useReaderMapGrant";
import type { User } from "$/models/User/User";
import type { VirtualDatasetSnapshot } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { MapViewerSource, ReaderLiveMapViewerResult } from "./MapViewer.types";
import type { ReaderMapInteraction } from "./ReaderMapInteractionContext";
import type { ReactNode } from "react";

type Props = {
  source: Extract<MapViewerSource, { type: "live" }>;
  userId: User.Id;
  checkingRoles: boolean;
  render: (result: ReaderLiveMapViewerResult) => ReactNode;
};

function _hasSameSources({
  previous,
  current,
}: Readonly<{
  previous: VirtualDatasetSnapshot;
  current: VirtualDatasetSnapshot;
}>): boolean {
  return (
    previous === current ||
    (previous.datasetsById.size === current.datasetsById.size &&
      [...previous.datasetsById.keys()].every((id) => {
        return (
          current.datasetsById.has(id) &&
          previous.definitionsById.get(id)?.rawSql ===
            current.definitionsById.get(id)?.rawSql
        );
      }))
  );
}

/**
 * Authorizes ReaderLiveMapViewer's drawing and remembers its interactions
 * while the canvas and its layer queries are unmounted for a recheck.
 * ReaderLiveMapViewer keys this component by account, workspace, map and roles.
 */
export function ReaderMapViewerAccess({
  source,
  userId,
  checkingRoles,
  render,
}: Readonly<Props>): ReactNode {
  const grant = useReaderMapGrant({ source, userId, checkingRoles });
  const config = grant.kind === "ready" ? grant.avaMap.config : undefined;
  const configKey = useMemo(() => {
    return hashKey([config]);
  }, [config]);
  const [saved, setSaved] = useState<{
    configKey: string;
    snapshot: VirtualDatasetSnapshot;
    interaction: ReaderMapInteraction;
  }>();
  if (
    saved &&
    (grant.kind === "noAccess" || (config && configKey !== saved.configKey))
  ) {
    setSaved(undefined);
  }
  if (grant.kind !== "ready") {
    return render(grant);
  }
  const snapshot = grant.metadata.virtualDatasetSnapshot;
  // The popup holds row values from the old drawing. Camera and legend
  // choices remain valid when a nested source changes under the same map.
  if (
    saved?.interaction.popup &&
    saved.configKey === configKey &&
    !_hasSameSources({ previous: saved.snapshot, current: snapshot })
  ) {
    setSaved({
      configKey,
      snapshot,
      interaction: { ...saved.interaction, popup: undefined },
    });
  }
  const update = (changes: ReaderMapInteraction): void => {
    setSaved((current) => {
      return {
        configKey,
        snapshot,
        interaction: { ...current?.interaction, ...changes },
      };
    });
  };
  return render({
    kind: "ready",
    draw: (display) => {
      return (
        <ReaderMapInteractionContext.Provider
          key={configKey}
          value={{ interaction: saved?.interaction ?? {}, update }}
        >
          <LiveMapViewerCanvas
            avaMap={grant.avaMap}
            jitterSalt={grant.jitterSalt}
            metadata={grant.metadata}
            display={display}
          />
        </ReaderMapInteractionContext.Provider>
      );
    },
  });
}
