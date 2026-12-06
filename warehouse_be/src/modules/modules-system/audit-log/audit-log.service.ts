import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { QueryAuditLogDto } from './dto/query-audit-log.dto';

export interface CreateAuditLogData {
  userId?: bigint | null;
  userEmail?: string | null;
  action: string;
  method: string;
  endpoint: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  statusCode: number;
  executionTimeMs: number;
  requestParams?: unknown;
  requestBody?: unknown;
  responseBody?: unknown;
  errorMessage?: string | null;
}

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Asynchronously writes an audit log entry to the database.
   * Catches errors internally to prevent blocking API request/response flow.
   */
  async createLog(data: CreateAuditLogData): Promise<void> {
    try {
      await this.prisma.audit_logs.create({
        data: {
          user_id: data.userId ?? null,
          user_email: data.userEmail ?? null,
          action: data.action,
          method: data.method,
          endpoint: data.endpoint,
          ip_address: data.ipAddress ?? null,
          user_agent: data.userAgent ?? null,
          status_code: data.statusCode,
          execution_time_ms: data.executionTimeMs,
          request_params:
            data.requestParams !== undefined
              ? (data.requestParams as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          request_body:
            data.requestBody !== undefined
              ? (data.requestBody as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          response_body:
            data.responseBody !== undefined
              ? (data.responseBody as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          error_message: data.errorMessage ?? null,
        },
      });
    } catch (err) {
      this.logger.error(`Failed to write audit log: ${(err as Error).message}`);
    }
  }

  /**
   * Query system audit logs with pagination and filters.
   */
  async getAuditLogs(query: QueryAuditLogDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;

    const where: Prisma.audit_logsWhereInput = {};

    if (query.userId) {
      where.user_id = BigInt(query.userId);
    }

    if (query.method) {
      where.method = { equals: query.method.toUpperCase() };
    }

    if (query.statusCode) {
      where.status_code = query.statusCode;
    }

    if (query.fromDate || query.toDate) {
      where.created_at = {};
      if (query.fromDate) {
        where.created_at.gte = new Date(query.fromDate);
      }
      if (query.toDate) {
        where.created_at.lte = new Date(query.toDate);
      }
    }

    const [total, items, errorCount, aggregate] = await Promise.all([
      this.prisma.audit_logs.count({ where }),
      this.prisma.audit_logs.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.audit_logs.count({
        where: { AND: [where, { status_code: { gte: 400 } }] },
      }),
      this.prisma.audit_logs.aggregate({
        where,
        _avg: { execution_time_ms: true },
      }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      summary: {
        totalLogs: total,
        successLogs: total - errorCount,
        errorLogs: errorCount,
        avgExecutionTimeMs: Math.round(aggregate._avg.execution_time_ms || 0),
      },
      items: items.map((log) => ({
        id: log.id.toString(),
        userId: log.user_id ? log.user_id.toString() : null,
        userEmail: log.user_email,
        action: log.action,
        method: log.method,
        endpoint: log.endpoint,
        ipAddress: log.ip_address,
        userAgent: log.user_agent,
        statusCode: log.status_code,
        executionTimeMs: log.execution_time_ms,
        requestParams: log.request_params,
        requestBody: log.request_body,
        responseBody: log.response_body,
        errorMessage: log.error_message,
        createdAt: log.created_at.toISOString(),
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }
}
