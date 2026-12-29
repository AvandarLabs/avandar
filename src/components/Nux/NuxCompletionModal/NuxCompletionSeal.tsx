import { IconCheck } from "@tabler/icons-react";
import { clsx } from "clsx";
import { NuxCompletionBurst } from "@/components/Nux/NuxCompletionModal/NuxCompletionBurst/NuxCompletionBurst";
import css from "@/components/Nux/NuxCompletionModal/NuxCompletionModal.module.css";
import { ANIMATION_PRESET } from "@/config/Theme";
import type { ReactNode } from "react";

/** Animated celebration burst, pulse rings, and check seal for NUX finale. */
export function NuxCompletionSeal(): ReactNode {
  return (
    <div className={css.nuxCompletionModalStage}>
      <NuxCompletionBurst />
      <span className={css.nuxCompletionModalRing} aria-hidden />
      <span
        className={clsx(
          css.nuxCompletionModalRing,
          css.nuxCompletionModalRingLate,
        )}
        aria-hidden
      />
      <div
        className={clsx(
          css.nuxCompletionModalSeal,
          ANIMATION_PRESET.popIn.className,
        )}
      >
        <IconCheck size={32} stroke={2.4} aria-hidden />
      </div>
    </div>
  );
}
