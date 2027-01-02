import { eslintCompatPlugin } from "@oxlint/plugins";
import { classDeclarations } from "./rules/class-declarations.js";
import { collectionLoops } from "./rules/collection-loops.js";
import { componentPropsName } from "./rules/component-props-name.js";
import { earlyExitLoops } from "./rules/early-exit-loops.js";
import { errorClassSuffix } from "./rules/error-class-suffix.js";
import { exportKeyDocumentation } from "./rules/export-key-documentation.js";
import { exportKeyJsdoc } from "./rules/export-key-jsdoc.js";
import { functionBodyLineComments } from "./rules/function-body-line-comments.js";
import { functionLength } from "./rules/function-length.js";
import { functionSignatureShape } from "./rules/function-signature-shape.js";
import { handlerNames } from "./rules/handler-names.js";
import { helperDeclarationOrder } from "./rules/helper-declaration-order.js";
import { identifierNames } from "./rules/identifier-names.js";
import { jsxConditionalTernary } from "./rules/jsx-conditional-ternary.js";
import { moduleContextWitness } from "./rules/module-context-witness.js";
import { nameLargeInlineObjectType } from "./rules/name-large-inline-object-type.js";
import { namedEffectCallback } from "./rules/named-effect-callback.js";
import { nestedArrowFunctions } from "./rules/nested-arrow-functions.js";
import { noCommentEmDash } from "./rules/no-comment-em-dash.js";
import { noDoubleAssertion } from "./rules/no-double-assertion.js";
import { noJsxRenderHelper } from "./rules/no-jsx-render-helper.js";
import { noMainExportFileHeader } from "./rules/no-main-export-file-header.js";
import { noStatelessCreateModule } from "./rules/no-stateless-create-module.js";
import { noTautologicalTest } from "./rules/no-tautological-test.js";
import { noTranslationFunctionEscape } from "./rules/no-translation-function-escape.js";
import { objectTypeStyle } from "./rules/object-type-style.js";
import { optionalArrayCandidates } from "./rules/optional-array-candidates.js";
import { preferStringUnion } from "./rules/prefer-string-union.js";
import { privateHelperPrefix } from "./rules/private-helper-prefix.js";
import { propertyHelperCallbacks } from "./rules/property-helper-callbacks.js";
import { publicDocumentation } from "./rules/public-documentation.js";
import { requireDisableReason } from "./rules/require-disable-reason.js";
import { requireImperativeReason } from "./rules/require-imperative-reason.js";
import { singleLineShortJsdoc } from "./rules/single-line-short-jsdoc.js";
import { staticUiStyles } from "./rules/static-ui-styles.js";
import { straightLineObjectConstruction } from "./rules/straight-line-object-construction.js";
import { testDomEnvironmentDirective } from "./rules/test-dom-environment-directive.js";
import { topLevelFunctionDeclarations } from "./rules/top-level-function-declarations.js";
import { translatedDisplayCopy } from "./rules/translated-display-copy.js";

/**
 * Supplies Avandar rules as an Oxlint JavaScript plugin.
 * Use it, for example, in an Oxlint configuration's jsPlugins list.
 */
const plugin = eslintCompatPlugin({
  meta: { name: "@avandar/lint-typescript" },
  rules: {
    "static-ui-styles": staticUiStyles,
    "export-key-documentation": exportKeyDocumentation,
    "no-main-export-file-header": noMainExportFileHeader,
    "public-documentation": publicDocumentation,
    "no-comment-em-dash": noCommentEmDash,
    "function-body-line-comments": functionBodyLineComments,
    "single-line-short-jsdoc": singleLineShortJsdoc,
    "export-key-jsdoc": exportKeyJsdoc,
    "top-level-function-declarations": topLevelFunctionDeclarations,
    "nested-arrow-functions": nestedArrowFunctions,
    "no-stateless-create-module": noStatelessCreateModule,
    "no-tautological-test": noTautologicalTest,
    "named-effect-callback": namedEffectCallback,
    "translated-display-copy": translatedDisplayCopy,
    "no-translation-function-escape": noTranslationFunctionEscape,
    "no-jsx-render-helper": noJsxRenderHelper,
    "private-helper-prefix": privateHelperPrefix,
    "component-props-name": componentPropsName,
    "module-context-witness": moduleContextWitness,
    "jsx-conditional-ternary": jsxConditionalTernary,
    "property-helper-callbacks": propertyHelperCallbacks,
    "straight-line-object-construction": straightLineObjectConstruction,
    "optional-array-candidates": optionalArrayCandidates,
    "error-class-suffix": errorClassSuffix,
    "require-disable-reason": requireDisableReason,
    "test-dom-environment-directive": testDomEnvironmentDirective,
    "function-length": functionLength,
    "collection-loops": collectionLoops,
    "early-exit-loops": earlyExitLoops,
    "class-declarations": classDeclarations,
    "identifier-names": identifierNames,
    "handler-names": handlerNames,
    "object-type-style": objectTypeStyle,
    "helper-declaration-order": helperDeclarationOrder,
    "no-double-assertion": noDoubleAssertion,
    "prefer-string-union": preferStringUnion,
    "name-large-inline-object-type": nameLargeInlineObjectType,
    "function-signature-shape": functionSignatureShape,
    "require-imperative-reason": requireImperativeReason,
  },
});
export default plugin;
