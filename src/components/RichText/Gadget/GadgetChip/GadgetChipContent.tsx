import { Link } from "@tanstack/react-router";
import { clsx } from "clsx";
import classes from "@/components/RichText/Gadget/GadgetChip/GadgetChip.module.css";
import { GadgetChipBody } from "@/components/RichText/Gadget/GadgetChip/GadgetChipBody";
import { GADGET_REGISTRY } from "@/components/RichText/Gadget/gadgetRegistry/gadgetRegistry";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { ComponentPropsWithRef, ReactNode } from "react";

type ChipButtonProps = Omit<
  ComponentPropsWithRef<"button">,
  "children" | "className" | "type"
>;

type Props = {
  gadgetRef: Gadget.Ref;
  isLinked?: boolean;
} & ChipButtonProps;

/** Loads a gadget summary and renders the chip as a link, button, or span. */
export function GadgetChipContent({
  gadgetRef,
  isLinked = true,
  ...buttonProps
}: Props): ReactNode {
  const definition = GADGET_REGISTRY[gadgetRef.gadgetType];
  const summary = definition.useGadgetSummary(gadgetRef, { withFacts: false });
  // The editor parses a chip back into a node from these attributes.
  const refAttributes = {
    "data-type": "gadgetLink",
    "data-gadget-type": gadgetRef.gadgetType,
    "data-gadget-id": gadgetRef.gadgetId,
    "data-sub-id": gadgetRef.subId ?? undefined,
    "aria-busy": summary.status === "loading" ? true : undefined,
    className: clsx(
      classes.chip,
      summary.status === "unavailable" && classes.unavailable,
    ),
  };
  const body = <GadgetChipBody definition={definition} summary={summary} />;

  if (!isLinked) {
    return (
      <button type="button" {...buttonProps} {...refAttributes}>
        {body}
      </button>
    );
  }
  if (summary.status === "available") {
    return (
      <Link {...summary.link} {...refAttributes}>
        {body}
      </Link>
    );
  }
  return <span {...refAttributes}>{body}</span>;
}
