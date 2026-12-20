import { completeRegistrationSchema } from '@guild/shared/schemas';
import { createZodDto } from 'nestjs-zod';

/**
 * Body of the "Hoàn tất hồ sơ" request.
 * Shares its schema with the frontend (packages/shared/schemas) so the two cannot drift.
 */
export class CompleteRegistrationDto extends createZodDto(
  completeRegistrationSchema,
) {}
