import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import { useId } from "react";
import { AddressSearchResultButton } from "./AddressSearchResultButton/AddressSearchResultButton";
import css from "./AddressSearchResultRow.module.css";
import type { PreviewActions } from "../AddressSearchResults.types";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";
import type { HTMLAttributes, ReactNode } from "react";

type Props = {
  candidate: GeocodeCandidate;
  ordinal: number;
  hasDuplicateLabel: boolean;
  isOutsideView: boolean;
  actions: PreviewActions;
  onPick: (candidate: GeocodeCandidate) => void;
};

function _getPreviewHandlers({
  ordinal,
  actions,
}: Pick<Props, "ordinal" | "actions">): HTMLAttributes<HTMLLIElement> {
  return {
    onPointerEnter: (event) => {
      if (event.pointerType !== "touch") {
        actions.claim("hovered", ordinal);
      }
    },
    onPointerLeave: (event) => {
      if (event.pointerType !== "touch") {
        actions.release("hovered", ordinal);
      }
    },
    onFocus: () => {
      actions.claim("focused", ordinal);
    },
    onBlur: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        actions.release("focused", ordinal);
      }
    },
  };
}

/** One numbered match with preview controls and map visibility feedback. */
export function AddressSearchResultRow({
  candidate,
  ordinal,
  hasDuplicateLabel,
  isOutsideView,
  actions,
  onPick,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const outsideId = useId();
  return (
    <li
      className={css.addressSearchResultRow}
      {..._getPreviewHandlers({ ordinal, actions })}
    >
      <AddressSearchResultButton
        candidate={candidate}
        ordinal={ordinal}
        hasDuplicateLabel={hasDuplicateLabel}
        actions={actions}
        onPick={onPick}
      />
      <Group justify="space-between" gap={2} px="xs" wrap="wrap">
        {isOutsideView ? (
          <Text id={outsideId} c="dimmed" size="xs" aria-live="polite">
            {i18n._(msg`Outside the current map view`)}
          </Text>
        ) : null}
        <Button
          type="button"
          size="compact-xs"
          variant="subtle"
          aria-label={i18n._(msg`Show on map, match ${ordinal}`)}
          aria-describedby={isOutsideView ? outsideId : undefined}
          className={css.addressSearchShowOnMap}
          onClick={() => {
            actions.show(ordinal);
          }}
        >
          {i18n._(msg`Show on map`)}
        </Button>
      </Group>
    </li>
  );
}
