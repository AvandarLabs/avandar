# no-tailwind-directives (avlint-ts-039)

This rule reports Tailwind `@tailwind`, `@apply`, `@config`, and `@screen` directives, including nested directives.

```css
/* Invalid */
.button { @apply px-4; }

/* Valid */
.button { padding-inline: 1rem; }
```

Replace a directive with ordinary CSS when its behavior can be preserved. Inspect consumers and generated output before removing an entry directive. Removing a reset directive can change default button, list, and other element styling throughout the application. An automatic edit cannot establish equivalent behavior or identify every dependency.

If an entry directive remains necessary, retain it with a specific reason explaining the demonstrated dependency. Use a reasoned next-line disable only for that directive, and verify rendered behavior when changing it:

```css
/* stylelint-disable-next-line avandar/no-tailwind-directives -- Required reset for existing button defaults */
@tailwind base;
```
