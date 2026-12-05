import { useLingui } from "@lingui/react/macro";
import { IconArrowRight, IconLock } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import classes from "@/components/RichText/Gadget/GadgetCard/GadgetCard.module.css";
import { GadgetCardTitle } from "@/components/RichText/Gadget/GadgetCard/GadgetCardTitle";
import type {
  GadgetDefinition,
  GadgetSummary,
} from "@/components/RichText/Gadget/gadgetRegistry/gadgetRegistry";
import type { ReactNode } from "react";

type Props = {
  /** The parts of a gadget type the header draws. */
  definition: Pick<
    GadgetDefinition,
    "Icon" | "label" | "loadingLabel" | "unavailableLabel"
  >;
  summary: GadgetSummary;

  /** The id the card's group is labelled by, set on the title. */
  titleId: string;
  menu: ReactNode;
};

/**
 * The header band of a `GadgetCard`: icon tile, title, type, the card's menu,
 * and an Open link once the gadget is available, unless a menu is given.
 */
export function GadgetCardHeader({
  definition,
  summary,
  titleId,
  menu,
}: Props): ReactNode {
  const { t } = useLingui();
  const Icon = summary.status === "unavailable" ? IconLock : definition.Icon;
  return (
    <div className={classes.header}>
      <span className={classes.iconTile}>
        <Icon size={16} aria-hidden />
      </span>
      <div className={classes.titleGroup}>
        <GadgetCardTitle
          definition={definition}
          summary={summary}
          titleId={titleId}
        />
      </div>
      {menu}
      {/* A menu brings its own Open action, which keeps an editor's draft. */}
      {summary.status === "available" && menu === undefined ? (
        <Link
          {...summary.link}
          aria-label={t`Open ${summary.name}`}
          className={classes.openLink}
        >
          {t`Open`}
          <IconArrowRight size={13} aria-hidden className={classes.openArrow} />
        </Link>
      ) : null}
    </div>
  );
}
