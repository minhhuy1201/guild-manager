import { createGuestSchema } from '@guild/shared/schemas';
import { createZodDto } from 'nestjs-zod';

/**
 * Body of the add-Guest request.
 * Shares its schema with the frontend (packages/shared/schemas) so the two cannot drift.
 */
export class CreateGuestDto extends createZodDto(createGuestSchema) {}
