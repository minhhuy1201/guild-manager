import { GUILD_CLASS_LABEL } from '@guild/shared/enums';
import type { GuildId, OwnBond } from '@guild/shared/schemas';

import type { GuildMemberRow } from '../characters/characters.public';
import type {
  ActionRow,
  CommandDeps,
  CommandReply,
  MessagePayload,
  UpdateMessageReply,
} from './commands/command.types';
import { BOND_ADD_ID, BOND_REMOVE_ID } from './custom-id';
import {
  COMPONENT_TYPE,
  INTERACTION_RESPONSE_TYPE,
  MAX_CONTENT_LENGTH,
  MAX_SELECT_OPTIONS,
} from './discord.constants';
import { attendanceEntryUrl } from './entry-buttons';
import {
  callerDiscordId,
  type MessageComponentInteraction,
} from './interaction.schema';
import { takeWithinLimit } from './message-limits';
import { resolveOwnCaller, type OwnCaller } from './own-caller';
import { ephemeral } from './reply';

/** Why a picked account cannot be declared, as the panel says it. */
const REJECTION = {
  self: 'là chính bạn',
  bot: 'là bot',
  unknown: 'chưa có trong app',
  otherGuild: 'thuộc bang khác',
} as const;

type RejectionReason = (typeof REJECTION)[keyof typeof REJECTION];

/** What one account picked in the "Thêm người" select turned out to be. */
type PickedAccount =
  | { ok: true; characterId: string }
  | { ok: false; discordId: string; reason: RejectionReason };

type Caller = Extract<OwnCaller, { ok: true }>;

/**
 * One line per reason, naming everybody it applies to, so 25 refused picks still fit the message.
 * @param picks - Every account picked
 * @returns The lines, empty when every pick was accepted
 */
function rejectionLines(picks: PickedAccount[]): string[] {
  const lines = Object.values(REJECTION).flatMap((reason) => {
    const mentions = picks.flatMap((pick) =>
      !pick.ok && pick.reason === reason ? [`<@${pick.discordId}>`] : [],
    );

    return mentions.length ? [`${mentions.join(', ')}: ${reason}`] : [];
  });

  return lines.length ? ['', '⚠️ Không khai được:', ...lines] : [];
}

function selectRows(bonds: OwnBond[]): ActionRow[] {
  const addRow: ActionRow = {
    type: COMPONENT_TYPE.actionRow,
    components: [
      {
        type: COMPONENT_TYPE.userSelect,
        custom_id: BOND_ADD_ID,
        placeholder: 'Thêm người',
        max_values: MAX_SELECT_OPTIONS,
      },
    ],
  };
  if (bonds.length === 0) return [addRow];

  const options = bonds.slice(0, MAX_SELECT_OPTIONS).map((bond) => ({
    label: `${bond.name} (${GUILD_CLASS_LABEL[bond.guildClass]})`,
    value: bond.characterId,
  }));

  return [
    addRow,
    {
      type: COMPONENT_TYPE.actionRow,
      components: [
        {
          type: COMPONENT_TYPE.stringSelect,
          custom_id: BOND_REMOVE_ID,
          placeholder: 'Gỡ người',
          max_values: options.length,
          options,
        },
      ],
    },
  ];
}

/**
 * The private panel: the caller's Bonds, the picks just refused, and the two selects.
 * @param bonds - The caller's Bonds now
 * @param webUrl - Where to remove the Bonds the select has no room for
 * @param picks - The accounts picked just now, none when the panel is only opened or after a removal
 * @returns The message body
 */
function buildBondPanel(
  bonds: OwnBond[],
  webUrl: string,
  picks: PickedAccount[] = [],
): MessagePayload {
  const heading = '💞 **Nhất Tuyến Khiên của bạn**';
  const overflow = bonds.length - MAX_SELECT_OPTIONS;
  const footer = [
    ...(overflow > 0
      ? [
          '',
          `Ô gỡ chỉ chứa ${MAX_SELECT_OPTIONS} người đầu. Gỡ ${overflow} người còn lại trên web: <${webUrl}>`,
        ]
      : []),
    ...rejectionLines(picks),
  ];
  const spent = [heading, ...footer].join('\n').length + 1;
  const list = takeWithinLimit(
    bonds.map(
      (bond) => `• ${bond.name} (${GUILD_CLASS_LABEL[bond.guildClass]})`,
    ),
    {
      separator: '\n',
      limit: MAX_CONTENT_LENGTH - spent,
      more: (count) => `…và ${count} người nữa`,
    },
  ).text;

  return {
    content: [heading, list || 'Chưa khai ai.', ...footer].join('\n'),
    components: selectRows(bonds),
    // The refused picks are named by mention, and naming somebody must not ping them.
    allowed_mentions: { parse: [] },
  };
}

function webUrlFor(guildId: GuildId, deps: CommandDeps): string {
  return attendanceEntryUrl(deps.links.webOrigin, guildId);
}

function updatePanel(
  caller: Caller,
  bonds: OwnBond[],
  deps: CommandDeps,
  picks?: PickedAccount[],
): UpdateMessageReply {
  return {
    type: INTERACTION_RESPONSE_TYPE.updateMessage,
    data: buildBondPanel(bonds, webUrlFor(caller.guildId, deps), picks),
  };
}

/**
 * Sort one picked account into a member to declare or a refusal.
 * @param discordId - The picked account
 * @param interaction - The selection, which carries Discord's data about the picked accounts
 * @param caller - Who is declaring
 * @param members - The picked accounts that are members, by Discord ID
 * @returns The member's id, or why they are refused
 */
function classify(
  discordId: string,
  interaction: MessageComponentInteraction,
  caller: Caller,
  members: ReadonlyMap<string | null, GuildMemberRow>,
): PickedAccount {
  const refuse = (reason: RejectionReason): PickedAccount => ({
    ok: false,
    discordId,
    reason,
  });

  if (discordId === callerDiscordId(interaction)) return refuse(REJECTION.self);
  if (interaction.data.resolved?.users?.[discordId]?.bot) {
    return refuse(REJECTION.bot);
  }

  const member = members.get(discordId);
  if (!member) return refuse(REJECTION.unknown);
  if (member.guildId !== caller.guildId) return refuse(REJECTION.otherGuild);

  return { ok: true, characterId: member.id };
}

/**
 * Answer the "Khai Nhất Tuyến Khiên" button: a new private panel, never an update, because the
 * button sits on a message the whole guild reads.
 * @param interaction - The button press
 * @param deps - Services the bot reaches
 * @returns The panel, or the private refusal
 */
export async function openBondPanel(
  interaction: MessageComponentInteraction,
  deps: CommandDeps,
): Promise<CommandReply> {
  const caller = await resolveOwnCaller(callerDiscordId(interaction), deps);
  if (!caller.ok) return caller.reply;

  const bonds = await deps.bonds.listOwn(caller.actor);

  return ephemeral(buildBondPanel(bonds, webUrlFor(caller.guildId, deps)));
}

/**
 * Answer the "Thêm người" select: save everybody who can be declared, then rewrite the panel and
 * name the others with their reason.
 * @param interaction - The selection of server accounts
 * @param deps - Services the bot reaches
 * @returns The panel rewritten in place, or a private refusal
 */
export async function addBonds(
  interaction: MessageComponentInteraction,
  deps: CommandDeps,
): Promise<UpdateMessageReply | CommandReply> {
  const caller = await resolveOwnCaller(callerDiscordId(interaction), deps);
  if (!caller.ok) return caller.reply;

  const discordIds = interaction.data.values ?? [];
  const rows = await deps.characters.findByDiscordIds(discordIds);
  const members = new Map(rows.map((row) => [row.discordId, row]));
  const picks = discordIds.map((discordId) =>
    classify(discordId, interaction, caller, members),
  );
  const characterIds = picks.flatMap((pick) =>
    pick.ok ? [pick.characterId] : [],
  );
  const bonds = characterIds.length
    ? await deps.bonds.add(caller.actor, characterIds)
    : await deps.bonds.listOwn(caller.actor);

  return updatePanel(caller, bonds, deps, picks);
}

/**
 * Answer the "Gỡ người" select: remove the picked Bonds, then rewrite the panel. The values are
 * client data, but the service only touches pairs that include the caller.
 * @param interaction - The selection of character ids
 * @param deps - Services the bot reaches
 * @returns The panel rewritten in place, or a private refusal
 */
export async function removeBonds(
  interaction: MessageComponentInteraction,
  deps: CommandDeps,
): Promise<UpdateMessageReply | CommandReply> {
  const caller = await resolveOwnCaller(callerDiscordId(interaction), deps);
  if (!caller.ok) return caller.reply;

  const bonds = await deps.bonds.remove(
    caller.actor,
    interaction.data.values ?? [],
  );

  return updatePanel(caller, bonds, deps);
}
