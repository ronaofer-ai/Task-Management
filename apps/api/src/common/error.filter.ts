import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { ERROR_CODES, type ApiError } from '@taskflow/contracts';

const byStatus: Record<number, { code: string; messageKey: string }> = {
  400: { code: ERROR_CODES.validation, messageKey: 'errors.validation' },
  401: { code: ERROR_CODES.unauthenticated, messageKey: 'errors.unauthenticated' },
  403: { code: ERROR_CODES.forbidden, messageKey: 'errors.forbidden' },
  404: { code: ERROR_CODES.notFound, messageKey: 'errors.notFound' },
};

/** Every error leaves the API as {code, message, messageKey}. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('ErrorFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();
      if (raw && typeof raw === 'object' && 'code' in raw && 'messageKey' in raw) {
        res.status(status).json(raw);
        return;
      }
      const mapped = byStatus[status] ?? { code: ERROR_CODES.internal, messageKey: 'errors.internal' };
      const body: ApiError = { ...mapped, message: exception.message };
      res.status(status).json(body);
      return;
    }
    this.logger.error(exception);
    const body: ApiError = { code: ERROR_CODES.internal, message: 'Internal error', messageKey: 'errors.internal' };
    res.status(500).json(body);
  }
}
