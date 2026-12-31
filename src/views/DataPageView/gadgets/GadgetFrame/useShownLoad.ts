import { useState } from "react";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { GadgetLoad } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

type Inputs = Pick<GadgetFrameProps, "block" | "scope">;

/**
 * The block and filters that what is on screen was loaded with, so that it is
 * never drawn under the names of what is still loading. Once nothing of it is
 * on screen, the earlier result is not shown again.
 */
export function useShownLoad({
  block,
  scope,
  load,
  isPlaceholderData,
  isRemoved,
}: Inputs & {
  load: GadgetLoad | undefined;
  isPlaceholderData: boolean;

  /** True when the block is drawing no result, ready or not. */
  isRemoved: boolean;
}): { shown: Inputs; shownLoad: GadgetLoad | undefined } {
  const [onScreen, setOnScreen] = useState<Inputs>();
  const current = load ? { block, scope } : undefined;
  const nextFrame = isRemoved
    ? undefined
    : isPlaceholderData
      ? onScreen
      : current;
  if (
    nextFrame?.block !== onScreen?.block ||
    nextFrame?.scope !== onScreen?.scope
  ) {
    setOnScreen(nextFrame);
  }
  return {
    shown: (isPlaceholderData && onScreen) || { block, scope },
    shownLoad: isPlaceholderData && !onScreen ? undefined : load,
  };
}
