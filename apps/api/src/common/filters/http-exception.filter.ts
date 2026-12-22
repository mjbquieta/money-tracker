import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiErrorResponse } from '../interfaces/api-response.interface';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object') {
        const resp = exceptionResponse as Record<string, unknown>;
        message = (resp.message as string | string[]) || message;
        error = (resp.error as string) || exception.name;
      }
    } else if (exception instanceof Error) {
      const errorWithStatus = exception as Error & {
        status?: unknown;
        statusCode?: unknown;
      };
      const numericStatus =
        typeof errorWithStatus.status === 'number'
          ? errorWithStatus.status
          : typeof errorWithStatus.statusCode === 'number'
            ? errorWithStatus.statusCode
            : null;

      if (numericStatus !== null && numericStatus >= 400 && numericStatus < 600) {
        statusCode = numericStatus;
        message = exception.message || message;
        error = exception.name || HttpStatus[statusCode] || error;
        if (statusCode >= 500) {
          this.logger.error(
            `Unhandled exception: ${exception.message}`,
            exception.stack,
          );
        }
      } else {
        message = exception.message;
        this.logger.error(
          `Unhandled exception: ${exception.message}`,
          exception.stack,
        );
      }
    }

    const errorResponse: ApiErrorResponse = {
      error: {
        statusCode,
        message,
        error,
      },
      meta: {
        timestamp: new Date().toISOString(),
        path: request.url,
      },
    };

    response.status(statusCode).json(errorResponse);
  }
}
