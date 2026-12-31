import css from "./GadgetFrame.module.css";
import type { GadgetFrameState } from "./makeGadgetFrameStateFromLoad/makeGadgetFrameStateFromLoad";
import type { ReactNode, Ref } from "react";

type Props = {
  ref: Ref<HTMLElement>;
  title: string;
  kind: string;
  state: GadgetFrameState;

  /** What was last done to the block, said aloud. */
  announcement: string;
  children: ReactNode;
};

/** The region of the page that one data block takes. */
export function DataFrameSection({
  ref,
  title,
  kind,
  state,
  announcement,
  children,
}: Readonly<Props>): ReactNode {
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={title}
      aria-busy={
        state.kind === "ready" && state.isRefreshing ? true : undefined
      }
      // A number's words can need more than its block's height, whether they
      // are a result, no rows, a reason there is none or its setup card.
      data-grows={
        kind === "number" &&
        ["ready", "empty", "unavailable", "not_set_up"].includes(state.kind)
          ? true
          : undefined
      }
      className={css.gadgetFrame}
    >
      {children}
      <span className={css.live} aria-live="polite">
        {announcement}
      </span>
    </section>
  );
}
