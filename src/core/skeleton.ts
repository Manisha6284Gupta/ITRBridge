// Task 12: schema-driven full skeleton. Draft-04 schemas compose via local
// $ref and allOf wrappers; this walker instantiates EVERY property under the
// ITR envelope so the utility never renders a schedule blank from a totals-only
// object. Rules (plan Task 12): object → {}, array → [], enum → first member,
// number/integer → 0, string → "", boolean → false; every required key is
// added (null when its schema is absent). The walker never mutates the schema.
type JsonSchema = Record<string, unknown>;

export type FormName = 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Merge allOf skeletons: objects merge recursively, scalars take the later definition. */
function mergeSkeletons(a: unknown, b: unknown): unknown {
  if (a === undefined) return b;
  if (b === undefined) return a;
  if (isObject(a) && isObject(b)) {
    const merged: Record<string, unknown> = { ...a };
    for (const [key, value] of Object.entries(b)) {
      merged[key] = mergeSkeletons(merged[key], value);
    }
    return merged;
  }
  return b;
}

function resolveRef(ref: string, root: JsonSchema): JsonSchema {
  if (!ref.startsWith('#/')) throw new Error(`Unsupported $ref "${ref}" (only local refs are allowed).`);
  let node: unknown = root;
  for (const part of ref.slice(2).split('/')) {
    if (!isObject(node)) throw new Error(`Unresolvable $ref "${ref}".`);
    node = node[part];
  }
  if (!isObject(node)) throw new Error(`Unresolvable $ref "${ref}".`);
  return node;
}

function instantiate(node: JsonSchema, root: JsonSchema, stack: Set<string>): unknown {
  if (typeof node.$ref === 'string') {
    const ref = node.$ref;
    if (stack.has(ref)) return {}; // self-referencing definition: terminate
    const target = resolveRef(ref, root);
    stack.add(ref);
    try {
      return instantiate(target, root, stack);
    } finally {
      stack.delete(ref);
    }
  }

  if (Array.isArray(node.allOf)) {
    let merged: unknown;
    for (const sub of node.allOf) {
      if (!isObject(sub)) continue;
      merged = mergeSkeletons(merged, instantiate(sub, root, stack));
    }
    // allOf often wraps a scalar definition beside its own keywords; only a
    // node with its own shape contributes a second skeleton.
    const hasOwnShape = node.type !== undefined
      || node.properties !== undefined
      || node.enum !== undefined
      || node.items !== undefined
      || node.oneOf !== undefined
      || node.anyOf !== undefined;
    const own = hasOwnShape ? instantiateType(node, root, stack) : undefined;
    return mergeSkeletons(merged, own);
  }

  return instantiateType(node, root, stack);
}

function instantiateType(node: JsonSchema, root: JsonSchema, stack: Set<string>): unknown {
  if (Array.isArray(node.enum)) {
    // Never make a statutory/declaration claim by default. Prefer the schema
    // default, then a neutral NA/N; otherwise leave a string enum empty (L1
    // blocks until a real writer fills it) or 0 for numeric enums.
    if (node.default !== undefined && node.enum.includes(node.default)) return node.default;
    if (node.enum.includes('NA')) return 'NA';
    if (node.enum.includes('N')) return 'N';
    return typeof node.enum[0] === 'number' ? 0 : '';
  }
  if (Array.isArray(node.oneOf) && isObject(node.oneOf[0])) {
    return instantiate(node.oneOf[0] as JsonSchema, root, stack);
  }
  if (Array.isArray(node.anyOf) && isObject(node.anyOf[0])) {
    return instantiate(node.anyOf[0] as JsonSchema, root, stack);
  }

  const declared = Array.isArray(node.type) ? node.type : [node.type];
  const type = declared.find((entry) => entry !== 'null') ?? declared[0];

  if (type === 'object' || (type === undefined && isObject(node.properties))) {
    const out: Record<string, unknown> = {};
    const properties = isObject(node.properties) ? node.properties : {};
    for (const [key, child] of Object.entries(properties)) {
      if (isObject(child)) out[key] = instantiate(child, root, stack);
    }
    if (Array.isArray(node.required)) {
      for (const key of node.required) {
        if (typeof key === 'string' && !(key in out)) out[key] = null;
      }
    }
    return out;
  }
  if (type === 'array') return [];
  if (type === 'integer' || type === 'number') return 0;
  if (type === 'boolean') return false;
  if (type === 'string') return '';
  if (isObject(node.properties)) {
    return instantiateType({ ...node, type: 'object' }, root, stack);
  }
  return {};
}

/**
 * Build the full import skeleton for one ITR form. The result always has the
 * `{ ITR: { ITR<n>: {…} } }` envelope the utility expects; a schema that does
 * not carry the requested form is a loud error.
 */
export function buildSkeleton(schema: JsonSchema, form: FormName): object {
  const skeleton = instantiate(schema, schema, new Set<string>());
  const itrKey = form.replace('-', '');
  const itrEnvelope = isObject(skeleton) && isObject(skeleton.ITR) ? skeleton.ITR : undefined;
  if (!itrEnvelope || !(itrKey in itrEnvelope)) {
    throw new Error(`Schema does not carry ${itrKey} under ITR (requested ${form}).`);
  }
  return skeleton as object;
}
