import { z } from 'zod';
import { ERROR_CODES } from '@taskflow/contracts';
import { ApiException } from './api-exception.js';

export function notFound(): ApiException {
  return new ApiException(404, ERROR_CODES.notFound, 'Not found', 'errors.notFound');
}

const uuid = z.string().uuid();
/** An id from the URL. Anything that is not a UUID cannot exist, so it is a 404. */
export function parseId(value: string): string {
  if (!uuid.safeParse(value).success) throw notFound();
  return value;
}
