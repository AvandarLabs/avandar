import type { ObjectPaths, PathValue, UnknownObject } from "@avandar/utils";
import type { UseFormReturnType as MantineUseFormReturnType } from "@mantine/form";
import type {
  GetInputPropsOptions,
  GetInputPropsReturnType,
  GetKeyAndPropsFn,
} from "@ui/hooks/useForm/useKeysAndPropsCallback";

type InsertListItemFn<FormValues extends UnknownObject> = <
  P extends keyof FormValues,
  ItemType extends (FormValues[P] extends ReadonlyArray<infer V> ? V : never),
>(
  path: P,
  item: ItemType,
) => void;

type RemoveListItemFn<FormValues extends UnknownObject> = <
  P extends keyof FormValues,
>(
  path: P,
  index: number,
) => void;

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
  | "key"
  | "setFieldValue"
  | "getInputProps"
  | "watch"
  | "insertListItem"
  | "removeListItem"
> {
  // Improve type-safety for `setFieldValue`
  setFieldValue: <P extends FormPath>(
    path: P,
    value:
      | PathValue<FormValues, P>
      | ((prevValue: PathValue<FormValues, P>) => PathValue<FormValues, P>),
    options?: {
      forceUpdate: boolean;
    },
  ) => void;

  // Improve type-safety for `getInputProps`
  getInputProps: (
    path: FormPath,
    options?: GetInputPropsOptions,
  ) => GetInputPropsReturnType;

  /**
   * Improved type-safety for Mantine's `form.watch`
   * @deprecated Use `useFieldWatch` instead
   */
  watch: <P extends FormPath>(
    path: P,
    subscriberFn: (payload: {
      previousValue: PathValue<FormValues, P>;
      value: PathValue<FormValues, P>;
      touched: boolean;
      dirty: boolean;
    }) => void,
  ) => void;

  /**
   * Improved type-safety for Mantine's `form.watch`
   *
   * This is an alias for Mantine's `form.watch`. The new name makes it
   * clearer that this function is a React hook.
   */
  useFieldWatch: <P extends FormPath>(
    path: P,
    subscriberFn: (payload: {
      previousValue: PathValue<FormValues, P>;
      value: PathValue<FormValues, P>;
      touched: boolean;
      dirty: boolean;
    }) => void,
  ) => void;

  // Improve type-safety for `insertListItem`
  insertListItem: InsertListItemFn<FormValues>;

  // Improve type-safety for `removeListItem`
  removeListItem: RemoveListItemFn<FormValues>;

  // Our own helper function to get `keys` and `props` bound to a base path
  keysAndProps: GetKeyAndPropsFn<FormValues, FormPath>;
}
