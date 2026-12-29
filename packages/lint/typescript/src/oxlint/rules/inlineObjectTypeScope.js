const THIS_TYPES = new Set(["TSThisType", "ThisExpression"]);

function _isWithin({ inner, outer }) {
  return inner.range[0] >= outer.range[0] && inner.range[1] <= outer.range[1];
}

function _isNodeOrDescendant({ node, ancestor }) {
  if (!node) {
    return false;
  }
  return (
    node === ancestor || _isNodeOrDescendant({ node: node.parent, ancestor })
  );
}

function _isScopeInChain({ scope, chainStart }) {
  if (!chainStart) {
    return false;
  }
  return (
    chainStart === scope ||
    _isScopeInChain({ scope, chainStart: chainStart.upper })
  );
}

function _findVariable({ scope, name, isTypeReference }) {
  if (!scope) {
    return undefined;
  }
  const variable = scope.set.get(name);
  const matches = isTypeReference
    ? variable?.isTypeVariable
    : variable?.isValueVariable;
  return matches
    ? variable
    : _findVariable({ scope: scope.upper, name, isTypeReference });
}

function _getReferenceDefinitions(reference) {
  return (
    reference.resolved?.defs.filter((definition) => {
      return reference.isTypeReference
        ? definition.isTypeDefinition
        : definition.isVariableDefinition;
    }) ?? []
  );
}

function _refersToParameter({ reference, parameter }) {
  return _getReferenceDefinitions(reference).some((definition) => {
    return definition.node === parameter;
  });
}

/**
 * Tells whether a reference's name, looked up from `scope`, finds the same
 * declaration. A class declaration binds its name both inside the class and
 * around it.
 */
function _isSameDeclarationFrom({ reference, scope }) {
  const variable = reference.resolved;
  const found = _findVariable({
    scope,
    name: variable.name,
    isTypeReference: reference.isTypeReference,
  });
  return (
    found === variable ||
    _getReferenceDefinitions(reference).some((definition) => {
      return found?.defs.some((candidate) => {
        return candidate.node === definition.node;
      });
    })
  );
}

/**
 * Returns the scope a declaration placed directly above `statement` would
 * belong to: the first scope outward from `node` that `statement` does not
 * itself create or contain.
 */
export function getInsertionScope({ sourceCode, node, statement }) {
  const climb = (scope) => {
    return scope &&
      _isNodeOrDescendant({ node: scope.block, ancestor: statement })
      ? climb(scope.upper)
      : scope;
  };
  return climb(sourceCode.getScope(node));
}

function _getDeclaredTypeParameter(reference) {
  const [definition, ...otherDefinitions] = _getReferenceDefinitions(reference);
  return reference.isTypeReference &&
    !otherDefinitions.length &&
    definition?.node.type === "TSTypeParameter" &&
    definition.node.parent.type === "TSTypeParameterDeclaration"
    ? definition.node
    : undefined;
}

function _getReferencesWithin({ sourceCode, node }) {
  return sourceCode.scopeManager.scopes.flatMap((scope) => {
    return scope.references.filter((reference) => {
      return _isWithin({ inner: reference.identifier, outer: node });
    });
  });
}

/** Checks the scope chain for unresolved references, including `arguments`. */
function _hasSameUnresolvedBinding({ reference, insertionScope }) {
  const lookup = {
    name: reference.identifier.name,
    isTypeReference: reference.isTypeReference,
  };
  return (
    _findVariable({ ...lookup, scope: reference.from }) ===
    _findVariable({ ...lookup, scope: insertionScope })
  );
}

/**
 * Lists the type parameters that the names written inside `node` need from
 * between `node` and the insertion scope, or returns `undefined` when a name
 * cannot be passed along. A name that is unresolved, declared inside `node`,
 * or visible from the insertion scope already means the same thing there.
 * A function's or class's type parameter can be passed to the alias.
 * Anything else in between, such as a parameter read by `typeof`, or an
 * `infer` or mapped-type key from an enclosing type, exists only where
 * `node` is written.
 */
function _getNeededTypeParameters({ sourceCode, node, insertionScope }) {
  const hasThis = sourceCode.getTokens(node).some((token) => {
    return (
      token.value === "this" &&
      THIS_TYPES.has(sourceCode.getNodeByRangeIndex(token.range[0])?.type)
    );
  });
  if (hasThis) {
    return undefined;
  }
  const references = _getReferencesWithin({ sourceCode, node });
  const needed = references.map((reference) => {
    const variable = reference.resolved;
    if (!variable) {
      return _hasSameUnresolvedBinding({ reference, insertionScope })
        ? []
        : undefined;
    }
    const definitions = _getReferenceDefinitions(reference);
    if (
      _isScopeInChain({ scope: variable.scope, chainStart: insertionScope }) ||
      _isSameDeclarationFrom({ reference, scope: insertionScope }) ||
      (definitions.length > 0 &&
        definitions.every((definition) => {
          return _isWithin({ inner: definition.name, outer: node });
        }))
    ) {
      return [];
    }
    const parameter = _getDeclaredTypeParameter(reference);
    return parameter ? [parameter] : undefined;
  });
  return needed.includes(undefined) ? undefined : needed.flat();
}

function _closeOverConstraints({ sourceCode, insertionScope, found, pending }) {
  const [typeParameter, ...rest] = pending;
  if (!typeParameter) {
    return [...found].sort((first, second) => {
      return first.range[0] - second.range[0];
    });
  }
  const needed = typeParameter.constraint
    ? _getNeededTypeParameters({
        sourceCode,
        node: typeParameter.constraint,
        insertionScope,
      })
    : [];
  if (!needed) {
    return undefined;
  }
  const added = [...new Set(needed)].filter((candidate) => {
    return !found.has(candidate);
  });
  return _closeOverConstraints({
    sourceCode,
    insertionScope,
    found: new Set([...found, ...added]),
    pending: [...rest, ...added],
  });
}

function _isAvailableAtUse({ parameter, scope }) {
  const variable = _findVariable({
    scope,
    name: parameter.name.name,
    isTypeReference: true,
  });
  return variable?.defs.some((definition) => {
    return definition.node === parameter;
  });
}

function _getUnusedParameterName({ name, usedNames, suffix = 2 }) {
  const candidate = `${name}${suffix}`;
  return usedNames.has(candidate)
    ? _getUnusedParameterName({ name, usedNames, suffix: suffix + 1 })
    : candidate;
}

function _getMovedReferences({ sourceCode, node, typeParameters }) {
  const fragments = [
    node,
    ...typeParameters
      .map((parameter) => {
        return parameter.constraint;
      })
      .filter(Boolean),
  ];
  return fragments.flatMap((fragment) => {
    return _getReferencesWithin({ sourceCode, node: fragment }).filter(
      (reference) => {
        return (
          reference.isTypeReference &&
          !_getReferenceDefinitions(reference).some((definition) => {
            return _isWithin({ inner: definition.name, outer: fragment });
          })
        );
      },
    );
  });
}

/** Names alias parameters without capturing another moved type reference. */
function _getAliasParameterNames({ sourceCode, references, typeParameters }) {
  const usedNames = new Set(
    sourceCode.scopeManager.scopes.flatMap((scope) => {
      return [
        ...scope.set.keys(),
        ...scope.through.map((reference) => {
          return reference.identifier.name;
        }),
      ];
    }),
  );
  return typeParameters.map((parameter) => {
    const name = parameter.name.name;
    const wouldCapture = references.some((reference) => {
      return (
        reference.identifier.name === name &&
        !_refersToParameter({ reference, parameter })
      );
    });
    const aliasName = wouldCapture
      ? _getUnusedParameterName({ name, usedNames })
      : name;
    usedNames.add(aliasName);
    return { parameter, aliasName };
  });
}

/**
 * Returns the parameters and names an alias of `node` must take, or
 * undefined when a binding cannot move or cannot be passed at the use site.
 * This includes references used only by copied generic constraints.
 */
export function getAliasTypeParameters({ sourceCode, node, insertionScope }) {
  const needed = _getNeededTypeParameters({ sourceCode, node, insertionScope });
  const typeParameters =
    needed &&
    _closeOverConstraints({
      sourceCode,
      insertionScope,
      found: new Set(needed),
      pending: [...new Set(needed)],
    });
  const scope = sourceCode.getScope(node);
  if (
    !typeParameters ||
    !typeParameters.every((parameter) => {
      return _isAvailableAtUse({ parameter, scope });
    })
  ) {
    return undefined;
  }
  const references = _getMovedReferences({ sourceCode, node, typeParameters });
  const parameters = _getAliasParameterNames({
    sourceCode,
    references,
    typeParameters,
  });
  const renames = parameters.flatMap(({ parameter, aliasName }) => {
    return aliasName === parameter.name.name
      ? []
      : references
          .filter((reference) => {
            return _refersToParameter({ reference, parameter });
          })
          .map(({ identifier }) => {
            return { identifier, aliasName };
          });
  });
  return { parameters, renames };
}
