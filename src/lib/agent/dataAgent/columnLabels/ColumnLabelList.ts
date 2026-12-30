/** Every label of one column, as stored. */
export type ColumnLabelList = {
  columnName: string;
  labels: readonly string[];
};

/** A label list that was sent to the model, and the table it belongs to. */
export type SharedLabelList = ColumnLabelList & {
  /** The dataset's table name in the SQL that runs. */
  tableName: string;
};
