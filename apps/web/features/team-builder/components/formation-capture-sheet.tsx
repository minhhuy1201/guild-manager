"use client";

import type {
  SessionFormation,
  TeamColors,
  TeamIcons,
  TeamNames,
} from "@guild/shared/schemas";

import { buildBannerTitle } from "../lib/banner-title";
import type { PoolCandidate } from "../lib/pool";
import type { MatchDraft } from "../types/formation";
import { BondMarksContext } from "./bond-marks-context";
import { FormationGrid } from "./formation-grid";

/**
 * Marks a node the Discord announcement screenshots. The capture step finds its nodes by this
 * attribute rather than by threading refs down through the dialog that owns the confirm click —
 * the attribute is also what the test asserts on, so there is one way in, not two.
 */
export const CAPTURE_NODE_ATTRIBUTE = "data-formation-capture";

/**
 * How wide each captured line-up is rendered, in CSS pixels.
 *
 * At 1280 a column left the name roughly 70px, which truncated every member to four or five
 * characters — while the browser, whose shell is `max-w-[1600px]`, read the same roster at eight or
 * nine on about 110px. What a slot spends on avatar, gaps and padding does not grow with the column,
 * so the name keeps most of every pixel added here: 1920 puts it near 150px, past the browser.
 *
 * The ceiling on this number is `ANNOUNCEMENT_IMAGE_MAX_CHARS`. The image travels to Discord as
 * base64 in a JSON body, and the content is the same height whatever the width, so the pixel count —
 * and the payload with it — grows in step with this constant. 1920 leaves headroom; a further step
 * should be measured against that limit, not assumed.
 */
const CAPTURE_WIDTH = 1920;

interface FormationCaptureSheetProps {
  /** The battle day being announced — the banner is built from it */
  session: SessionFormation;
  /** Matches of that day, in order; one image is captured per entry */
  matches: MatchDraft[];
  /** Members and Guests indexed by occupant id */
  occupantsById: Map<string, PoolCandidate>;
  /** Ids of members who are placed but marked absent for this battle */
  absentIds: Set<string>;
  /** Team names, keyed by team number */
  names: TeamNames;
  /** Chosen team colours, keyed by team number */
  colors: TeamColors;
  /** Chosen team icons, keyed by team number */
  icons: TeamIcons;
}

/**
 * A copy of the day's line-ups, drawn outside the viewport for the screenshot.
 *
 * Positioned off to the left rather than hidden: snapDOM reads real layout, and a subtree with
 * `display: none` measures zero in every direction. Its width is pinned and the grid forced to five
 * columns so the image is the same picture whatever window the admin happens to be on — without
 * that, announcing from a narrow laptop sends the guild a one-column strip ten screens tall.
 *
 * Each team card with someone in it is marked for the Team notice image, which is why the sheet
 * must stay mounted while the direct messages go out.
 *
 * Read-only: no drag handles, no note inputs to focus. The banner rides inside the grid already,
 * so screenshotting the grid is what puts the battle's name on the image. Bond marks are switched off
 * here whatever the screen around it shows: they are not part of the image.
 *
 * @param session - The battle day being announced
 * @param matches - Matches of that day, in order
 * @param occupantsById - Members and Guests indexed by occupant id
 * @param absentIds - Ids of placed members who dropped out
 * @param names - Team names, keyed by team number
 * @param colors - Chosen team colours, keyed by team number
 * @param icons - Chosen team icons, keyed by team number
 * @returns The off-screen sheet, one grid per match
 */
export function FormationCaptureSheet({
  session,
  matches,
  occupantsById,
  absentIds,
  names,
  colors,
  icons,
}: FormationCaptureSheetProps) {
  return (
    <BondMarksContext value={null}>
      <div
        aria-hidden
        className="pointer-events-none fixed top-0 left-[-10000px] z-[-1]"
      >
        {matches.map((match, index) => (
          <div
            key={index}
            {...{ [CAPTURE_NODE_ATTRIBUTE]: String(index) }}
            className="bg-background p-4"
            style={{ width: CAPTURE_WIDTH }}
          >
            <FormationGrid
              bannerTitle={buildBannerTitle({
                isGuildWar: session.isGuildWar,
                dateTime: session.dateTime,
                opponent: session.opponent,
                activeMatchIndex: index,
                draftMatchCount: matches.length,
                scheduledMatchCount: session.matchCount,
              })}
              isGuildWar={session.isGuildWar}
              locked={false}
              assignment={match.assignment}
              occupantsById={occupantsById}
              readOnly
              absentIds={absentIds}
              notes={match.notes}
              onNoteChange={() => {}}
              names={names}
              onNameChange={() => {}}
              colors={colors}
              onColorChange={() => {}}
              icons={icons}
              onIconChange={() => {}}
              layout="capture"
              captureMatchIndex={index + 1}
            />
          </div>
        ))}
      </div>
    </BondMarksContext>
  );
}
