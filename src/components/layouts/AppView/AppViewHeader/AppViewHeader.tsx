import { isNonNullish } from "@avandar/utils";
import { Text } from "@mantine/core";
import css from "@/components/layouts/AppView/AppViewHeader/AppViewHeader.module.css";
import { AppViewHeaderFacts } from "@/components/layouts/AppView/AppViewHeader/AppViewHeaderFacts";
import { AppViewHeaderTitleRow } from "@/components/layouts/AppView/AppViewHeader/AppViewHeaderTitleRow";
import type { ReactNode } from "react";

type Props = {
  /**
   * Where the view sits, as a link back to the record it acts on. Shown
   * small above the title, for a task view that belongs to a record (such
   * as applying dictionaries to a dataset).
   */
  breadcrumb?: ReactNode;

  /**
   * The name of the thing on screen. Takes a node rather than a string so a
   * record's title can be an inline-editable field.
   */
  title: ReactNode;

  /**
   * A control that belongs to the title rather than to the whole view, such
   * as a record's status. It sits right after the name, outside the heading,
   * so the heading's accessible name stays the name alone.
   */
  titleAccessory?: ReactNode;

  /**
   * Short facts about the thing on screen, rendered on one line separated by
   * middots. Keep them to values a user scans rather than reads: a type, a
   * count, a date. Anything that needs a label belongs in the rail.
   */
  facts?: ReadonlyArray<ReactNode | undefined>;

  /**
   * One sentence of guidance. Used when the view is a task ("Import data")
   * rather than a record, where there are no facts to state yet.
   */
  description?: ReactNode;

  /** Controls that act on the whole view, aligned to the trailing edge. */
  actions?: ReactNode;
};

/**
 * The band at the top of an app view: what you are looking at, the facts
 * that identify it, and the actions that apply to all of it.
 *
 * It is the only chrome between the slate toolbar and the content, and it
 * replaces the page-title-inside-a-card pattern. Facts live here instead of
 * as rows in a table so the identity of a record costs one line rather than
 * a screenful.
 */
export function AppViewHeader({
  breadcrumb,
  title,
  titleAccessory,
  facts,
  description,
  actions,
}: Readonly<Props>): ReactNode {
  const visibleFacts = facts?.filter((fact) => {
    return isNonNullish(fact) && fact !== "";
  });

  return (
    <header className={css.appViewHeader}>
      {breadcrumb ? (
        <div className={css.appViewHeaderBreadcrumb}>{breadcrumb}</div>
      ) : null}
      <AppViewHeaderTitleRow
        title={title}
        titleAccessory={titleAccessory}
        actions={actions}
      />

      {visibleFacts && visibleFacts.length > 0 ? (
        <AppViewHeaderFacts facts={visibleFacts} />
      ) : null}

      {description ? (
        <Text
          component="p"
          size="sm"
          c="dimmed"
          className={css.appViewHeaderDescription}
        >
          {description}
        </Text>
      ) : null}
    </header>
  );
}
