# Function signature shape

`avandar/function-signature-shape` (avlint-ts-032) reports function
signatures whose shape breaks the receive-object convention and whose repair
needs only this file. Functions pass two or more inputs as one options
object, pass a single input plainly, name an options parameter `options`,
`params` or `config`, and write a small options type inline. It reports each
fact once, with no fix.

```text
avlint-ts-032: Pass two or more inputs as one options object. `_clamp` takes
2 positional parameters, and every call to it is in this file. Take one
object, destructured or named `options`, `params` or `config`, and update the
calls in this file. See packages/lint/docs/rules/function-signature-shape.md.
```

## Positional parameters

Reported when a function takes two or more parameters and only this file can
call it: the binding is not exported, its name does not start with a capital
letter, and every reference to it is the callee of a call. A function passed
as a callback, stored or exported keeps the signature its caller dictates.

```ts
// Reported
function _clamp(value: number, max: number): number {
  return Math.min(value, max);
}
_clamp(1, 2);

// Expected
function _clamp({ value, max }: { value: number; max: number }): number {
  return Math.min(value, max);
}
_clamp({ value: 1, max: 2 });
```

A rest parameter makes the function variadic, so it is not reported. A
TypeScript `this` parameter does not count.

## One-property options

Reported when a function only this file calls takes one parameter that holds
exactly one property, and every call passes a one-property object literal.

```ts
// Reported
function _greet({ name }: { name: string }): string {
  return `Hello ${name}`;
}
_greet({ name: "Ada" });

// Expected
function _greet(name: string): string {
  return `Hello ${name}`;
}
_greet("Ada");
```

A call that passes an existing object, such as `_getName(user)`, means the
parameter is a domain value, not a wrapper, so the function is not reported.

## Options parameter names

Reported when a function's only parameter is annotated with an inline object
type, directly or in `Readonly`, `Partial` or `Required`, and is named `opts`,
`opt`, `option`, `args`, `arg`, `param`, `parameters`, `cfg`, `conf` or
`configuration`. Rename it to `options`, or to `params` or `config` when that
reads better for the function. A parameter typed with a named type, such as
`args: string[]` or `cfg: SaveConfig`, is not reported.

## One-use options aliases

Reported when a type alias the file does not export names an object type
with one to three properties, has no type parameters, is not `Props`, and is
used exactly once, as the annotation of a function parameter, directly or in
`Readonly`, `Partial` or `Required`.

```ts
// Reported
type SaveOptions = { id: string; name: string };
export function save(options: SaveOptions): void {}

// Expected
export function save(options: { id: string; name: string }): void {}
```

Four or more properties stay named: see
[name-large-inline-object-type](name-large-inline-object-type.md).

## Repair

- **Positional:** destructure one object parameter, or name it `options`,
  and rewrite each call in this file to pass an object literal. When the
  function is a callback or exported, it is not reported here.
- **One property:** take the value as the only parameter and pass it at each
  call.
- **Name:** rename the parameter. No call changes.
- **Alias:** move the object type into the parameter annotation and delete
  the alias. Keep the alias when another file is about to reuse it, and
  export it then.

A reasoned disable is right when a well-known contract fixes the signature,
such as a comparator or a reducer callback that the code also calls
directly.

## Not checked here

Exported functions and module members keep their signatures in this rule,
since changing them needs evidence from every file that calls them.
