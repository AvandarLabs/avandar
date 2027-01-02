import { hashKey } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { LiveMapViewerCanvas } from "./LiveMapViewerCanvas";
import { ReaderMapInteractionContext } from "./ReaderMapInteractionContext";
import { useReaderMapGrant } from "./useReaderMapGrant";
import type { User } from "$/models/User/User";
import type {
  MapViewerSource,
  ReaderLiveMapViewerResult,
} from "./MapViewer.types";
import type { ReaderMapInteraction } from "./ReaderMapInteractionContext";
import type { VirtualDatasetSnapshot } from "@/clients/qetl/QueryMediator/QueryMediator.types";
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

function _makeMapDrawing({
  configKey,
  grant,
  interaction,
  update,
}: Readonly<{
  configKey: string;
  grant: Extract<ReturnType<typeof useReaderMapGrant>, { kind: "ready" }>;
  interaction: ReaderMapInteraction;
  update: (changes: ReaderMapInteraction) => void;
}>): ReaderLiveMapViewerResult {
  return {
    kind: "ready",
    draw: (display) => {
      return (
        <ReaderMapInteractionContext.Provider
          key={configKey}
          value={{ interaction, update }}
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
  };
}

function useRememberedMapDrawing(grant: ReturnType<typeof useReaderMapGrant>) {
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
  const snapshot =
    grant.kind === "ready" ? grant.metadata.virtualDatasetSnapshot : undefined;
  // The popup holds row values from the old drawing. Camera and legend
  // choices remain valid when a nested source changes under the same map.
  if (
    snapshot &&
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
    if (!snapshot) {
      return;
    }
    setSaved((current) => {
      return {
        configKey,
        snapshot,
        interaction: { ...current?.interaction, ...changes },
      };
    });
  };
  return { configKey, saved, update };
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
  const { configKey, saved, update } = useRememberedMapDrawing(grant);
  if (grant.kind !== "ready") {
    return render(grant);
  }
  return render(
    _makeMapDrawing({
      configKey,
      grant,
      interaction: saved?.interaction ?? {},
      update,
    }),
  );
}
