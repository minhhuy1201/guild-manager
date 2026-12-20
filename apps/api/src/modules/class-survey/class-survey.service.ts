import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { GuildClass } from '@guild/shared/enums';
import {
  classSurveyTitleSchema,
  SURVEY_TITLE_MAX_LENGTH,
} from '@guild/shared/schemas';
import type {
  ClassSurvey,
  ClassSurveyAnswer,
  ClassSurveyAnswerInput,
  ClassSurveyView,
  GuildId,
} from '@guild/shared/schemas';

import { Clock, type RequestActor } from '../../common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { CharactersService } from '../characters/characters.public';
import {
  toClassSurvey,
  toClassSurveyAnswer,
  toClassSurveyView,
} from './class-survey.codec';

const DEADLINE_PASSED = 'Hạn chót đã qua, không mở được đợt khảo sát.';
/** A member who has not answered the open survey. */
export type UnansweredMember = {
  id: string;
  name: string;
  /** null when no Discord account is linked - they cannot be pinged */
  discordId: string | null;
};

/** The open survey with the members who have not answered it yet. */
export type SurveyReminderTargets = {
  survey: ClassSurvey;
  unanswered: UnansweredMember[];
};

/** One member's slice of a survey: what the Discord answer panel draws, without the whole guild. */
export type SurveyPanelData = {
  /** The survey, open or not - the caller decides what a closed one means */
  survey: ClassSurvey;
  /** The member's class right now */
  fromClass: GuildClass;
  /** Their saved answer, null until they answer */
  answer: ClassSurveyAnswer | null;
};

const SURVEY_NOT_FOUND = 'Không tìm thấy đợt khảo sát.';
const SURVEY_CLOSED = 'Đợt khảo sát đã đóng, không sửa được câu trả lời.';
const NO_CHARACTER = 'Tài khoản này chưa gắn với thành viên nào.';
const SAME_CLASS = 'Phái muốn chuyển phải khác phái hiện tại.';
const TITLE_INVALID = `Tên đợt khảo sát phải có 1 đến ${SURVEY_TITLE_MAX_LENGTH} ký tự.`;
const ALREADY_OPEN = 'Đang có một đợt khảo sát chưa hết hạn.';
const OTHER_GUILD = 'Chỉ thành viên của bang mới trả lời được khảo sát này.';

/** Advisory lock key prefix; the Guild id follows, so openers of different Guilds never wait on each other. */
const OPEN_LOCK_PREFIX = 'class-survey-open:';

/**
 * Class surveys: a named round with a deadline, open while `now < closesAt`. Each Guild runs its own:
 * opening one while another of the same Guild is open is refused, so a Guild never has two competing.
 */
@Injectable()
export class ClassSurveyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly characters: CharactersService,
    private readonly clock: Clock,
  ) {}

  /**
   * Open a survey.
   * @param guildId - The Guild the survey belongs to
   * @param title - Name shown to members
   * @param closesAt - The deadline instant
   * @param actor - JWT payload of whoever opens it; its `sub` is kept as `createdById`
   * @returns The new survey
   * @throws BadRequestException when the title is empty or too long, the deadline is not in the
   *   future, or another survey of the same Guild is open
   */
  async open(
    guildId: GuildId,
    title: string,
    closesAt: Date,
    actor: RequestActor,
  ): Promise<ClassSurvey> {
    const parsedTitle = classSurveyTitleSchema.safeParse(title);

    if (!parsedTitle.success) {
      throw new BadRequestException(TITLE_INVALID);
    }

    return this.prisma.$transaction(async (tx) => {
      // Serialises openers of one Guild: the "is one open" read and the create after it must not
      // interleave with another opener (two admins at once), or two surveys end up open. Keyed by
      // Guild, so the other Guild opening its own round never waits. Released at commit/rollback.
      const lockKey = `${OPEN_LOCK_PREFIX}${guildId}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const now = this.clock.now();

      if (closesAt <= now) throw new BadRequestException(DEADLINE_PASSED);

      const open = await tx.classSurvey.findFirst({
        where: { guildId, closesAt: { gt: now } },
      });
      if (open) throw new BadRequestException(ALREADY_OPEN);

      const created = await tx.classSurvey.create({
        data: {
          guildId,
          title: parsedTitle.data,
          closesAt,
          createdAt: now,
          createdById: actor.sub,
        },
      });

      return toClassSurvey(created, now);
    });
  }

  /**
   * Save the caller's own answer, replacing an earlier one. The caller's class at this moment is
   * kept as `fromClass`, so a later edit of their profile does not move the result.
   * @param guildId - The active Guild; a survey of another Guild reads as missing
   * @param surveyId - Survey being answered
   * @param actor - JWT payload of the answerer; its `sub` (Discord id) finds their Character
   * @param input - Stay, or move to another class with a confidence
   * @returns The saved answer
   * @throws NotFoundException when the survey does not exist in the Guild or the caller has no Character
   * @throws ForbiddenException when the caller is not a member of the survey's Guild (an Admin
   *   viewing another Guild)
   * @throws BadRequestException when the survey is closed or the target is the caller's current class
   */
  async answer(
    guildId: GuildId,
    surveyId: string,
    actor: RequestActor,
    input: ClassSurveyAnswerInput,
  ): Promise<ClassSurveyAnswer> {
    const now = this.clock.now();
    const [survey, character] = await Promise.all([
      this.prisma.classSurvey.findFirst({ where: { id: surveyId, guildId } }),
      this.characters.findByDiscordId(actor.sub),
    ]);

    if (!survey) throw new NotFoundException(SURVEY_NOT_FOUND);
    if (!character) throw new NotFoundException(NO_CHARACTER);
    if (character.guildId !== guildId)
      throw new ForbiddenException(OTHER_GUILD);
    if (survey.closesAt <= now) throw new BadRequestException(SURVEY_CLOSED);
    // The profile column holds the shared enum's values (prisma-enum-sync.spec.ts keeps them in step).
    const fromClass = character.guildClass as GuildClass;
    if (input.kind === 'CHANGE' && input.targetClass === fromClass) {
      throw new BadRequestException(SAME_CLASS);
    }

    const fields = {
      fromClass,
      targetClass: input.kind === 'CHANGE' ? input.targetClass : null,
      confidence: input.kind === 'CHANGE' ? input.confidence : null,
      answeredAt: now,
    };
    const saved = await this.prisma.classSurveyAnswer.upsert({
      where: { surveyId_characterId: { surveyId, characterId: character.id } },
      create: { surveyId, characterId: character.id, ...fields },
      update: fields,
    });

    return toClassSurveyAnswer(saved);
  }

  /**
   * The Guild's open survey, else its latest closed one, with a row per member of the Guild.
   * @param guildId - The active Guild
   * @returns The view; `survey` is null when the Guild has never run one
   */
  async current(guildId: GuildId): Promise<ClassSurveyView> {
    const now = this.clock.now();
    const survey =
      (await this.prisma.classSurvey.findFirst({
        where: { guildId, closesAt: { gt: now } },
      })) ??
      (await this.prisma.classSurvey.findFirst({
        where: { guildId },
        orderBy: { closesAt: 'desc' },
      }));

    const [answers, members] = await Promise.all([
      survey
        ? this.prisma.classSurveyAnswer.findMany({
            where: { surveyId: survey.id },
          })
        : [],
      this.characters.listRowsInGuild(guildId),
    ]);

    return toClassSurveyView(survey, answers, members, now);
  }

  /**
   * One member's view of one survey: the survey, their class now and their answer. Narrower than
   * `current()`, which reads every answer and Character - the Discord panel runs inside a 3 second
   * budget and needs only one row.
   * @param guildId - The member's Guild; a survey of another Guild reads as missing
   * @param surveyId - Survey the panel belongs to
   * @param characterId - The member
   * @returns The slice, or null when the survey does not exist in the Guild or the Character does not exist
   */
  async panelFor(
    guildId: GuildId,
    surveyId: string,
    characterId: string,
  ): Promise<SurveyPanelData | null> {
    const now = this.clock.now();
    const survey = await this.prisma.classSurvey.findFirst({
      where: { id: surveyId, guildId },
    });

    if (!survey) return null;

    const [answer, character] = await Promise.all([
      this.prisma.classSurveyAnswer.findUnique({
        where: { surveyId_characterId: { surveyId, characterId } },
      }),
      this.characters.findById(characterId),
    ]);

    if (!character) return null;

    return {
      survey: toClassSurvey(survey, now),
      // The profile column holds the shared enum's values (prisma-enum-sync.spec.ts keeps them in step).
      fromClass: character.guildClass as GuildClass,
      answer: answer ? toClassSurveyAnswer(answer) : null,
    };
  }

  /**
   * Who in a Guild still owes an answer to its open survey.
   * @param guildId - The Guild to remind
   * @returns The open survey and every member of the Guild without an answer, or null when the
   *   Guild has no survey open
   */
  async unanswered(guildId: GuildId): Promise<SurveyReminderTargets | null> {
    const now = this.clock.now();
    const survey = await this.prisma.classSurvey.findFirst({
      where: { guildId, closesAt: { gt: now } },
    });

    if (!survey) return null;

    const [answers, members] = await Promise.all([
      this.prisma.classSurveyAnswer.findMany({
        where: { surveyId: survey.id },
        select: { characterId: true },
      }),
      this.characters.listRowsInGuild(guildId),
    ]);
    const answered = new Set(answers.map((answer) => answer.characterId));

    return {
      survey: toClassSurvey(survey, now),
      unanswered: members
        .filter((member) => !answered.has(member.id))
        .map(({ id, name, discordId }) => ({ id, name, discordId })),
    };
  }
}
