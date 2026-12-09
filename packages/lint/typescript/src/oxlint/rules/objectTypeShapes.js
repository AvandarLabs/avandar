const MEMBER_TYPES = new Set(["TSPropertySignature", "TSMethodSignature"]);
const WRAPPER_NAMES = new Set(["Readonly", "Partial", "Required"]);

/**
 * The property count at which an object type must be a named type alias.
 * Below it, a one-use options type is written inline.
 */
export const MINIMUM_NAMED_PROPERTIES = 4;

/**
 * Counts the property and method signatures of an object type literal,
 * leaving out index, call and construct signatures. Use it, for example, to
 * tell whether an inline object type is large enough to need a name.
 */
export function countObjectTypeProperties(typeLiteral) {
  return typeLiteral.members.filter((member) => {
    return MEMBER_TYPES.has(member.type);
  }).length;
}

/**
 * Returns the one type argument of a `Readonly`, `Partial` or `Required`
 * reference, or `undefined` for any other type. Use it, for example, to see
 * through the wrapper on a parameter's annotation.
 */
export function getWrappedTypeFromTypeNode(type) {
  const typeArguments = (type?.typeArguments ?? type?.typeParameters)?.params;
  return type?.type === "TSTypeReference" &&
    type.typeName.type === "Identifier" &&
    WRAPPER_NAMES.has(type.typeName.name) &&
    typeArguments?.length === 1
    ? typeArguments[0]
    : undefined;
}

/**
 * Returns the object type literal a type node writes, directly or wrapped in
 * `Readonly`, `Partial` or `Required`, or `undefined` for any other type.
 * Use it, for example, to read the inline shape of an options parameter.
 */
export function getObjectTypeLiteralFromTypeNode(type) {
  if (type?.type === "TSTypeLiteral") {
    return type;
  }
  const wrappedType = getWrappedTypeFromTypeNode(type);
  return wrappedType
    ? getObjectTypeLiteralFromTypeNode(wrappedType)
    : undefined;
}
