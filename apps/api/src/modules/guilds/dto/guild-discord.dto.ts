import {
  classRolesSchema,
  updateGuildDiscordConfigSchema,
} from '@guild/shared/schemas';
import { createZodDto } from 'nestjs-zod';

/** Body of PUT /guilds/discord: the active Guild's role, seven channels and class channels. */
export class UpdateGuildDiscordConfigDto extends createZodDto(
  updateGuildDiscordConfigSchema,
) {}

/** Body of PUT /guilds/class-roles: the role of each class. */
export class ClassRolesDto extends createZodDto(classRolesSchema) {}
