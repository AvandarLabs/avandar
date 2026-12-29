import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import {
  useVideoProps,
  useVideoTokens,
} from "../../videoTheme/videoThemeHelpers";
import { SceneShell } from "../SceneShell/SceneShell";
import { BrandLockupLayout } from "./BrandLockupLayout";
import { BrandLockupMotion } from "./BrandLockupMotion/BrandLockupMotion";
import { LockupCta } from "./LockupCta/LockupCta";
import { LockupMark } from "./LockupMark/LockupMark";
import { LockupWordmark } from "./LockupWordmark/LockupWordmark";
import type { BrandLockupSceneProps as Props } from "../scenes.types";
import type { ReactNode } from "react";
/**
 * A brand mark with an optional wordmark, centred on the field, for an
 * opening or closing card. The mark can build through column masks, the
 * wordmark wipes in beside it, a CTA stack (subtitle, URL, typed command,
 * badge) can cascade in below, and the mark's columns can fly through the
 * frame to hand over to the next shot's field colour. The build and flight
 * read `components.BrandLockup`, colours the scene palette.
 */
export function BrandLockupScene(props: Props): ReactNode {
  const { frame, width = 1600, height = 1000, wordmark, cta } = props;
  const motion = useVideoMotion();
  const tokens = useVideoTokens();
  const { columnStagger } = useVideoProps({
    name: "BrandLockup",
    props: {},
  });
  const buildMotion = { motion, columnStagger };
  const geometry = BrandLockupLayout.getGeometry({
    ...props,
    width,
    height,
    text: tokens.text,
  });
  const wordmarkAt =
    props.wordmarkAtFrame ??
    BrandLockupMotion.getMarkBuildEndFrame({
      build: props.build,
      buildMotion,
    }) + motion.sheet;
  return (
    <SceneShell frame={frame} width={width} height={height}>
      <LockupMark
        {...props}
        mark={geometry.mark}
        width={width}
        height={height}
      />
      {wordmark && geometry.wordmark ? (
        <LockupWordmark
          {...props}
          wordmark={wordmark}
          box={geometry.wordmark}
          fontSize={geometry.wordmarkFontSize}
          atFrame={wordmarkAt}
        />
      ) : null}
      {cta ? (
        <LockupCta frame={frame} cta={cta} width={width} height={height} />
      ) : null}
    </SceneShell>
  );
}
