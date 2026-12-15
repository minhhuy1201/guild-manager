import { povSubmitSchema } from '@guild/shared/schemas';
import { createZodDto } from 'nestjs-zod';

/** Body of POST /povs. */
export class SubmitPovDto extends createZodDto(povSubmitSchema) {}
