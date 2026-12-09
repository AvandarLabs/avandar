import {
  describeRuleFixtures,
  makeSourceFromLines,
} from "./OxlintRuleTestHelpers";
import type { RuleFixture } from "./OxlintRuleTestHelpers";

function _buildReport(
  options: Readonly<{ line: number; helper: string; user: string }>,
): string {
  return [
    `${options.line}: avlint-ts-022: Declare a helper above the first export`,
    `that uses it. ${options.helper} is declared below ${options.user},`,
    `which uses it. Move ${options.helper} above ${options.user}.`,
    "See packages/lint/docs/rules/helper-declaration-order.md.",
  ].join(" ");
}

const FORMAT_TOTAL_HELPER: readonly string[] = [
  "function _formatTotal(total: number): string {",
  "  return total.toFixed(2);",
  "}",
];
const FORMAT_INVOICE_EXPORT: readonly string[] = [
  "export function formatInvoice(total: number): string {",
  "  return `Total: ${_formatTotal(total)}`;",
  "}",
];
const FORMAT_INVOICE_REPORT: string = _buildReport({
  line: 5,
  helper: "`_formatTotal`",
  user: "`formatInvoice`",
});

const REPORTED_FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/below/formatInvoice.ts",
    source: makeSourceFromLines([
      ...FORMAT_INVOICE_EXPORT,
      "",
      ...FORMAT_TOTAL_HELPER,
    ]),
    reports: [FORMAT_INVOICE_REPORT],
  },
  {
    path: "src/arrow/formatInvoice.ts",
    source: makeSourceFromLines([
      ...FORMAT_INVOICE_EXPORT,
      "",
      "const _formatTotal = (total: number): string => {",
      "  return total.toFixed(2);",
      "};",
    ]),
    reports: [FORMAT_INVOICE_REPORT],
  },
  {
    path: "src/transitive/formatInvoice.ts",
    source: makeSourceFromLines([
      "function _formatLine(total: number): string {",
      "  return `Total: ${_formatTotal(total)}`;",
      "}",
      "",
      "export function formatInvoice(total: number): string {",
      "  return _formatLine(total);",
      "}",
      "",
      ...FORMAT_TOTAL_HELPER,
    ]),
    reports: [
      _buildReport({
        line: 9,
        helper: "`_formatTotal`",
        user: "`formatInvoice`",
      }),
    ],
  },
  {
    path: "src/sharedBetween/formatInvoice.ts",
    source: makeSourceFromLines([
      ...FORMAT_INVOICE_EXPORT,
      "",
      ...FORMAT_TOTAL_HELPER,
      "",
      "export function formatReceipt(total: number): string {",
      "  return `Paid: ${_formatTotal(total)}`;",
      "}",
    ]),
    reports: [FORMAT_INVOICE_REPORT],
  },
  {
    path: "src/singleExport/anything.ts",
    source: makeSourceFromLines([
      "export type Invoice = { total: number };",
      "",
      "export function formatInvoice(invoice: Invoice): string {",
      "  return _formatTotal(invoice.total);",
      "}",
      "",
      ...FORMAT_TOTAL_HELPER,
    ]),
    reports: [
      _buildReport({
        line: 7,
        helper: "`_formatTotal`",
        user: "`formatInvoice`",
      }),
    ],
  },
  {
    path: "src/module/InvoiceFormat.ts",
    source: makeSourceFromLines([
      "export const InvoiceFormat = { total: _formatTotal };",
      "",
      ...FORMAT_TOTAL_HELPER,
    ]),
    reports: [
      _buildReport({
        line: 3,
        helper: "`_formatTotal`",
        user: "`InvoiceFormat`",
      }),
    ],
  },
  {
    path: "src/default/formatInvoice.ts",
    source: makeSourceFromLines([
      "export default function (total: number): string {",
      "  return _formatTotal(total);",
      "}",
      "",
      ...FORMAT_TOTAL_HELPER,
    ]),
    reports: [
      _buildReport({
        line: 5,
        helper: "`_formatTotal`",
        user: "the default export",
      }),
    ],
  },
  {
    path: "src/defaultName/formatInvoice.ts",
    source: makeSourceFromLines([
      "function formatInvoice(total: number): string {",
      "  return _formatTotal(total);",
      "}",
      "",
      ...FORMAT_TOTAL_HELPER,
      "",
      "export default formatInvoice;",
    ]),
    reports: [FORMAT_INVOICE_REPORT],
  },
  {
    path: "src/specifier/formatInvoice.ts",
    source: makeSourceFromLines([
      "function formatInvoice(total: number): string {",
      "  return _formatTotal(total);",
      "}",
      "",
      ...FORMAT_TOTAL_HELPER,
      "",
      "export { formatInvoice };",
    ]),
    reports: [
      _buildReport({
        line: 5,
        helper: "`_formatTotal`",
        user: "`formatInvoice`",
      }),
    ],
  },
  {
    path: "src/renamed/formatInvoice.ts",
    source: makeSourceFromLines([
      "function format(total: number): string {",
      "  return _formatTotal(total);",
      "}",
      "",
      ...FORMAT_TOTAL_HELPER,
      "",
      "export const VERSION = 1;",
      "export { format as formatInvoice };",
    ]),
    reports: [
      _buildReport({ line: 5, helper: "`_formatTotal`", user: "`format`" }),
    ],
  },
  {
    path: "src/component/InvoiceCard.tsx",
    source: makeSourceFromLines([
      "export function InvoiceCard(): React.JSX.Element {",
      "  return <Total />;",
      "}",
      "",
      "function Total(): React.JSX.Element {",
      "  return <p>1</p>;",
      "}",
    ]),
    reports: [
      _buildReport({ line: 5, helper: "`Total`", user: "`InvoiceCard`" }),
    ],
  },
  {
    path: "src/plain/formatInvoice.js",
    source: makeSourceFromLines([
      "export function formatInvoice(total) {",
      "  return _formatTotal(total);",
      "}",
      "",
      "function _formatTotal(total) {",
      "  return total.toFixed(2);",
      "}",
    ]),
    reports: [FORMAT_INVOICE_REPORT],
  },
];

const ACCEPTED_FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/above/formatInvoice.ts",
    source: makeSourceFromLines([
      ...FORMAT_TOTAL_HELPER,
      "",
      ...FORMAT_INVOICE_EXPORT,
    ]),
    reports: [],
  },
  {
    path: "src/sharedAbove/formatInvoice.ts",
    source: makeSourceFromLines([
      ...FORMAT_TOTAL_HELPER,
      "",
      ...FORMAT_INVOICE_EXPORT,
      "",
      "export function formatReceipt(total: number): string {",
      "  return `Paid: ${_formatTotal(total)}`;",
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/noEntryPoint/invoiceHelpers.ts",
    source: makeSourceFromLines([
      ...FORMAT_INVOICE_EXPORT,
      "",
      ...FORMAT_TOTAL_HELPER,
      "",
      "export function formatReceipt(total: number): string {",
      "  return `Paid: ${_formatPaid(total)}`;",
      "}",
      "",
      "function _formatPaid(total: number): string {",
      "  return total.toFixed(0);",
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/starExport/anything.ts",
    source: makeSourceFromLines([
      'export * from "./other";',
      "",
      ...FORMAT_INVOICE_EXPORT,
      "",
      ...FORMAT_TOTAL_HELPER,
    ]),
    reports: [],
  },
  {
    path: "src/recursion/isEven.ts",
    source: makeSourceFromLines([
      "export function isEven(value: number): boolean {",
      "  return value === 0 ? true : _isOdd(value - 1);",
      "}",
      "",
      "function _isOdd(value: number): boolean {",
      "  return value === 0 ? false : isEven(value - 1);",
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/unusedByExports/run.ts",
    source: makeSourceFromLines([
      "export function run(): number {",
      "  return 1;",
      "}",
      "",
      "_setUp();",
      "",
      "function _setUp(): void {",
      '  console.log("ready");',
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/noExports/formatInvoice.test.ts",
    source: makeSourceFromLines([
      'it("formats", () => {',
      '  expect(_formatTotal(1)).toBe("1.00");',
      "});",
      "",
      ...FORMAT_TOTAL_HELPER,
    ]),
    reports: [],
  },
  {
    path: "src/declarations/formatInvoice.d.ts",
    source: makeSourceFromLines([
      "export declare function formatInvoice(total: number): string;",
    ]),
    reports: [],
  },
];

describeRuleFixtures({
  ruleName: "helper-declaration-order",
  pageName: "helper-declaration-order",
  fixtures: [...REPORTED_FIXTURES, ...ACCEPTED_FIXTURES],
});
