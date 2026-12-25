import { bondChangeSchema } from '@guild/shared/schemas';
import { createZodDto } from 'nestjs-zod';

/** Body of a save on another member's Bonds. */
export class BondChangeDto extends createZodDto(bondChangeSchema) {}
