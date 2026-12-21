import { HttpException } from '@nestjs/common';
import type { ApiError } from '@taskflow/contracts';

/** An HTTP error with the uniform body {code, message, messageKey} (architecture §5.4). */
export class ApiException extends HttpException {
  constructor(status: number, code: string, message: string, messageKey: string, details?: Record<string, unknown>) {
    const body: ApiError = { code, message, messageKey, ...(details ? { details } : {}) };
    super(body, status);
  }
}
