import { useId } from "react";
import classes from "@/components/RichText/Gadget/GadgetCard/GadgetCard.module.css";
import { GadgetCardBody } from "@/components/RichText/Gadget/GadgetCard/GadgetCardBody";
import { GadgetCardHeader } from "@/components/RichText/Gadget/GadgetCard/GadgetCardHeader";
import { GADGET_REGISTRY } from "@/components/RichText/Gadget/gadgetRegistry/gadgetRegistry";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { ReactNode } from "react";

type Props = {
  gadgetRef: Gadget.Ref;
  menu?: ReactNode;
};

/** Fetches the gadget summary for one gadget type and renders its card. */
export function GadgetCardContent({ gadgetRef, menu }: Props): ReactNode {
  const definition = GADGET_REGISTRY[gadgetRef.gadgetType];
  const summary = definition.useGadgetSummary(gadgetRef, { withFacts: true });
  const titleId = useId();
  // A group rather than a section, so a feed of cards is not a landmark each.
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      aria-busy={summary.status === "loading" ? true : undefined}
      className={classes.card}
    >
      <GadgetCardHeader
        definition={definition}
        summary={summary}
        titleId={titleId}
        menu={menu}
      />
      <GadgetCardBody summary={summary} />
    </div>
  );
}
