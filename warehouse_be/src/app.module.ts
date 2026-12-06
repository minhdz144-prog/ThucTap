import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './modules/modules-system/prisma/prisma.module';
import { AuthModule } from './modules/modules-api/auth/auth.module';
import { TokenModule } from './modules/modules-system/token/token.module';

import { UserModule } from './modules/modules-api/user/user.module';
import { HealthModule } from './modules/modules-api/health/health.module';
import { InventoryModule } from './modules/modules-api/inventory/inventory.module';
import { MasterDataModule } from './modules/modules-api/master-data/master-data.module';
import { InboundModule } from './modules/modules-api/inbound/inbound.module';
import { RoleModule } from './modules/modules-api/role/role.module';
import { OutboundModule } from './modules/modules-api/outbound/outbound.module';
import { TransferModule } from './modules/modules-api/transfer/transfer.module';
import { ReportsModule } from './modules/modules-api/reports/reports.module';
import { CycleCountModule } from './modules/modules-api/cycle-count/cycle-count.module';
import { APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { NumericBoundaryValidationPipe } from './common/validation/numeric-boundary.pipe';
import { CamelCaseResponseInterceptor } from './common/interceptors/camel-case-response.interceptor';
import { GlobalAuditInterceptor } from './common/interceptors/global-audit.interceptor';
import { RequestContextModule } from './modules/modules-system/request-context/request-context.module';
import { AuditLogModule } from './modules/modules-system/audit-log/audit-log.module';
import { ApiAuditLogInterceptor } from './common/interceptors/api-audit-log.interceptor';

@Module({
  imports: [
    PrismaModule,
    RequestContextModule,
    AuditLogModule,
    AuthModule,
    TokenModule,
    UserModule,
    HealthModule,
    InventoryModule,
    MasterDataModule,
    InboundModule,
    RoleModule,
    OutboundModule,
    TransferModule,
    ReportsModule,
    CycleCountModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_PIPE,
      useFactory: () =>
        new NumericBoundaryValidationPipe({
          transform: true,
          transformOptions: { enableImplicitConversion: false },
          whitelist: true,
          forbidNonWhitelisted: true,
        }),
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: CamelCaseResponseInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: GlobalAuditInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ApiAuditLogInterceptor,
    },
  ],
})
export class AppModule {}
