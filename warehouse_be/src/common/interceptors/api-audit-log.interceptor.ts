import {
  CallHandler,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { AuditLogService } from '../../modules/modules-system/audit-log/audit-log.service';
import { sanitizeData, sanitizeEndpoint } from '../helpers/sanitizer.helper';

interface AuthenticatedUser {
  id?: string | bigint | number;
  email?: string;
  username?: string;
}

@Injectable()
export class ApiAuditLogInterceptor implements NestInterceptor {
  constructor(private readonly auditLogService: AuditLogService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: AuthenticatedUser }>();
    const res = http.getResponse<Response>();

    const endpoint = sanitizeEndpoint(req.originalUrl || req.url);
    const pathname = (req.path || endpoint.split('?')[0])
      .replace(/\/$/, '')
      .toLowerCase();
    if (['GET', 'HEAD'].includes(req.method) && pathname === '/api/health') {
      return next.handle();
    }

    const omitResponseBody =
      req.method === 'GET' && pathname === '/api/audit-logs';
    const startTime = Date.now();
    const method = req.method;
    const action = `${method} ${req.route?.path || endpoint}`;
    const ipAddress =
      (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'] as string;

    const sanitizedParams = sanitizeData(req.query || {});
    const sanitizedBody = sanitizeData(req.body || {});

    return next.handle().pipe(
      tap((data) => {
        const executionTimeMs = Date.now() - startTime;
        const statusCode = res.statusCode || 200;
        const user = req.user;
        const userId = user?.id ? BigInt(user.id) : null;
        const userEmail = user?.email || null;
        const sanitizedResponse = omitResponseBody
          ? undefined
          : sanitizeData(data);

        this.auditLogService
          .createLog({
            userId,
            userEmail,
            action,
            method,
            endpoint,
            ipAddress,
            userAgent,
            statusCode,
            executionTimeMs,
            requestParams: sanitizedParams,
            requestBody: sanitizedBody,
            responseBody: sanitizedResponse,
          })
          .catch(() => {});
      }),
      catchError((err: unknown) => {
        const executionTimeMs = Date.now() - startTime;
        const statusCode =
          err instanceof HttpException
            ? err.getStatus()
            : HttpStatus.INTERNAL_SERVER_ERROR;
        const errorMessage = (err as Error)?.message || 'Internal server error';
        const user = req.user;
        const userId = user?.id ? BigInt(user.id) : null;
        const userEmail = user?.email || null;

        this.auditLogService
          .createLog({
            userId,
            userEmail,
            action,
            method,
            endpoint,
            ipAddress,
            userAgent,
            statusCode,
            executionTimeMs,
            requestParams: sanitizedParams,
            requestBody: sanitizedBody,
            errorMessage,
          })
          .catch(() => {});

        throw err;
      }),
    );
  }
}
