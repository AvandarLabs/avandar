# Name large inline object types

`avandar/name-large-inline-object-type` (avlint-ts-029) reports an object
type with five or more properties written inline in code instead of in a
named type. A named type keeps a long signature readable. `oxlint --fix`
extracts every literal whose alias name follows from the code and whose
meaning survives the move. The diagnostic guides manual repair for the rest,
which need a naming choice or cannot move as written.

```text
avlint-ts-029: Name object types that have five or more properties. This
inline object type has 5 properties. Extract it into a named type alias, such
as `Props` for a component's props or `<Function>Options` for an options
object. See packages/lint/docs/rules/name-large-inline-object-type.md.
```

## What `--fix` extracts

When the literal is a whole parameter annotation or the return type of a
named function or method, Oxlint moves it into a type alias directly above
the declaration, in the same scope, and names it by the convention:

| Position of the literal | Alias |
| --- | --- |
| First parameter of a component: a PascalCase function in a `.tsx` file | `Props` |
| A parameter of a constructor | `<Class>Options` |
| A parameter of any other function or method | `<Function>Options` |
| A return type | `<Function>Result` |

A named function is a function declaration, including a nested one, an
exported or default-exported one with a name, and an overload signature, or
an arrow function or function expression assigned directly to a variable.
A method is a class method, including a private, static or abstract one, a
class field holding a function, or an object literal's method or property
holding a function, under a plain or quoted name. `<Function>` is the
function's or method's name with its first letter capitalized and a leading
`_` dropped, so `_save` and `#save` get `SaveOptions`. `<Class>` is the
class's name, or for an anonymous class expression, the name of the variable
it is assigned to. A constructor's parameter property, such as
`private readonly options`, is extracted the same way.

Before `oxlint --fix`:

```ts
export function save(options: Readonly<{
  name: string;
  age: number;
  email: string;
  isAdmin: boolean;
  isActive: boolean;
}>): void {}
```

After `oxlint --fix`:

```ts
type SaveOptions = {
  name: string;
  age: number;
  email: string;
  isAdmin: boolean;
  isActive: boolean;
};

export function save(options: Readonly<SaveOptions>): void {}
```

### Wrappers and parameters

The literal may sit inside `Readonly<…>`, `Partial<…>` or `Required<…>`,
inside a return type's `Promise<…>`, or in a union with `null` or
`undefined`. The wrapper or union stays in the signature, so
`Promise<{ … }>` becomes `Promise<LoadResult>`. An object- or
array-destructured parameter and a parameter with a default value are
extracted the same way.

### Type parameters

A type parameter of the function, or of a method's class, that the literal
uses becomes a type parameter of the alias, and the signature passes it. So
does any type parameter that another one's constraint needs. Each keeps its
name and constraint. If a parameter name would capture a different type
reference in the alias, the alias parameter takes an unused numeric suffix.
The original signature still passes the original type parameter. `const`
and defaults are dropped: a type alias cannot take `const`, and the signature
always passes every argument.

```ts
// Before
export function pick<T, K extends keyof T>(options: {
  key: K;
  label: string;
  rank: number;
  isActive: boolean;
  isPublic: boolean;
}): void {}

// After
type PickOptions<T, K extends keyof T> = {
  key: K;
  label: string;
  rank: number;
  isActive: boolean;
  isPublic: boolean;
};

export function pick<T, K extends keyof T>(options: PickOptions<T, K>): void {}
```

### What moves with the literal

Any type may appear in the literal: imported and local types, globals,
`typeof` a value declared outside the function, a method's own class,
function types, including ones with a `this` parameter, methods, nested
literals, and conditional types whose `infer` bindings are declared and used
inside the literal. Scope analysis checks that every name in the literal
means the same thing above the declaration. Comments inside the
literal move with it, and its lines are reindented to the alias's
indentation unless a multiline string or template would change.

### Where the alias goes

The alias goes above the comments attached to the declaration, so the
function's JSDoc and its line directives stay with it. A legal notice, a
file pragma or a region directive such as `/* oxlint-disable */` stays above
the alias. Overload signatures stay together, with the alias above the first.
A nested function's alias goes in the enclosing block, so it stays private
to that block. A function in a `for` initializer gets its alias above the
loop, unless the literal uses a name the loop declares. A method's alias
goes above the statement holding its class or object literal, such as
`export class Store` or `export const api = { … }`.

Aliases bound for the same spot, such as those of several methods of one
class, or of one function's parameter and return type, go in one edit in
source order. Groups with overlapping edit ranges also share one edit, such
as a class's methods and a function declared inside one of those methods.
One `--fix` extracts them all. Each of those literals' reports carries that
edit. Oxlint applies it once, skips the other copies as
overlapping, and prints their reports again. A fresh run shows them fixed.

## What stays manual, and why

Each case below keeps the diagnostic without an edit. Each needs a choice
the code does not make, or would change what the code means.

**No name follows from the code.** The convention names a function's
options, its result and a component's props. It names nothing else, so
choosing a name takes judgement:

- a variable annotation, an `as` or `satisfies` assertion, a type argument,
  a type parameter constraint, or a function type annotation;
- an inline callback, or a function passed to a call such as
  `memo((props: { … }) => …)`, even when the call's result is assigned to a
  variable;
- a getter or setter, whose name says nothing about what the type holds, a
  constructor of an anonymous class that no variable names, and a member
  with a computed name such as `[key]`;
- an anonymous default export, a component's other parameters or its return
  type, a PascalCase function outside a `.tsx` file, which may or may not be
  a component, a PascalCase method, such as a component stored on an object,
  whose props `Props` does not name, and a name that is neither camelCase
  nor PascalCase, such as `save_person`;
- a literal nested in another type: an array element, a property of a
  smaller literal, a union with types other than `null` and `undefined`, or
  a branch or `extends` clause of a conditional type, which includes a
  literal holding an `infer` binding that its conditional's branches use.

**The name is taken.** An alias needs a name new to the file. When the
derived name is already declared or referenced anywhere in the file, or two
literals would get the same name, picking another name is a choice.
Examples are two large parameters of one function, `_save` beside `save`,
a `save` method in two classes, and two components in one file, which
[one-component-per-file](one-component-per-file.md) also reports.

**It cannot move with the same meaning.** Moving the literal must not change
what its names refer to:

```ts
export function save<T>(id: string): {
  key: typeof id;
  value: T;
  label: string;
  rank: number;
  isActive: boolean;
} {
  // ...
}
```

`T` can be passed to the alias, but `typeof id` cannot: `id` exists only
inside the signature. An implicit `arguments` binding is also local to its
function. Writing out the type these values have is a design choice. A
class expression's own name, as in `const Tree = class Node { … }`, exists
only inside the class. A `this` type or `typeof this` refers to where the
literal is written.

**A directive's target would change.** A line directive such as
`// @ts-expect-error` or `// oxlint-disable-next-line` that targets a line
the literal shares with other code may mean either one, so moving the
literal could orphan it. A region directive inside the literal, or between
the start of the declaration and the literal, such as one inside a class
body, would cover different code once the literal moves. A line directive at
the end of the previous line that targets the declaration's first line
would target the alias instead. The same concerns apply to copied type
parameter constraints. A next-node directive immediately before the literal
or a copied constraint has an ambiguous target once an alias replaces it.

**The alias could leak into the global scope.** A top-level declaration in a
script, a `.ts` or `.tsx` file with no `import` or `export`, is global. A
new alias there could collide with another file's declaration, which a
single-file lint cannot see. A nested function in a script is still
extracted, since its alias is block-scoped. `.mts` and `.cts` files are
always modules.

A project whose `tsconfig.json` sets `"moduleDetection": "force"` treats
every file as a module, so no file is a script. Set the rule's
`moduleDetection` option to `"force"` to match, and `--fix` extracts
top-level literals in files with no `import` or `export` too. The option
takes TypeScript's values, `"legacy"`, `"auto"` and `"force"`, and only
`"force"` changes what the rule does. The root `.oxlintrc.json` sets it,
because `tsconfig.base.json` does.

## Repair

- **Extract a type alias beside the function.** Name it after what it holds:
  `<Function>Options` for an options object, `<Function>Result` for a return
  shape. Keep `Readonly<...>` on the parameter, not on the alias.
- **Name a component's props `Props`.** A component's props are always their
  own `type Props`, whatever their size.
- **Name a value's type after what the value is.** For a variable or an
  assertion, extract a type such as `Person` for `const person: { … }`.
- **Reuse an existing type.** When the shape already exists, or a model
  namespace exports it, annotate with that type instead of a new alias.

## What is reported

An object type literal with five or more property or method signatures that
sits in code: a parameter, a return type, a variable, an assertion or
`satisfies`, a type argument, or a function's type parameter constraint,
including inside `Readonly<...>`, unions, arrays and function type
annotations. Index signatures do not count toward the five.

## Not reported

- A literal inside a type alias or interface, at any depth. It is already
  part of a named type.
- A literal nested in a larger inline literal that is reported. Naming the
  outer one names both.
- Ambient code: `declare` variables and functions, declaration files, and
  `declare module`, `declare global` or `declare namespace` blocks.

A reasoned disable is rarely right. The exception the convention allows is a
props type, which is named `Props` anyway.
