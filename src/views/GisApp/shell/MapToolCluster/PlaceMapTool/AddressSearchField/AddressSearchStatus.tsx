import { Plural, Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { AddressSearchCooldownState } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchCooldownContext";
import type { AddressSearchState } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/useAddressSearch";
import type { ReactNode } from "react";

type Props = {
  state: AddressSearchState;
  cooldownState: AddressSearchCooldownState;
};

function _getFailureMessage(
  state: Exclude<
    AddressSearchState,
    { kind: "idle" | "invalid" | "limited" | "pending" | "success" }
  >,
): ReactNode {
  switch (state.kind) {
    case "offline":
      return (
        <Trans>
          Connect to search for an address, or choose a point on the map.
        </Trans>
      );
    case "timeout":
      return (
        <Trans>
          Search took too long. Add the city or country, or try again.
        </Trans>
      );
    case "denied":
      return state.reason === "session" ? (
        <Trans>Sign in again to search for an address.</Trans>
      ) : (
        <Trans>You don't have permission to search for an address.</Trans>
      );
    case "unavailable":
      return (
        <Trans>
          We couldn’t reach address search. Try again or choose a point on the
          map.
        </Trans>
      );
  }
}

function _getMessage({ state, cooldownState }: Readonly<Props>): ReactNode {
  if (cooldownState === "waiting") {
    return <Trans>Too many searches. Wait a moment and try again.</Trans>;
  }
  if (
    state.kind === "limited" ||
    (state.kind === "idle" && cooldownState === "ready")
  ) {
    return <Trans>Too many searches. You can try again now.</Trans>;
  }
  switch (state.kind) {
    case "idle":
      return null;
    case "invalid":
      return state.reason === "length" ? (
        <Trans>Enter an address with 3 to 200 characters.</Trans>
      ) : (
        <Trans>Check the address and try searching again.</Trans>
      );
    case "pending":
      return state.isSlow ? (
        <Trans>Search is taking longer than usual…</Trans>
      ) : (
        <Trans>Searching…</Trans>
      );
    case "success":
      return state.candidates.length === 0 ? (
        <Trans>
          No addresses found. Check the spelling or add the city or country.
        </Trans>
      ) : (
        <Plural
          value={state.candidates.length}
          one="# address found"
          other="# addresses found"
        />
      );
    default:
      return _getFailureMessage(state);
  }
}

/**
 * Visible search feedback in one mounted polite live region. Updates are
 * announced when a request starts, takes longer, finishes or can be retried.
 */
export function AddressSearchStatus(props: Readonly<Props>): ReactNode {
  return (
    <Text
      size="xs"
      c="dimmed"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {_getMessage(props)}
    </Text>
  );
}
