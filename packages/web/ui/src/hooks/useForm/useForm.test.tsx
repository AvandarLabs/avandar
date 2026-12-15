import { act, renderHook } from "@testing-library/react";
import { useForm } from "@ui/hooks/useForm/useForm";
import { describe, expect, it } from "vitest";
import type { Expect, IsEqual, UnknownObject } from "@avandar/utils";
import type { FormType } from "@ui/hooks/useForm/useForm.types";

type ProfileValues = {
  name: string;
  nickname: string | null;
  address: { city: string; zip: number | null };
  contacts: Array<{ email: string; isPrimary: boolean }>;
};

type ProfileForm = FormType<ProfileValues>;

type ProfilePath =
  | "name"
  | "nickname"
  | "address"
  | "address.city"
  | "address.zip"
  | "contacts"
  | `contacts.${number}`
  | `contacts.${number}.email`
  | `contacts.${number}.isPrimary`;

type IsAssignable<Source, Target> = [Source] extends [Target] ? true : false;

/**
 * Type-level assertions on `FormType`. Each one fails to compile if a path
 * argument widens to `string`, or if a form of one shape is accepted where a
 * form of another shape is expected.
 */
export type FormTypeTests = [
  Expect<IsEqual<Parameters<ProfileForm["getInputProps"]>[0], ProfilePath>>,
  Expect<IsEqual<Parameters<ProfileForm["setFieldValue"]>[0], ProfilePath>>,
  Expect<IsEqual<Parameters<ProfileForm["useFieldWatch"]>[0], ProfilePath>>,
  Expect<IsEqual<ReturnType<ProfileForm["getValues"]>, ProfileValues>>,

  // A form is only interchangeable with a form of exactly the same values.
  // Were `name: string` accepted as `name: string | null`, the receiver could
  // write `null` into a string field. These two also fail if `FormType` is
  // declared as a type alias, which TypeScript compares less strictly.
  Expect<
    IsEqual<
      IsAssignable<
        FormType<{ name: string }>,
        FormType<{ name: string | null }>
      >,
      false
    >
  >,
  Expect<
    IsEqual<
      IsAssignable<
        FormType<{ name: string; age: number }>,
        FormType<{ name: string }>
      >,
      false
    >
  >,
];

function _readForm<Values extends UnknownObject>(
  form: FormType<Values>,
): Values {
  return form.getValues();
}

/**
 * Compile-only: a generic form keeps its value type when it is passed to
 * another generic function. With `FormType` as a type alias the inner call
 * does not compile, because `Values` cannot be inferred from it.
 */
export function readNamedForm<Values extends UnknownObject & { name: string }>(
  form: FormType<Values>,
): Values {
  return _readForm(form);
}

/**
 * Compile-only: each `@ts-expect-error` line is a mistake `FormType` must
 * catch, so the file stops compiling if one of them is ever accepted.
 */
export function useFormTypeContract(form: ProfileForm): void {
  form.setFieldValue("address.city", "Oslo");
  form.setFieldValue("address.zip", null);
  form.setFieldValue("contacts.0.email", "ada@example.com");
  form.setFieldValue("name", (previousName) => {
    return previousName.toUpperCase();
  });
  // @ts-expect-error - `address` has no `country`
  form.setFieldValue("address.country", "NO");
  // @ts-expect-error - `city` is a string
  form.setFieldValue("address.city", 3);
  // @ts-expect-error - `city` is not nullable
  form.setFieldValue("address.city", null);
  // @ts-expect-error - a contact's `email` is a string
  form.setFieldValue("contacts.0.email", true);

  form.getInputProps("contacts.0.isPrimary", { type: "checkbox" });
  // @ts-expect-error - a contact has no `phone`
  form.getInputProps("contacts.0.phone");

  form.insertListItem("contacts", { email: "", isPrimary: false });
  // @ts-expect-error - a contact needs `isPrimary`
  form.insertListItem("contacts", { email: "" });
  // @ts-expect-error - `name` is not a list
  form.insertListItem("name", "Ada");

  form.keysAndProps("address", ["city", "zip"]);
  // @ts-expect-error - `address` has no `country`
  form.keysAndProps("address", ["country"]);

  form.useFieldWatch("address.zip", ({ value }) => {
    const zip: number | null = value;
    // @ts-expect-error - `zip` can be null
    const requiredZip: number = value;
    return [zip, requiredZip];
  });
}

describe("useForm", () => {
  it("re-renders with the new value when a nested field changes", () => {
    const { result } = renderHook(() => {
      return useForm<ProfileValues>({
        initialValues: {
          name: "Ada",
          nickname: null,
          address: { city: "London", zip: null },
          contacts: [],
        },
      });
    });

    act(() => {
      result.current.setFieldValue("address.city", "Oslo");
    });

    expect(result.current.getInputProps("address.city").value).toBe("Oslo");
  });

  it("binds each path tail to its full path under the base path", () => {
    const { result } = renderHook(() => {
      return useForm<ProfileValues>({
        initialValues: {
          name: "Ada",
          nickname: null,
          address: { city: "London", zip: 1234 },
          contacts: [],
        },
      });
    });

    const [keys, inputProps] = result.current.keysAndProps("address", [
      "city",
      "zip",
    ]);

    expect(keys).toEqual({ city: "address.city", zip: "address.zip" });
    expect(inputProps.city().value).toBe("London");
    expect(inputProps.zip().value).toBe(1234);
  });
});
