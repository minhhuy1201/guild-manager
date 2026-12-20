import { z } from "zod";

import { GuildClass } from "../enums/guild-class.enum";

/** Max length of a Guest's name - the same limit as a member's name. */
export const GUEST_NAME_MAX_LENGTH = 50;

/** How many Guests one Guild may keep on its list. */
export const GUESTS_PER_GUILD_MAX = 50;

/** A Guest (a non-member fill-in on a scrim formation) as the API returns it. */
export const guestSchema = z.object({
  id: z.string(),
  name: z.string(),
  guildClass: z.enum(GuildClass),
});

export type Guest = z.infer<typeof guestSchema>;

/**
 * Body of POST /team-builder/guests. Names are unique within a Guild, case-insensitively after the
 * trim; the API enforces that, not this schema.
 */
export const createGuestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên khách.")
    .max(GUEST_NAME_MAX_LENGTH, `Tên khách tối đa ${GUEST_NAME_MAX_LENGTH} ký tự.`),
  guildClass: z.enum(GuildClass),
});

export type CreateGuestInput = z.infer<typeof createGuestSchema>;

/** Body of PATCH /team-builder/guests/:id - the name, the class, or both. */
export const updateGuestSchema = createGuestSchema
  .partial()
  .refine(
    (input) => input.name !== undefined || input.guildClass !== undefined,
    { message: "Chưa có gì để sửa." },
  );

export type UpdateGuestInput = z.infer<typeof updateGuestSchema>;
