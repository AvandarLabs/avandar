import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { useEffect, useState } from "react";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { ReactNode } from "react";

type MapBlock = Extract<AgentDashboardBlockData["block"], { kind: "Map" }>;

type Props = { block: MapBlock };

type PreviewState =
  | { status: "loading"; key: string }
  | { status: "ready"; key: string; name: string }
  | { status: "unavailable"; key: string }
  | { status: "network_error"; key: string };

function useChatMapPreview(mapId: string): PreviewState | undefined {
  const workspace = useCurrentWorkspace();
  const userId = useCurrentUser()?.id;
  const lookupKey = `${userId ?? ""}:${workspace.id}:${mapId}`;
  const [state, setState] = useState<PreviewState>({
    status: "loading",
    key: "",
  });

  useEffect(() => {
    let isActive = true;
    if (!userId) {
      setState({ status: "unavailable", key: lookupKey });
      return () => {
        isActive = false;
      };
    }
    void readChatMap({ workspaceId: workspace.id, mapId }).then((result) => {
      if (!isActive) {
        return;
      }
      if (result.kind === "ready") {
        setState({ status: "ready", key: lookupKey, name: result.map.name });
        return;
      }
      setState({
        status:
          result.kind === "network_error" ? "network_error" : "unavailable",
        key: lookupKey,
      });
    });
    return () => {
      isActive = false;
    };
  }, [userId, workspace.id, mapId, lookupKey]);

  return state.key === lookupKey ? state : undefined;
}

/**
 * Preview of a saved Map block inside a dashboard confirmation card. Reads
 * the map's name fresh via `readChatMap` scoped to the active user and
 * workspace so stale or spoofed names never appear.
 */
export function AgentDashboardMapPreview({ block }: Props): ReactNode {
  const { t } = useLingui();
  const activeState = useChatMapPreview(block.mapId);

  return (
    <Stack gap="xxxs">
      <Text size="xs" c="dimmed">
        {t`Map`}
      </Text>
      {activeState?.status === "ready" ? (
        <Text size="sm" lineClamp={4}>
          {activeState.name}
        </Text>
      ) : null}
      {activeState?.status === "unavailable" ? (
        <Text size="sm" c="dimmed">
          {t`This map is no longer available.`}
        </Text>
      ) : null}
      {activeState?.status === "network_error" ? (
        <Text size="sm" c="dimmed">
          {t`Couldn't load map details. Check your connection and try again.`}
        </Text>
      ) : null}
    </Stack>
  );
}
