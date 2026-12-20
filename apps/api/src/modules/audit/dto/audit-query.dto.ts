import { auditQuerySchema } from '@guild/shared/schemas';
import { createZodDto } from 'nestjs-zod';

/** Query string of GET /audit. */
export class AuditQueryDto extends createZodDto(auditQuerySchema) {}
