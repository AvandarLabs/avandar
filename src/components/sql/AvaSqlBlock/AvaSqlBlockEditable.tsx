import { clsx } from "clsx";
import { useMemo, useRef, useState } from "react";
import { computeSqlScope } from "@/components/sql/sql-helpers/computeSqlScope/computeSqlScope";
import { SqlEditor } from "@/components/sql/SqlEditor/SqlEditor";
import css from "./AvaSqlBlock.module.css";
import { PillEditPopover } from "./PillEditPopover/PillEditPopover";
import type { SqlPillClickInfo } from "@/components/sql/sql-helpers/createSqlDisplayCodeMirrorExtension";
import type { SqlDisplayCatalog } from "@/components/sql/sql-helpers/sqlDisplay.types";
import type { EditorView } from "@codemirror/view";
import type { ReactNode } from "react";

type Props = {
  value: string;
  catalog: SqlDisplayCatalog;
  onChange: (nextSql: string) => void;
  minRows: number;
  className: string | undefined;
  dataTestId: string | undefined;
};

type EditablePillController = {
  activePill: SqlPillClickInfo | null;
  outOfScopeCount: number;
  onEditorReady: (view: EditorView) => void;
  onPillClick: (info: SqlPillClickInfo) => void;
  onClose: () => void;
  onSelect: (replacement: { insert: string }) => void;
};

function useEditablePillController({
  value,
  catalog,
}: Readonly<{
  value: string;
  catalog: SqlDisplayCatalog;
}>): EditablePillController {
  const editorViewRef = useRef<EditorView | null>(null);
  const [activePill, setActivePill] = useState<SqlPillClickInfo | null>(null);
  const scope = useMemo(() => {
    return computeSqlScope({ sql: value, catalog });
  }, [value, catalog]);

  return {
    activePill,
    outOfScopeCount: scope.outOfScopeColumnTokens.length,
    onEditorReady: (view) => {
      editorViewRef.current = view;
    },
    onPillClick: setActivePill,
    onClose: () => {
      setActivePill(null);
    },
    onSelect: (replacement) => {
      if (editorViewRef.current === null || activePill === null) {
        return;
      }
      editorViewRef.current.dispatch({
        changes: {
          from: activePill.start,
          to: activePill.end,
          insert: replacement.insert,
        },
      });
      setActivePill(null);
    },
  };
}

/** Renders ava SQL block editable. */
export function AvaSqlBlockEditable(props: Readonly<Props>): ReactNode {
  const { value, catalog, onChange, minRows, className, dataTestId } = props;
  const controller = useEditablePillController({ value, catalog });
  const { outOfScopeCount } = controller;

  return (
    <div className={clsx(css.editableWrap, className)} data-testid={dataTestId}>
      <SqlEditor
        value={value}
        onChange={onChange}
        catalog={catalog}
        minRows={minRows}
        onPillClick={controller.onPillClick}
        onEditorReady={controller.onEditorReady}
      />
      {outOfScopeCount > 0 ? (
        <div className={css.errorNotice} data-testid="ava-sql-out-of-scope">
          {outOfScopeCount === 1
            ? `1 column is not in the current dataset scope.`
            : `${outOfScopeCount} columns are not in the current dataset scope.`}
        </div>
      ) : null}
      <PillEditPopover
        pill={controller.activePill}
        catalog={catalog}
        sql={value}
        onClose={controller.onClose}
        onSelect={controller.onSelect}
      />
    </div>
  );
}
