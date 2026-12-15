import { povHiddenSchema } from '@guild/shared/schemas';
import { createZodDto } from 'nestjs-zod';

/** Body of PUT /povs/:id/hidden. */
export class PovHiddenDto extends createZodDto(povHiddenSchema) {}
