import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiErrorResponse } from '@signage/shared-types';
import type { Request, Response } from 'express';

/** Gives every error the same body and keeps internal details out of responses. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const { statusCode, message, details } = describe(exception);

    if (statusCode >= 500) {
      this.logger.error(exception);
    }
    if (response.headersSent) {
      response.end();
      return;
    }

    const body: ApiErrorResponse = {
      statusCode,
      code: HttpStatus[statusCode] ?? 'ERROR',
      message,
      ...(details && { details }),
      path: request.originalUrl.split('?')[0] ?? '/',
      timestamp: new Date().toISOString(),
      ...(request.id !== undefined && { requestId: String(request.id) }),
    };
    response.status(statusCode).json(body);
  }
}

function describe(exception: unknown): Pick<ApiErrorResponse, 'statusCode' | 'message' | 'details'> {
  if (exception instanceof HttpException) {
    const statusCode = exception.getStatus();
    const payload = exception.getResponse();
    const message = typeof payload === 'object' && 'message' in payload ? payload.message : payload;

    // ValidationPipe reports its failures as an array.
    if (Array.isArray(message)) {
      return { statusCode, message: 'Validation failed', details: message.map(String) };
    }
    return { statusCode, message: typeof message === 'string' ? message : exception.message };
  }
  return { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal server error' };
}
