import { povMineQuerySchema } from '@guild/shared/schemas';
import { createZodDto } from 'nestjs-zod';

/** Query string of GET /povs/mine. */
export class PovMineQueryDto extends createZodDto(povMineQuerySchema) {}
