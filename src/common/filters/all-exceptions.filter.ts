import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/**
 * Normalise toutes les erreurs HTTP (et erreurs inattendues) en un format JSON homogène
 * sans exposer les traces internes au client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : null;

    let message: string | string[] = 'Une erreur interne est survenue.';
    let error = 'Internal Server Error';

    const path = request.originalUrl || request.url;

    if (typeof exceptionResponse === 'string') {
      message = exceptionResponse;
      error = exception instanceof HttpException ? exception.name : error;
    } else if (exceptionResponse && typeof exceptionResponse === 'object') {
      const payload = exceptionResponse as Record<string, unknown>;
      if (typeof payload.message === 'string' || Array.isArray(payload.message)) {
        message = payload.message as string | string[];
      }
      if (typeof payload.error === 'string') {
        error = payload.error;
      }
    } else if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `Erreur non gérée sur ${request.method} ${path}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      statusCode: status,
      error,
      message,
      path,
      timestamp: new Date().toISOString(),
    });
  }
}
