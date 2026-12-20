import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';

import { AuditInterceptor, AuditSink } from '../../common';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';

/**
 * The "Nhật ký". Registers the global interceptor that logs every successful write of a high role;
 * the sink it and the exception filter write through is `AuditService`.
 */
@Module({
  controllers: [AuditController],
  providers: [
    AuditService,
    { provide: AuditSink, useExisting: AuditService },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
  exports: [AuditService, AuditSink],
})
export class AuditModule {}
