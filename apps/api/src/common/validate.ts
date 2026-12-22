import type { z } from 'zod';
import { ERROR_CODES } from '@taskflow/contracts';
import { ApiException } from './api-exception.js';

/** Validates input with the shared Zod schema; failures become a 400 in the uniform error format. */
export function validate<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiException(400, ERROR_CODES.validation, 'Validation failed', 'errors.validation', {
      issues: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  return result.data;
}
