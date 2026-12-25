import { HttpException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditResult, Capability } from '@guild/shared/enums';
import { can } from '@guild/shared/lib';
import { waitUntil } from '@vercel/functions';

import { assertNever, Clock } from '../../common';
import type { Env } from '../../config';
import { AuditService } from '../audit/audit.public';
import {
  AttendanceService,
  AutoAttendService,
  LeaveService,
} from '../attendance/attendance.public';
import { BattleSessionsService } from '../battle-sessions/battle-sessions.public';
import { BondsService } from '../bonds/bonds.public';
import { CharactersService } from '../characters/characters.public';
import { ClassSurveyService } from '../class-survey/class-survey.public';
import { PovService } from '../pov/pov.public';
import { ActorResolver } from './actor-resolver';
import { actingGuildOf } from './acting-guild';
import { botEntry, TEAM_NOTICE_RETRY_ACTION } from './bot-audit';
import {
  buildOwnBoard,
  handleAttendanceButton,
  NOT_LINKED,
} from './attendance-board';
import {
  answerSurveyLevel,
  chooseSurveyOption,
  openSurveyPanel,
} from './class-survey-panel';
import { openAutoAttend, switchAutoAttend } from './auto-attend-reply';
import { addBonds, openBondPanel, removeBonds } from './bond-panel';
import { BotChannelService } from './bot-channel.service';
import { DiscordRestClient } from './discord-rest';
import { PovAnnouncerService } from './pov-announcer.service';
import { ReminderService } from './reminder.service';
import { commands } from './commands';
import type {
  AutocompleteReply,
  CommandDeps,
  CommandReply,
  CommandResult,
  DeferredReply,
  MessagePayload,
  ModalReply,
  UpdateMessageReply,
} from './commands/command.types';
import {
  ANNOUNCEMENT_ATTENDANCE_ID,
  ANNOUNCEMENT_AUTO_ATTEND_ID,
  ANNOUNCEMENT_BOND_ID,
  ANNOUNCEMENT_LEAVE_ID,
  AUTO_ATTEND_OFF_ID,
  AUTO_ATTEND_ON_ID,
  BOND_ADD_ID,
  BOND_REMOVE_ID,
  decodePovInsightId,
  decodeSurveyComponentId,
  decodeTeamNoticeRetryId,
  isPovComponentId,
  type SurveyComponentId,
  type TeamNoticeRetryId,
  LEAVE_MODAL_ID,
} from './custom-id';
import { buildLeaveModal, readLeaveModal } from './leave-modal';
import { submitLeave } from './leave-reply';
import {
  INTERACTION_RESPONSE_TYPE,
  INTERACTION_TYPE,
} from './discord.constants';
import {
  type ApplicationCommandInteraction,
  type AutocompleteInteraction,
  callerDiscordId,
  type Interaction,
  type MessageComponentInteraction,
  type ModalSubmitInteraction,
} from './interaction.schema';
import { deferredEphemeral, ephemeral, ephemeralText } from './reply';
import { teamNoticeRetryReply } from './team-notice-alert';
import { TeamNoticeService } from './team-notice.service';

/** The only valid answer to Discord's health check. */
interface PongReply {
  type: (typeof INTERACTION_RESPONSE_TYPE)['pong'];
}

/** Everything the bot may answer an interaction with. */
export type InteractionReply =
  | PongReply
  | CommandReply
  | DeferredAck
  | UpdateMessageReply
  | ModalReply
  | AutocompleteReply;

/** An interaction that may be answered later: its application id and token address the answer. */
type DeferrableInteraction = Pick<
  ApplicationCommandInteraction | MessageComponentInteraction,
  'application_id' | 'token'
>;

/** What Discord receives for a deferred command: the acknowledgement, never the background work. */
type DeferredAck = Omit<DeferredReply, 'followUp'>;

/** Shown when something failed that the user can do nothing about. */
const UNEXPECTED = 'Có lỗi xảy ra. Thử lại sau hoặc điểm danh trên web.';

/** Shown to a linked member pressing an alert's "Gửi lại" without the right to arrange teams. */
const NOT_TEAM_BUILDER =
  'Bạn chưa được cấp quyền xếp team nên không gửi lại được.';

/** Shown to whoever presses the Insight button on a POV message posted before Insight was removed. */
export const INSIGHT_REMOVED = 'Insight đã bỏ.';

/** Shown when a submitted form is not one this build knows how to read. */
const STALE_FORM = 'Biểu mẫu này không còn dùng được. Bấm lại nút Xin nghỉ.';

/**
 * Answers for commands dropped on purpose whose job moved elsewhere. Discord keeps listing them
 * until `discord:register` runs and each member's client reloads.
 */
const REMOVED_COMMAND_REPLIES: ReadonlyMap<string, string> = new Map([
  [
    'cau-hinh-kenh',
    'Lệnh này đã gỡ. Chọn kênh trên web: Thiết lập, tab "Bang hội".',
  ],
]);

/** Built once: the registry never changes after the module is loaded. */
const commandsByName = new Map(
  commands.map((command) => [command.definition.name, command]),
);

/**
 * Turns a validated interaction into the reply Discord expects.
 *
 * A provider rather than a free function because commands now read the database; it owns both
 * levels of the switch — by `type`, then by command name — so the whole of the bot's Discord-facing
 * behaviour stays testable without an HTTP layer.
 */
@Injectable()
export class InteractionRouter {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly battleSessions: BattleSessionsService,
    private readonly characters: CharactersService,
    private readonly actors: ActorResolver,
    private readonly config: ConfigService<Env, true>,
    private readonly channels: BotChannelService,
    private readonly reminders: ReminderService,
    private readonly rest: DiscordRestClient,
    private readonly leaves: LeaveService,
    private readonly autoAttend: AutoAttendService,
    private readonly classSurveys: ClassSurveyService,
    private readonly clock: Clock,
    private readonly teamNotices: TeamNoticeService,
    private readonly povs: PovService,
    private readonly povAnnouncer: PovAnnouncerService,
    private readonly audit: AuditService,
    private readonly bonds: BondsService,
  ) {}

  private readonly logger = new Logger(InteractionRouter.name);

  /**
   * Answer one interaction, turning any failure into something Discord can show.
   *
   * Discord treats every non-200 as "the application did not respond", which would throw away the
   * Vietnamese sentence a domain exception already carries. So the reply, not the status code, is
   * where a refusal is expressed.
   *
   * @param interaction - The interaction, already validated by `interactionSchema`
   * @returns The reply to send back in the HTTP response body
   */
  async route(interaction: Interaction): Promise<InteractionReply> {
    try {
      return await this.dispatch(interaction);
    } catch (error) {
      // A domain refusal already reads as a sentence meant for the user (architecture.md §3.4).
      if (error instanceof HttpException) {
        return ephemeralText(error.message);
      }

      // Anything else is ours: keep the detail in the log, keep it out of a chat channel.
      this.logger.error('Interaction Discord thất bại', error as Error);

      return ephemeralText(UNEXPECTED);
    }
  }

  /**
   * Route one interaction to whatever answers it.
   * @param interaction - The validated interaction
   * @returns The reply
   */
  private async dispatch(interaction: Interaction): Promise<InteractionReply> {
    switch (interaction.type) {
      case INTERACTION_TYPE.ping:
        return { type: INTERACTION_RESPONSE_TYPE.pong };

      case INTERACTION_TYPE.applicationCommand: {
        const command = commandsByName.get(interaction.data.name);

        // Discord still lists a command this build dropped until it is registered again.
        if (!command) {
          this.logger.warn(
            `Lệnh Discord chưa có trong registry: ${interaction.data.name}`,
          );

          return ephemeralText(
            REMOVED_COMMAND_REPLIES.get(interaction.data.name) ??
              `Lệnh /${interaction.data.name} không còn dùng được. Tải lại Discord (Ctrl+R) để cập nhật danh sách lệnh.`,
          );
        }

        return this.settle(
          interaction,
          await command.execute(interaction, this.deps),
        );
      }

      case INTERACTION_TYPE.messageComponent:
        return this.routeComponent(interaction);

      case INTERACTION_TYPE.modalSubmit:
        return this.routeModalSubmit(interaction);

      case INTERACTION_TYPE.applicationCommandAutocomplete:
        return this.routeAutocomplete(interaction);

      default:
        return assertNever(interaction, 'Interaction type ngoài dự kiến');
    }
  }

  /**
   * Answer a member typing into an option that offers suggestions.
   * @param interaction - The validated autocomplete request
   * @returns At most 25 choices
   * @throws Error when the command is unknown or declares no autocomplete: Discord was told about
   *   an option this build cannot suggest for, a registration mismatch
   */
  private routeAutocomplete(
    interaction: AutocompleteInteraction,
  ): Promise<AutocompleteReply> {
    const command = commandsByName.get(interaction.data.name);

    if (!command?.autocomplete) {
      throw new Error(`Lệnh Discord không có gợi ý: ${interaction.data.name}`);
    }

    return command.autocomplete(interaction, this.deps);
  }

  /**
   * Turn a command's result into the HTTP reply, starting the background work of a deferred one.
   *
   * `waitUntil` keeps the Vercel Function alive after the response is sent, which is the only
   * reason a deferred reply can outlast the request.
   *
   * @param interaction - The command or button press, whose token addresses the original response
   * @param result - What the command or button returned
   * @returns The reply for Discord
   */
  private settle(
    interaction: DeferrableInteraction,
    result: CommandResult,
  ): InteractionReply {
    switch (result.type) {
      case INTERACTION_RESPONSE_TYPE.channelMessageWithSource:
        return result;

      case INTERACTION_RESPONSE_TYPE.deferredChannelMessageWithSource:
        waitUntil(this.finishDeferred(interaction, result.followUp));

        return { type: result.type, data: result.data };

      default:
        return assertNever(result, 'Kết quả lệnh ngoài dự kiến');
    }
  }

  /**
   * Run a deferred command's follow-up and edit the original response with its result.
   *
   * Never rejects: this promise is handed to `waitUntil`, where nobody could act on a rejection, so
   * every failure ends in the log - and in a generic sentence for the user when the work itself
   * failed, so the "thinking" state does not hang until the token expires.
   *
   * @param interaction - The command invocation
   * @param followUp - The command's slow work
   */
  private async finishDeferred(
    interaction: DeferrableInteraction,
    followUp: () => Promise<MessagePayload>,
  ): Promise<void> {
    let payload: MessagePayload;

    try {
      payload = await followUp();
    } catch (error) {
      this.logger.error('Việc nền của lệnh Discord thất bại', error as Error);
      payload = {
        content: error instanceof HttpException ? error.message : UNEXPECTED,
      };
    }

    try {
      await this.rest.editOriginalResponse(
        interaction.application_id,
        interaction.token,
        payload,
      );
    } catch (error) {
      this.logger.error(
        'Sửa câu trả lời gốc của Discord thất bại',
        error as Error,
      );
    }
  }

  /**
   * Answer one component press.
   *
   * The announcement's button gets a **new** ephemeral message rather than an update. It sits on a
   * message the whole guild is reading, so updating would replace the announcement itself with the
   * presser's own board — the first person to press would delete it for everyone. The Auto-attend
   * and Bond buttons do the same, and their panels' own controls rewrite that private panel. Every
   * other component is an attendance button, which does sit on a message it is entitled to rewrite.
   *
   * A refusal is answered privately for the same reason: the `/diem-danh-ho` board is public, and a
   * bystander pressing it must not replace what the channel is reading with a sentence meant for
   * them alone.
   *
   * @param interaction - The validated button press
   * @returns The reply Discord shows
   * @throws Error when the outcome carries a tag this method does not handle
   */
  private async routeComponent(
    interaction: MessageComponentInteraction,
  ): Promise<InteractionReply> {
    if (interaction.data.custom_id === ANNOUNCEMENT_LEAVE_ID) {
      return buildLeaveModal(this.clock.now());
    }

    if (interaction.data.custom_id === ANNOUNCEMENT_ATTENDANCE_ID) {
      return ephemeral(
        await buildOwnBoard(callerDiscordId(interaction), this.deps),
      );
    }

    if (interaction.data.custom_id === ANNOUNCEMENT_AUTO_ATTEND_ID) {
      return openAutoAttend(callerDiscordId(interaction), this.deps);
    }

    if (interaction.data.custom_id === ANNOUNCEMENT_BOND_ID) {
      return openBondPanel(interaction, this.deps);
    }

    // Old POV messages still carry the Insight button; answer it instead of letting Discord fail it.
    if (
      decodePovInsightId(interaction.data.custom_id) ||
      isPovComponentId(interaction.data.custom_id)
    ) {
      return ephemeralText(INSIGHT_REMOVED);
    }

    const teamNoticeRetry = decodeTeamNoticeRetryId(interaction.data.custom_id);

    if (teamNoticeRetry) {
      return this.settle(
        interaction,
        await this.retryTeamNotice(interaction, teamNoticeRetry),
      );
    }

    const surveyComponent = decodeSurveyComponentId(interaction.data.custom_id);

    if (surveyComponent) {
      return this.routeSurveyComponent(interaction, surveyComponent);
    }

    // Both sit on the private panel that button opened, so rewriting it in place is safe.
    if (interaction.data.custom_id === AUTO_ATTEND_ON_ID) {
      return switchAutoAttend(callerDiscordId(interaction), true, this.deps);
    }

    if (interaction.data.custom_id === AUTO_ATTEND_OFF_ID) {
      return switchAutoAttend(callerDiscordId(interaction), false, this.deps);
    }

    // Both selects sit on the private panel the Bond button opened.
    if (interaction.data.custom_id === BOND_ADD_ID) {
      return addBonds(interaction, this.deps);
    }

    if (interaction.data.custom_id === BOND_REMOVE_ID) {
      return removeBonds(interaction, this.deps);
    }

    const outcome = await handleAttendanceButton(interaction, this.deps);

    switch (outcome.kind) {
      case 'board':
        return {
          type: INTERACTION_RESPONSE_TYPE.updateMessage,
          data: outcome.body,
        };

      case 'refusal':
        return ephemeralText(outcome.message);

      default:
        return assertNever(outcome, 'Kết quả bấm nút ngoài dự kiến');
    }
  }

  /**
   * Answer a "Gửi lại" press on a Team notice alert: message that one member again, then say how it
   * went to whoever pressed.
   *
   * The alert sits in an admin channel, but a channel's audience is Discord's setting, not ours, so
   * the press is held to the same Capability as the web's notify endpoint. Deferred because a DM
   * round-trip, plus a 429 wait, can outlast Discord's 3-second window.
   *
   * The retry sends the text notice: the team card is captured by the admin's browser and never
   * stored, and the Announcement note is not stored either.
   *
   * @param interaction - The validated button press
   * @param retry - The decoded custom_id
   * @returns A private refusal, or the deferred acknowledgement
   */
  private async retryTeamNotice(
    interaction: MessageComponentInteraction,
    retry: TeamNoticeRetryId,
  ): Promise<CommandResult> {
    const resolved = await this.actors.resolve(callerDiscordId(interaction));

    if (!resolved) return ephemeralText(NOT_LINKED);

    const isAllowed = can(resolved.actor, Capability.TEAM_BUILDER);

    if (!isAllowed) {
      await this.audit.record(
        botEntry(
          resolved,
          callerDiscordId(interaction),
          TEAM_NOTICE_RETRY_ACTION,
          AuditResult.DENIED,
          { sessionId: retry.sessionId, matchIndexes: retry.matchIndexes },
          retry.characterId,
        ),
      );

      return ephemeralText(NOT_TEAM_BUILDER);
    }

    const guildId = await actingGuildOf(resolved, () =>
      this.characters.findById(retry.characterId),
    );

    return deferredEphemeral(async () => {
      const report = await this.teamNotices.notifyMembers(
        guildId,
        retry.sessionId,
        retry.matchIndexes.map((matchIndex) => ({
          characterId: retry.characterId,
          matchIndex,
        })),
      );

      // Recorded only once the send is over: a press that threw, or reached nobody, is not a success.
      if (report.totalCount > 0 && report.sentCount === report.totalCount) {
        await this.audit.record(
          botEntry(
            { ...resolved, guildId },
            callerDiscordId(interaction),
            TEAM_NOTICE_RETRY_ACTION,
            AuditResult.SUCCESS,
            { sessionId: retry.sessionId, matchIndexes: retry.matchIndexes },
            retry.characterId,
          ),
        );
      }

      return teamNoticeRetryReply(report);
    });
  }

  /**
   * Answer a Class survey component. The fill button sits on the public announcement, so it opens a
   * new private panel; the select and the confidence buttons sit on that private panel and rewrite it.
   * @param interaction - The validated press or selection
   * @param component - The decoded custom_id
   * @returns The reply Discord shows
   */
  private routeSurveyComponent(
    interaction: MessageComponentInteraction,
    component: SurveyComponentId,
  ): Promise<InteractionReply> {
    const discordId = callerDiscordId(interaction);

    switch (component.kind) {
      case 'fill':
        return openSurveyPanel(discordId, component.surveyId, this.deps);

      case 'select':
        return chooseSurveyOption(
          discordId,
          component.surveyId,
          interaction.data.values?.[0],
          this.deps,
        );

      case 'level':
        return answerSurveyLevel(discordId, component, this.deps);

      default:
        return assertNever(component, 'Thành phần khảo sát ngoài dự kiến');
    }
  }

  /**
   * Answer a submitted modal. The leave form is the only one the bot opens, so a different
   * `custom_id` is a form from an older deploy.
   * @param interaction - The validated submission
   * @returns The private answer
   */
  private async routeModalSubmit(
    interaction: ModalSubmitInteraction,
  ): Promise<InteractionReply> {
    if (interaction.data.custom_id !== LEAVE_MODAL_ID) {
      return ephemeralText(STALE_FORM);
    }

    return submitLeave(
      callerDiscordId(interaction),
      readLeaveModal(interaction),
      this.deps,
    );
  }

  /** The services and configuration a command may reach, bundled once. */
  private get deps(): CommandDeps {
    return {
      attendance: this.attendance,
      leaves: this.leaves,
      autoAttend: this.autoAttend,
      classSurveys: this.classSurveys,
      battleSessions: this.battleSessions,
      characters: this.characters,
      actors: this.actors,
      links: {
        webOrigin: this.config.get('WEB_ORIGIN', { infer: true }),
      },
      channels: this.channels,
      reminders: this.reminders,
      rest: this.rest,
      clock: this.clock,
      povs: this.povs,
      povAnnouncer: this.povAnnouncer,
      audit: this.audit,
      bonds: this.bonds,
    };
  }
}
