import type {
  Intention,
  ObjectPaths,
  PathValue,
  UnknownObject,
} from "@avandar/utils";
import type {
  FormFieldValidationResult,
  UseFormReturnType as MantineUseFormReturnType,
  UseFieldReturnType,
} from "@mantine/form";
import type { ReactNode } from "react";
import type { Simplify } from "type-fest";

/**
 * The options `form.getInputProps` takes after the path.
 * @see https://mantine.dev/form/get-input-props
 */
export type GetInputPropsOptions = Simplify<{
  type?: "input" | "checkbox";
  withError?: boolean;
  withFocus?: boolean;
  /* oxlint-disable-next-line typescript/no-explicit-any --
     Mirrors Mantine's `GetInputPropsOptions` index signature */
  [key: string]: any;
}>;

/**
 * The props `form.getInputProps` returns, to spread on an input.
 *
 * `onChange` also carries the input's subscription to its field. Do not
 * replace it with another handler: the input would then show the value from
 * the form's last render and drop what the user types. Run side effects from
 * `form.useFieldWatch` instead.
 */
export type GetInputPropsReturnType = {
  /* oxlint-disable typescript/no-explicit-any --
     Mirrors Mantine's `GetInputPropsReturnType` field types */
  onChange: any;
  value?: any;
  checked?: any;
  error?: any;
  onFocus?: any;
  onBlur?: any;
  /* oxlint-enable typescript/no-explicit-any */
};

/** The items of a list value. `never` when the value is not a list. */
type ListItemOf<Value> =
  NonNullable<Value> extends ReadonlyArray<infer Item> ? Item : never;

/**
 * `Argument` when `Value` is a list, else `never`, so a list operation cannot
 * be called on a field that holds something else.
 */
type ListOnly<Value, Argument> =
  NonNullable<Value> extends readonly unknown[] ? Argument : never;

/** What `form.useFieldWatch` passes to its callback. */
type FieldWatchPayload<Value> = {
  previousValue: Value;
  value: Value;
  touched: boolean;
  dirty: boolean;
};

/**
 * The form `useForm` returns: Mantine's `UseFormReturnType`, with every path
 * argument limited to the real paths of `FormValues` and every value typed by
 * its path. Use it to type a prop or parameter that receives a form.
 *
 * This must stay an `interface`, even though the repo prefers `type`. Do not
 * rewrite it as `type FormType = Simplify<Omit<...> & {...}>`:
 * - The alias is less safe. It accepts a form of `{ name: string }` where one
 *   of `{ name: string | null }` is expected, so `null` can be written to a
 *   string field.
 * - The alias is far slower to check. TypeScript compares two such forms
 *   member by member, expanding every path, which costs up to a million types
 *   each time a component passes on a form whose values are generic. A few of
 *   those run `tsc` out of memory in CI.
 */
/* oxlint-disable-next-line avandar/object-type-style --
   A `type` is less safe here and can exhaust `tsc`'s memory. See above. */
export interface FormType<
  FormValues extends UnknownObject,
  TransformedValues = FormValues,
  FormPath extends ObjectPaths<FormValues> = ObjectPaths<FormValues>,
> extends Omit<
  MantineUseFormReturnType<FormValues, TransformedValues>,
  | "values"
  | "setFieldValue"
  | "getInputProps"
  | "getField"
  | "watch"
  | "useWatchValue"
  | "useDirty"
  | "useTouched"
  | "isDirty"
  | "isTouched"
  | "isValid"
  | "isValidating"
  | "validateField"
  | "setFieldError"
  | "clearFieldError"
  | "resetField"
  | "focusInput"
  | "getInputNode"
  | "insertListItem"
  | "removeListItem"
  | "replaceListItem"
  | "reorderListItem"
> {
  /**
   * The IDs to save the current values with, for a form that creates a
   * record. Pass them to each attempt: they stay the same until a value
   * changes or the form is reset, so a repeat after a lost answer creates one
   * record.
   */
  getIntention: () => Intention;

  /**
   * Writes a field's value. `forceUpdate: false` re-renders only the inputs
   * and components subscribed to the field, not the whole form.
   */
  setFieldValue: <P extends FormPath>(
    path: P,
    value:
      | PathValue<FormValues, P>
      | ((prevValue: PathValue<FormValues, P>) => PathValue<FormValues, P>),
    options?: {
      forceUpdate: boolean;
    },
  ) => void;

  /** The props that bind an input to a field, for spreading on the input. */
  getInputProps: (
    path: FormPath,
    options?: GetInputPropsOptions,
  ) => GetInputPropsReturnType;

  /**
   * One field as an object, for a component that renders a single input and
   * should not depend on the rest of the form.
   */
  getField: <
    P extends FormPath,
    FieldType extends "input" | "checkbox" | "radio" = "input",
  >(
    path: P,
    options?: { type?: FieldType },
  ) => UseFieldReturnType<PathValue<FormValues, P>, NoInfer<FieldType>>;

  /**
   * Improved type-safety for Mantine's `form.watch`
   * @deprecated Use `useFieldWatch` instead
   */
  watch: <P extends FormPath>(
    path: P,
    subscriberFn: (
      payload: FieldWatchPayload<PathValue<FormValues, P>>,
    ) => void,
  ) => void;

  /**
   * Runs a callback each time a field's value changes, without re-rendering
   * the component. This is Mantine's `form.watch`, under a name that shows it
   * is a React hook.
   */
  useFieldWatch: <P extends FormPath>(
    path: P,
    subscriberFn: (
      payload: FieldWatchPayload<PathValue<FormValues, P>>,
    ) => void,
  ) => void;

  /**
   * Reads a field's value and re-renders the calling component when it
   * changes. Use it, not `getValues`, for a value shown during render.
   */
  useWatchValue: <P extends FormPath>(path: P) => PathValue<FormValues, P>;

  /**
   * Whether a field, or the whole form, differs from its initial value.
   * Re-renders the calling component when that changes.
   */
  useDirty: (path?: FormPath) => boolean;

  /**
   * Whether the user has interacted with a field, or with any field.
   * Re-renders the calling component when that changes.
   */
  useTouched: (path?: FormPath) => boolean;

  /** Like `useDirty`, for an event handler: it does not subscribe. */
  isDirty: (path?: FormPath) => boolean;

  /** Like `useTouched`, for an event handler: it does not subscribe. */
  isTouched: (path?: FormPath) => boolean;

  /**
   * Whether a field, or the whole form, passes validation. Resolves later
   * when a rule is async. It does not subscribe: a component that calls it
   * during render must also call `useWatchValue` for the values it checks.
   */
  isValid: (path?: FormPath) => boolean | Promise<boolean>;

  /** Whether an async rule is running for a field, or for any field. */
  isValidating: (path?: FormPath) => boolean;

  /** Validates one field and shows its error. */
  validateField: (
    path: FormPath,
  ) => FormFieldValidationResult | Promise<FormFieldValidationResult>;

  /** Shows an error on a field. */
  setFieldError: (path: FormPath, error: ReactNode) => void;

  /** Removes a field's error. A change to the field already does this. */
  clearFieldError: (path: FormPath) => void;

  /** Puts a field back to its initial value and clears its error. */
  resetField: (path: FormPath) => void;

  /** Focuses a field's input, or the focusable control inside it. */
  focusInput: (path: FormPath, options?: FocusOptions) => void;

  /** The element bound to a field, or `null` when it is not on the page. */
  getInputNode: <NodeType extends HTMLElement>(
    path: FormPath,
  ) => NodeType | null;

  /** Adds an item to a list field, at the end unless `index` is given. */
  insertListItem: <P extends FormPath>(
    path: P,
    item: ListItemOf<PathValue<FormValues, P>>,
    index?: number,
  ) => void;

  /** Removes one item from a list field. */
  removeListItem: <P extends FormPath>(
    path: P,
    index: ListOnly<PathValue<FormValues, P>, number>,
  ) => void;

  /** Replaces one item of a list field. */
  replaceListItem: <P extends FormPath>(
    path: P,
    index: number,
    item: ListItemOf<PathValue<FormValues, P>>,
  ) => void;

  /** Moves one item of a list field to another position. */
  reorderListItem: <P extends FormPath>(
    path: P,
    payload: ListOnly<PathValue<FormValues, P>, { from: number; to: number }>,
  ) => void;
}
