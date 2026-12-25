import { z } from 'zod';

import {
  COMMAND_OPTION_TYPE,
  INTERACTION_TYPE,
  MESSAGE_FLAG,
} from './discord.constants';

/**
 * These shapes stay in this module instead of `packages/shared`.
 *
 * The shared package owns the api ↔ web contract; this payload is defined by Discord and the web
 * app never touches it. Putting it there would claim ownership of a shape we only read.
 */
const discordUserSchema = z.object({ id: z.string().min(1) });

/**
 * Who triggered the interaction. Discord puts them under `member` in a server and under `user` in a
 * DM, and never sends both — so both are optional here and `callerDiscordId` reads out the one
 * that came.
 */
const invokerFields = {
  member: z.object({ user: discordUserSchema }).optional(),
  user: discordUserSchema.optional(),
};

/**
 * One filled-in option of a slash command. `value` is typed as a string because every option the bot
 * declares is a USER, a CHANNEL or a STRING, and Discord sends all three values as strings.
 */
const commandOptionSchema = z.object({
  name: z.string().min(1),
  value: z.string().min(1),
});

/**
 * A subcommand as Discord sends it: no `value` of its own, its filled-in options nested one level
 * down. A command with subcommands sends exactly one of these as its only top-level option.
 *
 * Discriminated by Discord's `type` tag, not by the absence of `value`: otherwise a malformed plain
 * option (empty or non-string value) would parse here with its `value` silently stripped.
 */
const subcommandSchema = z.object({
  type: z.literal(COMMAND_OPTION_TYPE.subCommand),
  name: z.string().min(1),
  options: z.array(commandOptionSchema).optional(),
});

/**
 * What Discord sends along with a USER option, keyed by user id: `data.resolved`. Only the fields
 * read are declared. `members` holds partial guild members, and only for users Discord has server
 * data for.
 * https://docs.discord.com/developers/interactions/receiving-and-responding#interaction-object-resolved-data-structure
 */
const resolvedDataSchema = z.object({
  users: z
    .record(z.string(), z.object({ bot: z.boolean().optional() }))
    .optional(),
  members: z
    .record(z.string(), z.object({ roles: z.array(z.string()) }))
    .optional(),
});

const pingInteractionSchema = z.object({
  type: z.literal(INTERACTION_TYPE.ping),
});

const applicationCommandInteractionSchema = z.object({
  type: z.literal(INTERACTION_TYPE.applicationCommand),
  /**
   * Channel the command was typed in, snake_case because this is Discord's payload. Required:
   * Discord always sends it for a command used in a server — the bot registers guild commands only.
   */
  channel_id: z.string().min(1),
  /**
   * Application and token of this interaction: together they address the original response, which
   * a deferred command edits once its background work is done. Discord sends both on every
   * interaction, and the token lives 15 minutes.
   */
  application_id: z.string().min(1),
  token: z.string().min(1),
  data: z.object({
    name: z.string().min(1),
    options: z
      .array(z.union([commandOptionSchema, subcommandSchema]))
      .optional(),
    resolved: resolvedDataSchema.optional(),
  }),
  ...invokerFields,
});

const messageComponentInteractionSchema = z.object({
  type: z.literal(INTERACTION_TYPE.messageComponent),
  // snake_case because this is Discord's payload, read verbatim.
  data: z.object({
    custom_id: z.string().min(1),
    /** Chosen option values of a string select, or account ids of a user select; a button sends none. */
    values: z.array(z.string()).optional(),
    /** The accounts behind a user select's values, read to tell a bot apart. */
    resolved: resolvedDataSchema.optional(),
  }),
  /**
   * The message the component sits on. Only its flags are read, to tell a public board from an
   * ephemeral one; everything else Discord sends here is ignored.
   */
  message: z.object({ flags: z.number().int().optional() }).optional(),
  /** Address the original response, as on a command: a slow button answers through it. */
  application_id: z.string().min(1),
  token: z.string().min(1),
  ...invokerFields,
});

const modalSubmitInteractionSchema = z.object({
  type: z.literal(INTERACTION_TYPE.modalSubmit),
  data: z.object({
    custom_id: z.string().min(1),
    // Each Label wraps one Text Input; only the inner custom_id and value are read.
    components: z.array(
      z.object({
        component: z.object({
          custom_id: z.string().min(1),
          value: z.string(),
        }),
      }),
    ),
  }),
  ...invokerFields,
});

/**
 * A member typing into an option that declares `autocomplete`. Unlike a command invocation, the
 * option being typed may still be empty, so `value` is allowed to be an empty string here.
 */
const autocompleteInteractionSchema = z.object({
  type: z.literal(INTERACTION_TYPE.applicationCommandAutocomplete),
  data: z.object({
    name: z.string().min(1),
    options: z
      .array(
        z.object({
          name: z.string().min(1),
          value: z.string().optional(),
          /** Discord marks the option the member is typing in */
          focused: z.boolean().optional(),
        }),
      )
      .optional(),
  }),
  ...invokerFields,
});

/**
 * Every interaction the bot accepts. An unlisted `type` fails here, at the edge.
 *
 * That failure is a raw `ZodError`, not an `HttpException`, so `AllExceptionsFilter` answers 500 and
 * logs it as if it were a bug. Whoever reads that log later needs to know the 500 is this
 * rejection working, not a crash. Autocomplete (`/pov`'s match option) and modal submit (the leave
 * form) are accepted.
 */
export const interactionSchema = z.discriminatedUnion('type', [
  pingInteractionSchema,
  applicationCommandInteractionSchema,
  messageComponentInteractionSchema,
  modalSubmitInteractionSchema,
  autocompleteInteractionSchema,
]);

/** A validated interaction, narrowed by `type`. */
export type Interaction = z.infer<typeof interactionSchema>;

/** A validated slash command invocation. */
export type ApplicationCommandInteraction = z.infer<
  typeof applicationCommandInteractionSchema
>;

/** A validated button press. */
export type MessageComponentInteraction = z.infer<
  typeof messageComponentInteractionSchema
>;

/** A validated modal submission. */
export type ModalSubmitInteraction = z.infer<
  typeof modalSubmitInteractionSchema
>;

/** A validated autocomplete request. */
export type AutocompleteInteraction = z.infer<
  typeof autocompleteInteractionSchema
>;

/**
 * Discord ID of whoever triggered the interaction.
 *
 * This is the bot's only trustworthy identity: it arrived inside a payload the Ed25519 signature
 * covers. Anything carried in a `custom_id` is client data and is never used in its place.
 *
 * @param interaction - A command invocation, a button press or a modal submission
 * @returns The caller's Discord ID
 * @throws Error when neither `member.user` nor `user` is present — Discord always sends one, so
 *   this is a payload we misread, not something a user can cause
 */
export function callerDiscordId(
  interaction:
    | ApplicationCommandInteraction
    | MessageComponentInteraction
    | ModalSubmitInteraction
    | AutocompleteInteraction,
): string {
  const id = interaction.member?.user.id ?? interaction.user?.id;

  if (!id) {
    throw new Error('Interaction không mang định danh người gọi.');
  }

  return id;
}

/**
 * Whether the pressed button sits on a message only its presser can see.
 *
 * A public message is one anybody in the channel can press, so a refusal must not rewrite it. The
 * flag is a bit field and Discord may set others alongside `ephemeral`, hence the mask rather than
 * an equality test. A payload without `flags` is a public message.
 *
 * @param interaction - The validated button press
 * @returns true when the message is ephemeral
 */
export function isEphemeralPress(
  interaction: MessageComponentInteraction,
): boolean {
  const flags = interaction.message?.flags ?? 0;

  return (flags & MESSAGE_FLAG.ephemeral) !== 0;
}

/**
 * Value of one slash command option.
 * @param interaction - The command invocation
 * @param name - Option name as declared in the command definition
 * @returns The value, or null when the option was not filled in
 */
export function commandOptionValue(
  interaction: ApplicationCommandInteraction,
  name: string,
): string | null {
  const option = interaction.data.options?.find(
    (candidate) => candidate.name === name,
  );

  return option && 'value' in option ? option.value : null;
}

/**
 * The server member behind a USER option.
 * @param interaction - The command invocation
 * @param userId - The option value
 * @returns Their roles, or null when Discord sent no member: they are not in the server
 */
export function resolvedMember(
  interaction: ApplicationCommandInteraction,
  userId: string,
): { roles: string[] } | null {
  return interaction.data.resolved?.members?.[userId] ?? null;
}

/** The subcommand a caller picked, with the values it was given. */
export interface InvokedSubcommand {
  name: string;
  /**
   * Value of one of the subcommand's options.
   * @param optionName - Option name as declared in the command definition
   * @returns The value, or null when the option was not filled in
   */
  option(optionName: string): string | null;
}

/**
 * The subcommand of a slash command.
 * @param interaction - The command invocation
 * @returns The subcommand, or null when the command was sent without one
 */
export function invokedSubcommand(
  interaction: ApplicationCommandInteraction,
): InvokedSubcommand | null {
  const picked = interaction.data.options?.find(
    (candidate) =>
      'type' in candidate && candidate.type === COMMAND_OPTION_TYPE.subCommand,
  );

  if (!picked) return null;

  const options = 'options' in picked ? (picked.options ?? []) : [];

  return {
    name: picked.name,
    option: (optionName) =>
      options.find((candidate) => candidate.name === optionName)?.value ?? null,
  };
}
