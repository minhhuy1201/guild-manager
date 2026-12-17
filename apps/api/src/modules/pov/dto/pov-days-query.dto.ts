import { povDaysQuerySchema } from '@guild/shared/schemas';
import { createZodDto } from 'nestjs-zod';

/** Query string of GET /povs/days. */
export class PovDaysQueryDto extends createZodDto(povDaysQuerySchema) {}
