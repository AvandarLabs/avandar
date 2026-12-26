import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getConsentTurnFromPermissionsAndFrame } from "../getConsentTurnFromPermissionsAndFrame";
import { referralConsentWithdrawalContract } from "../ReferralConsentWithdrawal.contract";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../../textFit/textFit.types";
import type { useConsentSlipPresentation } from "./useConsentSlipPresentation";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useConsentSlipPresentation>,
  "turn" | "permission" | "y" | "input" | "index" | "scales"
> & { frame: number };
type Label = ComponentProps<typeof LabelSlots>["labels"][number];
type Status = "withdrawn" | "permitted";

function useWithdrawnSlipWitness({
  props,
  container,
}: Readonly<{ props: Readonly<Props>; container: TextFitContainer }>): void {
  const collector = useTextFitCollector();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  if (!collector || props.frame !== 0 || !props.permission.withdrawn) {
    return;
  }
  if (_hasWithdrawnFrame({ props, motion })) {
    const [text, x, y, width, fontSize, maxLines] = _getStatusLabel({
      props,
      status: "withdrawn",
    });
    collector.report(
      getWrappedSlotFromHint({
        item: collector.item,
        role,
        tokenPath: "text.graphic.data",
        text,
        x,
        y,
        width,
        fontSize,
        maxLines,
        breakLongWords: true,
        normalizeWhitespace: true,
        hint: _getStatusFit({
          index: props.index,
          status: "withdrawn",
          container,
        }),
      }),
    );
  }
}

function _getSettledContainer(props: Readonly<Props>): TextFitContainer {
  // Copy stays fixed while the slip turns, so use the settled paper.
  return {
    left: 48,
    top: props.y,
    width: 460,
    height: 96,
    radius: props.scales.corner(5),
    stroke: 0.5,
  };
}

function _getPermissionFit({
  index,
  field,
  container,
}: Readonly<{
  index: number;
  field: "recipient" | "purpose";
  container: TextFitContainer;
}>): TextFitHint {
  return {
    slotId: `permissions.${index}.${field}`,
    fieldPath: ["permissions", index, field],
    container,
  };
}

function _getStatusFit({
  index,
  status,
  container,
}: Readonly<{
  index: number;
  status: Status;
  container: TextFitContainer;
}>): TextFitHint {
  return {
    slotId: `permissions.${index}.status.${status}`,
    fieldPath: ["labels", status],
    container,
  };
}

function _getStatusLabel({
  props,
  status,
}: Readonly<{ props: Readonly<Props>; status: Status }>): Label {
  return [props.input.labels[status], 58, props.y + 76, 440, 12, 1];
}

function _hasWithdrawnFrame({
  props,
  motion,
}: Readonly<{
  props: Readonly<Props>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>): boolean {
  const frames = Array.from(
    { length: referralConsentWithdrawalContract.loopFrames },
    (_, frame) => {
      return frame;
    },
  );
  return frames.some((frame) => {
    return (
      getConsentTurnFromPermissionsAndFrame({
        frame,
        permissions: props.input.permissions,
        permissionId: props.permission.id,
        motion,
      }) > 0.5
    );
  });
}

/** Renders the fixed consent slip labels as the paper turns around them. */
export function ConsentSlipCopy(props: Readonly<Props>): ReactNode {
  const status = props.turn > 0.5 ? "withdrawn" : "permitted";
  const container = _getSettledContainer(props);
  useWithdrawnSlipWitness({ props, container });
  return (
    <g opacity={Math.abs(2 * props.turn - 1)}>
      <LabelSlots
        fits={[
          _getPermissionFit({
            index: props.index,
            field: "recipient",
            container,
          }),
          _getStatusFit({ index: props.index, status, container }),
        ]}
        labels={[
          [props.permission.recipient, 58, props.y + 18, 440, 12, 1],
          _getStatusLabel({ props, status }),
        ]}
      />
      {props.input.showPurpose ? (
        <LabelSlots
          fits={[
            _getPermissionFit({
              index: props.index,
              field: "purpose",
              container,
            }),
          ]}
          labels={[[props.permission.purpose, 58, props.y + 49, 440, 12, 1]]}
        />
      ) : undefined}
    </g>
  );
}
