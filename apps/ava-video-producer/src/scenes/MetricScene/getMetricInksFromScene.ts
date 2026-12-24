import { toRgba } from "@mantine/core";
import {
  getReadableColor,
  LEAST_CONTRAST,
} from "../../stock/graphics-charts/BarRace/getReadableColor";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";

type SceneColors = ResolvedVideoSemantic["color"]["scene"];

/** The color of each text on a metric card. */
export type MetricInks = Readonly<{
  figure: string;
  label: string;
  unit: string;
  /** Undefined for the color the scene's own text has. */
  detail: string | undefined;
}>;

/** The card as painted, with the field that shows through a clear one. */
function _getPaintedCard({ card, ground }: Readonly<SceneColors>): string {
  const [face, behind] = [toRgba(card), toRgba(ground)];
  const channels = (["r", "g", "b"] as const).map((channel) => {
    const mixed = face.a * face[channel] + (1 - face.a) * behind[channel];
    return Math.round(mixed).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/**
 * The colors `useMetricScene` paints a metric's number, label, unit and detail
 * in. A settled metric mutes its detail, so the note never outshines the
 * number it belongs to, and gives a text the scene's plain text color where
 * its own is lost on the card.
 */
export function getMetricInksFromScene({
  scene,
  isSettled,
}: Readonly<{ scene: SceneColors; isSettled: boolean }>): MetricInks {
  if (!isSettled) {
    return {
      figure: scene.brandStrong,
      label: scene.mutedForeground,
      unit: scene.mutedForeground,
      detail: undefined,
    };
  }
  const surface = {
    textColor: scene.foreground,
    ground: _getPaintedCard(scene),
  };
  const muted = getReadableColor({
    ...surface,
    color: scene.mutedForeground,
    least: LEAST_CONTRAST.text,
  });
  return {
    // The number is large type, which reads from the contrast of a mark on.
    figure: getReadableColor({
      ...surface,
      color: scene.brandStrong,
      least: LEAST_CONTRAST.mark,
    }),
    label: muted,
    unit: muted,
    detail: muted,
  };
}
