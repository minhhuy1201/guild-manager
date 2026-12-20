import { updateGuestSchema } from '@guild/shared/schemas';
import { createZodDto } from 'nestjs-zod';

/**
 * Body of the edit-Guest request.
 * Shares its schema with the frontend (packages/shared/schemas) so the two cannot drift.
 */
export class UpdateGuestDto extends createZodDto(updateGuestSchema) {}
