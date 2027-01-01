import { useState } from "react";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { GadgetLoad } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

type Inputs = Pick<GadgetFrameProps, "block" | "scope">;

/** The inputs of what is on screen, and the choices its block's chips read. */
type Shown = Inputs & { saidChoices: GadgetFrameProps["choices"] };

type Options = Inputs & {
  choices: GadgetFrameProps["choices"];
  isScopeLoading: boolean;
  load: GadgetLoad | undefined;
  isPlaceholderData: boolean;

  /** True when the block is drawing no result, ready or not. */
  isRemoved: boolean;
};

/**
 * The block, filters and choices that what is on screen was loaded with, so
 * that it is never drawn under the names of what is still loading. Once
 * nothing of it is on screen, the earlier result is not shown again.
 */
export function useShownLoad({
  block,
  scope,
  choices,
  isScopeLoading,
  load,
  isPlaceholderData,
  isRemoved,
}: Options): { shown: Shown; shownLoad: GadgetLoad | undefined } {
  const [onScreen, setOnScreen] = useState<Shown>();
  const [settledChoices, setSettledChoices] = useState(choices);
  if (!isScopeLoading && settledChoices !== choices) {
    setSettledChoices(choices);
  }
  // While the scope is still being read, a newer choice has narrowed nothing.
  const saidChoices = isScopeLoading && onScreen ? settledChoices : choices;
  const latest = { block, scope, saidChoices };
  // A result that was not on screen is not drawn while the scope is being read
  // or a newer one loads: the current choices have not narrowed it.
  const isUnseen = !onScreen && (isScopeLoading || isPlaceholderData);
  const shownLoad = isUnseen ? undefined : load;
  const current = shownLoad ? latest : undefined;
  const nextFrame = isRemoved
    ? undefined
    : isPlaceholderData
      ? onScreen
      : current;
  if (
    nextFrame?.block !== onScreen?.block ||
    nextFrame?.scope !== onScreen?.scope ||
    nextFrame?.saidChoices !== onScreen?.saidChoices
  ) {
    setOnScreen(nextFrame);
  }
  return {
    shown: (isPlaceholderData && onScreen) || latest,
    shownLoad,
  };
}
