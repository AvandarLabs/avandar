import { createContext } from "react";

/**
 * What a film chooses about a walk it shows, beyond what the request sets.
 * Without a choice the walk is drawn as its preset draws it.
 */
export type TraversalPresentation = {
  /**
   * "deferred" shows the route summary whole, once the walk has reached the
   * last node. Without it the summary grows by one name at each step.
   */
  routeSummary?: "deferred";
};

/**
 * A film's choices for the walk drawn below. The stock graphic between a film
 * and its walk passes on only the request, so they travel around it.
 */
export const TraversalPresentationContext = createContext<
  Readonly<TraversalPresentation>
>({});
