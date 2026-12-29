import { FontFitStatus } from "../../../../videoThemeEditor/FontFitStatus/FontFitStatus";
import css from "./CatalogFitExamples.module.css";
import type { CatalogFitFailure } from "../../../../videoThemeEditor/catalogFitReport/catalogFitReport.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  failures: readonly CatalogFitFailure[];
  onOpenExample: (presetId: string, fixtureId: string) => void;
}>;

/** Lists every failing built-in example and opens its specific preview. */
export function CatalogFitExamples({
  failures,
  onOpenExample,
}: Props): ReactNode {
  return (
    <ul
      className={css.catalogFitExamples}
      aria-label="Built-in examples with errors"
    >
      {failures.map((example) => {
        const [issue] = example.issues;
        const diagnostic = issue && FontFitStatus.formatFitDiagnostic(issue);
        return (
          <li key={example.id} className={css.catalogFitExamplesItem}>
            <div>
              <strong>{example.label}</strong>
              <p>
                {diagnostic
                  ? `${diagnostic.headline}. ${diagnostic.why}`
                  : "Text does not fit this example."}
              </p>
            </div>
            <button
              className={css.catalogFitExamplesButton}
              type="button"
              aria-label={`Open ${example.label}`}
              onClick={() => {
                onOpenExample(example.presetId, example.fixtureId);
              }}
            >
              Open
            </button>
          </li>
        );
      })}
    </ul>
  );
}
