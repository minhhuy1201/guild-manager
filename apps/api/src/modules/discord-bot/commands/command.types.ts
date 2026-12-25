import type { Clock } from '../../../common';
import type {
  AttendanceService,
  AutoAttendService,
  LeaveService,
} from '../../attendance/attendance.public';
import type { AuditService } from '../../audit/audit.public';
import type { BondsService } from '../../bonds/bonds.public';
import type { BattleSessionsService } from '../../battle-sessions/battle-sessions.public';
import type { CharactersService } from '../../characters/characters.public';
import type { ClassSurveyService } from '../../class-survey/class-survey.public';
import type { PovService } from '../../pov/pov.public';
import type { ActorResolver } from '../actor-resolver';
import type { BotChannelService } from '../bot-channel.service';
import type { DiscordRestClient } from '../discord-rest';
import type { PovAnnouncerService } from '../pov-announcer.service';
import type { ReminderService } from '../reminder.service';
import type {
  BUTTON_STYLE,
  COMPONENT_TYPE,
  INTERACTION_RESPONSE_TYPE,
} from '../discord.constants';
import type {
  ApplicationCommandInteraction,
  AutocompleteInteraction,
} from '../interaction.schema';

/** What gets sent to Discord so the command appears in the chat box. */
export interface SlashCommandDefinition {
  /** Name typed after the slash, lowercase, no spaces */
  name: string;
  /** One line Discord shows next to the name while typing */
  description: string;
  /** Arguments Discord collects before sending the command. Omitted when there are none. */
  options?: SlashCommandOption[];
}

/** One argument of a slash command, in the shape Discord's registration route expects. */
export interface SlashCommandOption {
  name: string;
  description: string;
  /** A value from `COMMAND_OPTION_TYPE` */
  type: number;
  required: boolean;
  /** The fixed values a STRING option offers. Omitted when the option takes any value. */
  choices?: SlashCommandOptionChoice[];
  /** Longest text a STRING option accepts; Discord rejects a longer entry before the bot sees it. */
  max_length?: number;
  /** Whether Discord asks the bot for suggestions while the member types; see `SlashCommand.autocomplete`. */
  autocomplete?: boolean;
  /** The options of a subcommand (`COMMAND_OPTION_TYPE.subCommand`). Omitted on every other type. */
  options?: SlashCommandOption[];
}

/** One fixed value of a STRING option: `name` is what the user picks, `value` what the bot reads. */
export interface SlashCommandOptionChoice {
  name: string;
  value: string;
}

/**
 * A button that sends an interaction back. `custom_id` is snake_case because Discord's payload is
 * read and written verbatim.
 */
export interface CustomIdButton {
  type: (typeof COMPONENT_TYPE)['button'];
  /** A value from `BUTTON_STYLE`, never `link` */
  style: number;
  label: string;
  custom_id: string;
  disabled?: boolean;
}

/**
 * A button that opens a URL. Discord handles the click itself and sends nothing back, which is why
 * this variant has no `custom_id` to route on.
 */
export interface LinkButton {
  type: (typeof COMPONENT_TYPE)['button'];
  style: (typeof BUTTON_STYLE)['link'];
  label: string;
  url: string;
}

/** One button of either kind. */
export type ButtonComponent = CustomIdButton | LinkButton;

/** One option of a string select. */
export interface SelectOption {
  label: string;
  value: string;
}

/** A drop-down; Discord requires it to be the only component of its action row. */
export interface StringSelectComponent {
  type: (typeof COMPONENT_TYPE)['stringSelect'];
  custom_id: string;
  placeholder: string;
  options: SelectOption[];
  /** Most options one selection may hold; Discord defaults to 1 */
  max_values?: number;
}

/** A drop-down of the server's members, alone in its action row like a string select. */
export interface UserSelectComponent {
  type: (typeof COMPONENT_TYPE)['userSelect'];
  custom_id: string;
  placeholder: string;
  max_values: number;
}

/** A horizontal strip of components. Discord allows at most 5 of these per message. */
export interface ActionRow {
  type: (typeof COMPONENT_TYPE)['actionRow'];
  components: (ButtonComponent | StringSelectComponent | UserSelectComponent)[];
}

/**
 * The framed, coloured block a message may carry alongside its text.
 *
 * Lists of entries live in `description`, where `###` stacks them vertically and makes them
 * legible. `fields` is for a few short facts about one thing, which Discord lays out side by side.
 */
export interface EmbedPayload {
  title: string;
  description?: string;
  /** Left border colour, a 24-bit integer — see `EMBED_COLOR` */
  color: number;
  footer?: { text: string };
  fields?: EmbedField[];
}

/** One short fact of an embed. */
export interface EmbedField {
  name: string;
  value: string;
  /** Lets Discord place the field beside others on the same row */
  inline?: boolean;
}

/** The body of a message the bot sends or rewrites. */
export interface MessagePayload {
  content: string;
  /** Discord allows up to 10; the bot never sends more than one. */
  embeds?: EmbedPayload[];
  components?: ActionRow[];
  /** A bit field from `MESSAGE_FLAG` */
  flags?: number;
  /**
   * What this message is allowed to ping, snake_case because it is Discord's payload. Present to
   * *close* the default, not to open it: an embed built from admin-entered text could otherwise
   * carry an `@everyone` nobody intended. Each list is declared only by the message that pings that
   * kind — the announcement names roles, the reminder names users.
   */
  allowed_mentions?: {
    /** Mention kinds to parse out of `content`; `[]` pings nobody at all */
    parse?: ('roles' | 'users' | 'everyone')[];
    roles?: string[];
    users?: string[];
  };
}

/** A reply that sends a new message. */
export interface CommandReply {
  type: (typeof INTERACTION_RESPONSE_TYPE)['channelMessageWithSource'];
  data: MessagePayload;
}

/**
 * A reply that only acknowledges the command, with the real answer produced afterwards.
 *
 * `followUp` is not part of the HTTP response: the router answers Discord with `type` and `data`,
 * then runs `followUp` in the background and edits the original response with what it returns.
 */
export interface DeferredReply {
  type: (typeof INTERACTION_RESPONSE_TYPE)['deferredChannelMessageWithSource'];
  /** Only the flags matter: they decide who sees the "thinking" state and the final message */
  data: { flags: number };
  /**
   * Do the slow work and say what happened.
   * @returns The message that replaces the "thinking" state
   */
  followUp: () => Promise<MessagePayload>;
}

/** The suggestions shown under an option being typed; Discord allows at most 25. */
export interface AutocompleteReply {
  type: (typeof INTERACTION_RESPONSE_TYPE)['applicationCommandAutocompleteResult'];
  data: { choices: SlashCommandOptionChoice[] };
}

/** What a command may answer with: at once, or acknowledged now and answered later. */
export type CommandResult = CommandReply | DeferredReply;

/** One text box of a modal, wrapped in a Label. Snake_case because it is Discord's payload. */
export interface TextInputComponent {
  type: (typeof COMPONENT_TYPE)['textInput'];
  custom_id: string;
  /** A value from `TEXT_INPUT_STYLE` */
  style: number;
  required: boolean;
  /** Pre-filled text; omitted for an empty box */
  value?: string;
  placeholder?: string;
  max_length?: number;
}

/** A captioned text input - the only component a modal holds here. */
export interface LabelComponent {
  type: (typeof COMPONENT_TYPE)['label'];
  label: string;
  component: TextInputComponent;
}

/** A reply that opens a form instead of sending a message. */
export interface ModalReply {
  type: (typeof INTERACTION_RESPONSE_TYPE)['modal'];
  data: { custom_id: string; title: string; components: LabelComponent[] };
}

/** A reply that rewrites the message the button sits on. */
export interface UpdateMessageReply {
  type: (typeof INTERACTION_RESPONSE_TYPE)['updateMessage'];
  data: MessagePayload;
}

/**
 * Configuration a command may read, resolved from env once by `InteractionRouter`.
 *
 * A flat value object rather than `ConfigService`: a test builds it as a literal instead of stubbing
 * a Nest provider. The Guild's role and channels are not here: they differ per Guild and are read
 * through `deps.channels` for the Guild acting.
 */
export interface CommandLinks {
  /** Origin of the web app, linked from the announcement */
  webOrigin: string;
}

/** What a message pinging one Guild needs: the web origin to link and that Guild's role. */
export interface GuildPingLinks extends CommandLinks {
  /** Discord ID of the Guild's role, the one mention the message may notify */
  guildRoleId: string;
}

/**
 * What a command is allowed to reach.
 *
 * Passed as an argument rather than injected: `src/scripts/register-discord-commands.ts` imports
 * `commandDefinitions` without booting Nest, so a command must stay a plain object. It also keeps a
 * command testable with a hand-written stub instead of a Nest testing module.
 */
export interface CommandDeps {
  attendance: AttendanceService;
  leaves: LeaveService;
  autoAttend: AutoAttendService;
  classSurveys: ClassSurveyService;
  /** Who the caller has a "Nhất Tuyến Khiên" with, for the bond panel */
  bonds: BondsService;
  battleSessions: BattleSessionsService;
  characters: CharactersService;
  actors: ActorResolver;
  links: CommandLinks;
  /** Each Guild's channels and role: where a message goes and whom it pings */
  channels: BotChannelService;
  /** The reminder run, the very same one the cron endpoint calls */
  reminders: ReminderService;
  /** Outgoing Discord calls — needed by a command that posts outside its own reply */
  rest: DiscordRestClient;
  /** POV rules: the `/pov` match suggestions */
  povs: PovService;
  /** Saves a POV and posts it to the POV channel */
  povAnnouncer: PovAnnouncerService;
  /** Now - the leave commands read a typed `dd/mm` against today's date */
  clock: Clock;
  /** The "Nhật ký": an admin command and a refusal are written here by `requireCommand` */
  audit: AuditService;
}

/**
 * One command, whole. Keeping the Discord-facing definition next to the handler is what makes
 * adding a command a one-file change.
 *
 * `Result` narrows what `execute` may return: most commands answer at once, and a test of one reads
 * `reply.data.content` without first excluding a deferred reply. Only the command that defers
 * declares the wider type, and the registry accepts either.
 */
export interface SlashCommand<Result extends CommandResult = CommandReply> {
  definition: SlashCommandDefinition;
  /**
   * Answer one invocation.
   * @param interaction - The validated command invocation
   * @param deps - The services this command may use
   * @returns The reply Discord shows
   */
  execute(
    interaction: ApplicationCommandInteraction,
    deps: CommandDeps,
  ): Promise<Result>;
  /**
   * Suggest values for an option declared with `autocomplete: true`. Only a command with such an
   * option implements it.
   * @param interaction - What the member has typed so far
   * @param deps - The services this command may use
   * @returns At most 25 choices
   */
  autocomplete?(
    interaction: AutocompleteInteraction,
    deps: CommandDeps,
  ): Promise<AutocompleteReply>;
}
