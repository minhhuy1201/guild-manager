import { GUILD_CLASS_LABEL } from '@guild/shared/enums';
import type { PovRow } from '@guild/shared/schemas';

import type { ActionRow, MessagePayload } from './commands/command.types';
import { encodePovInsightId } from './custom-id';
import {
  BUTTON_STYLE,
  COMPONENT_TYPE,
  POV_GUILD_WAR_COLOR,
  POV_SCRIM_COLOR,
} from './discord.constants';

/** How a POV outside the match's roster reads in the message. */
const OUTSIDE_ROSTER = 'Ngoài đội hình';

/** Text of the link button that opens the POV on the web. */
const VIEW_LABEL = '▶️ Xem POV';

/** Text of the button that asks who viewed the POV. */
const INSIGHT_LABEL = '👁️ Insight';

/** What the message needs beyond the POV itself. */
export interface PovMessageInput {
  pov: PovRow;
  /** "GW 13/12 · trận 2", from `formatPovMatchLabel` */
  matchLabel: string;
  /** Whether the match belongs to a guild war day; a scrim otherwise */
  isGuildWar: boolean;
  /** Origin of the web app */
  webOrigin: string;
}

/**
 * The post announcing a newly submitted POV: an embed titled with the submitter, with Class, Team
 * and Match fields, and a button to open it on the web. The border colour tells a guild war from a
 * scrim at a glance. The link itself is never in the message; only the app hands it out,
 * so every opening is logged.
 *
 * The Insight button only sends the press back; who may read the answer is decided there.
 * @param input - The POV, its match label and the web origin
 * @returns The message body
 */
export function buildPovMessage(input: PovMessageInput): MessagePayload {
  const { pov, matchLabel, isGuildWar, webOrigin } = input;
  const team = pov.teamName ?? OUTSIDE_ROSTER;
  const buttons: ActionRow = {
    type: COMPONENT_TYPE.actionRow,
    components: [
      {
        type: COMPONENT_TYPE.button,
        style: BUTTON_STYLE.link,
        label: VIEW_LABEL,
        url: `${webOrigin}/pov/${pov.id}`,
      },
      {
        type: COMPONENT_TYPE.button,
        style: BUTTON_STYLE.secondary,
        label: INSIGHT_LABEL,
        custom_id: encodePovInsightId(pov.id),
      },
    ],
  };

  return {
    content: '',
    embeds: [
      {
        title: pov.submitterName,
        color: isGuildWar ? POV_GUILD_WAR_COLOR : POV_SCRIM_COLOR,
        fields: [
          {
            name: 'Class',
            value: GUILD_CLASS_LABEL[pov.guildClass],
            inline: true,
          },
          { name: 'Team', value: team, inline: true },
          { name: 'Trận', value: matchLabel, inline: true },
        ],
      },
    ],
    components: [buttons],
    // The name is member-entered text; nothing in it may ping.
    allowed_mentions: { parse: [] },
  };
}
