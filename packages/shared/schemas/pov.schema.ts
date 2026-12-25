import { z } from "zod";

import { GuildClass } from "../enums/guild-class.enum";
import { MATCH_COUNT_MAX, sessionKindFilterSchema } from "./battle-session.schema";
import { guildIdSchema } from "./guild.schema";
import { type Paged, pageQuerySchema, pagedSchema } from "./paged-list.schema";

/**
 * A POV submission, from `/pov` or the web form. The match must also be within the day's own
 * `matchCount`, which only the service knows.
 */
export const povSubmitSchema = z.object({
  sessionId: z.string().min(1),
  matchIndex: z.number().int().min(1).max(MATCH_COUNT_MAX),
  url: z.url({ protocol: /^(https?)$/, error: "Link POV phải là link http hoặc https." }),
});

export type PovSubmit = z.infer<typeof povSubmitSchema>;

/** One match offered when submitting a POV: the `/pov` picker on Discord and the web dialog. */
export const povMatchChoiceSchema = z.object({
  sessionId: z.string(),
  matchIndex: z.number().int(),
  /** "GW 13/12 · trận 2", built by the API. */
  label: z.string(),
});

export type PovMatchChoice = z.infer<typeof povMatchChoiceSchema>;

/** Where a POV stands, as the caller sees it. */
export const povLabelSchema = z.enum(["VISIBLE", "HIDDEN", "REPLACED", "DELETED"]);

export type PovLabel = z.infer<typeof povLabelSchema>;

/** A POV that members cannot open: every label but VISIBLE. */
export type PovClosedLabel = Exclude<PovLabel, "VISIBLE">;

/** One POV in a list. Never carries the link: only opening a POV returns it, and logs a view. */
export const povRowSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  matchIndex: z.number(),
  /** Display name of the match built by the backend, e.g. "GW 13/12 · trận 2". */
  matchLabel: z.string(),
  /** Captured at submission. */
  submitterName: z.string(),
  /** Captured at submission. */
  guildClass: z.enum(GuildClass),
  /** Captured at submission with `teamName`; null = "Ngoài đội hình". Drives the team colour. */
  teamNumber: z.number().nullable(),
  /** Captured at submission; null = "Ngoài đội hình". */
  teamName: z.string().nullable(),
  /** ISO instant. */
  submittedAt: z.string(),
  label: povLabelSchema,
  isMine: z.boolean(),
});

export type PovRow = z.infer<typeof povRowSchema>;

/** Query of "POV của tôi": paging, and which kind of battle day to keep. */
export const povMineQuerySchema = pageQuerySchema.extend({
  kind: sessionKindFilterSchema,
});

export type PovMineQuery = z.infer<typeof povMineQuerySchema>;

/** One page of "POV của tôi", newest first. */
export const povMinePageSchema = pagedSchema(povRowSchema);

export type PovMinePage = Paged<PovRow>;

/** One started battle day in the POV list. */
export const povDaySummarySchema = z.object({
  sessionId: z.string(),
  /** Display label built by the backend, as for every other battle. */
  label: z.string(),
  /** ISO instant of the battle. */
  dateTime: z.string(),
  isGuildWar: z.boolean(),
  opponent: z.string().nullable(),
  /** Matches the day is played over. */
  matchCount: z.number(),
  /** Visible POVs the caller may see. */
  povCount: z.number(),
});

export type PovDaySummary = z.infer<typeof povDaySummarySchema>;

/** Longest opponent search the day list accepts. */
export const POV_SEARCH_MAX_LENGTH = 100;

/** Query of the battle day list: paging, an opponent search, a kind and "only days with a POV". */
export const povDaysQuerySchema = pageQuerySchema.extend({
  /** Part of the opponent's name; empty means no search. */
  q: z.string().trim().max(POV_SEARCH_MAX_LENGTH).default(""),
  kind: sessionKindFilterSchema,
  /** Only days with at least one POV the caller may see. */
  hasPov: z.stringbool().default(false),
});

export type PovDaysQuery = z.infer<typeof povDaysQuerySchema>;

/** One page of started battle days, newest first. */
export const povDaysPageSchema = pagedSchema(povDaySummarySchema);

export type PovDaysPage = Paged<PovDaySummary>;

/** One battle day's POVs, grouped by match. */
export const povDayDetailSchema = z.object({
  day: povDaySummarySchema,
  /** One entry per match, match 1 first, each present even with no POV. */
  matches: z.array(
    z.object({
      matchIndex: z.number(),
      povs: z.array(povRowSchema),
    }),
  ),
});

export type PovDayDetail = z.infer<typeof povDayDetailSchema>;

/** What opening a POV gives: the link, or why there is none. */
export const povOpenResultSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("OK"),
    pov: povRowSchema,
    url: z.string(),
    /** The YouTube player URL; null when the link is not YouTube. */
    embedUrl: z.string().nullable(),
  }),
  z.object({ status: z.literal("HIDDEN") }),
  z.object({ status: z.literal("DELETED") }),
  z.object({
    status: z.literal("REPLACED"),
    /** The submitter's visible POV for that match now, null when there is none. */
    currentPovId: z.string().nullable(),
  }),
  /** Someone else's POV and the caller lacks the POV Capability; nothing about the POV is said. */
  z.object({ status: z.literal("NO_ACCESS") }),
  /** Told to an Admin only: the POV belongs to another Guild than the active one. */
  z.object({ status: z.literal("OTHER_GUILD"), guildId: guildIdSchema }),
]);

export type PovOpenResult = z.infer<typeof povOpenResultSchema>;

/** An open that ends with no link: every status but OK and the one that leads to another Guild. */
export type PovClosedStatus = Exclude<PovOpenResult["status"], "OK" | "OTHER_GUILD">;

/** Body of the hide / unhide call. */
export const povHiddenSchema = z.object({ hidden: z.boolean() });

export type PovHidden = z.infer<typeof povHiddenSchema>;

/** Why a saved POV did not reach the POV channel. */
export const povPostFailureSchema = z.enum(["NO_CHANNEL", "DISCORD_FAILED"]);

export type PovPostFailure = z.infer<typeof povPostFailureSchema>;

/** The result of submitting a POV: always saved, posted to Discord or not. */
export const povSubmitOutcomeSchema = z.discriminatedUnion("posted", [
  z.object({ posted: z.literal(true), pov: povRowSchema }),
  z.object({ posted: z.literal(false), pov: povRowSchema, reason: povPostFailureSchema }),
]);

export type PovSubmitOutcome = z.infer<typeof povSubmitOutcomeSchema>;
