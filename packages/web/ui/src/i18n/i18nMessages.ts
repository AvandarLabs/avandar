/**
 * The translatable strings rendered by `@avandar/ui` components.
 *
 * This package deliberately does not depend on an i18n framework. An i18n
 * framework is an app-level singleton (locale detection, catalog loading,
 * plural rules), so depending on one would force every consumer onto the same
 * framework. Instead the host application supplies already-translated strings
 * through `I18nAvaUiProvider`, exactly as MUI (`localeText`), Ant Design
 * (`ConfigProvider locale`), and AG Grid (`localeText`) do.
 *
 * Interpolated strings are functions rather than templates on purpose:
 * languages order their words differently, so the translator has to control
 * where each value lands. A template string would hard-code English order.
 */
export type I18nMessages = {
  cancel: string;
  confirm: string;
  confirmActionMessage: string;
  confirmActionTitle: string;
  edit: string;
  empty: string;
  emptyText: string;
  fieldCannotBeEmpty: string;
  invalidDate: string;
  invalidEmail: string;
  no: string;
  noValue: string;
  noValues: string;
  save: string;
  submit: string;
  thisField: string;
  unsupportedDataType: string;
  upload: string;
  yes: string;

  /** e.g. "... and 3 more" */
  andMore: (remainingCount: number) => string;
  /** e.g. "Collection 2" */
  collectionLabel: (collectionNumber: number) => string;
  /** e.g. "Edit workspace name" */
  editNamed: (name: string) => string;
  /** e.g. "Email must be at least 8 characters long" */
  fieldMinLength: (params: { fieldName: string; minLength: number }) => string;
  /** e.g. "Cmd+Enter to save" */
  saveWithShortcut: (keyboardShortcut: string) => string;
};

/**
 * English defaults, so the package works with no configuration at all.
 * Supplying `i18nMessages` to `I18nAvaUiProvider` is entirely opt-in.
 */
export const defaultI18nMessages: I18nMessages = {
  /** Cancel exposed by `defaultI18nMessages`. */
  cancel: "Cancel",
  /** Confirm exposed by `defaultI18nMessages`. */
  confirm: "Confirm",
  /** Confirm action message exposed by `defaultI18nMessages`. */
  confirmActionMessage:
    "Are you sure you want to proceed with this action? This cannot be undone.",
  /** Confirm action title exposed by `defaultI18nMessages`. */
  confirmActionTitle: "Confirm Action",
  /** Edit exposed by `defaultI18nMessages`. */
  edit: "Edit",
  /** Empty exposed by `defaultI18nMessages`. */
  empty: "Empty",
  /** Empty text exposed by `defaultI18nMessages`. */
  emptyText: "Empty text",
  /** Field cannot be empty exposed by `defaultI18nMessages`. */
  fieldCannotBeEmpty: "This field cannot be empty",
  /** Invalid date exposed by `defaultI18nMessages`. */
  invalidDate: "Invalid date",
  /** Invalid email exposed by `defaultI18nMessages`. */
  invalidEmail: "Invalid email address",
  /** No exposed by `defaultI18nMessages`. */
  no: "No",
  /** No value exposed by `defaultI18nMessages`. */
  noValue: "No value",
  /** No values exposed by `defaultI18nMessages`. */
  noValues: "There are no values",
  /** Save exposed by `defaultI18nMessages`. */
  save: "Save",
  /** Submit exposed by `defaultI18nMessages`. */
  submit: "Submit",
  /** This field exposed by `defaultI18nMessages`. */
  thisField: "This field",
  /** Unsupported data type exposed by `defaultI18nMessages`. */
  unsupportedDataType: "Unsupported data type",
  /** Upload exposed by `defaultI18nMessages`. */
  upload: "Upload",
  /** Yes exposed by `defaultI18nMessages`. */
  yes: "Yes",

  andMore: (remainingCount) => {
    return `... and ${remainingCount} more`;
  },
  collectionLabel: (collectionNumber) => {
    return `Collection ${collectionNumber}`;
  },
  editNamed: (name) => {
    return `Edit ${name}`;
  },
  fieldMinLength: ({ fieldName, minLength }) => {
    return `${fieldName} must be at least ${minLength} characters long`;
  },
  saveWithShortcut: (keyboardShortcut) => {
    return `${keyboardShortcut} to save`;
  },
};
