// Task 21: L1 schema gate. ajv@6 runs the official draft-04 schema over the
// compiled form, all errors at once, with no coercion, defaulting or pruning.
// The walker skeleton is deliberately rejected until real writers fill every
// schema constraint; a broken local $ref throws instead of silently passing.
import Ajv from 'ajv';
import draft04 from 'ajv/lib/refs/json-schema-draft-04.json';

export interface L1Error {
  /** Dotted path inside the compiled form; "(root)" for an envelope error. */
  path: string;
  message: string;
}

export interface L1Result {
  pass: boolean;
  errors: L1Error[];
}

const ajv = new Ajv({ schemaId: 'id', meta: false, allErrors: true });
ajv.addMetaSchema(draft04);

/** Validate one compiled return against its official form schema. */
export function validateSchemaL1(compiled: object, schema: object): L1Result {
  const validate = ajv.compile(schema);
  const pass = validate(compiled) === true;
  const errors = (validate.errors ?? []).map((error) => ({
    path: error.dataPath ? error.dataPath.replace(/^\./, '') : '(root)',
    message: error.message ?? 'schema validation failed',
  }));
  return { pass, errors: pass ? [] : errors };
}
