"use client";

import { useMemo } from "react";

import { SLOTS_PER_TEAM } from "@guild/shared/lib";
import type { TeamColor, TeamIcon } from "@guild/shared/enums";
import type { TeamColors, TeamIcons, TeamNames } from "@guild/shared/schemas";

import { Spinner } from "@/components/shared/spinner";
import { cn } from "@/lib/utils";
import { createMockFormation } from "../lib/mock-formation";
import type { PoolCandidate } from "../lib/pool";
import { teamLabel } from "../lib/team-label";
import { useTeamViewStore } from "../store/team-view-store";
import type {
  Assignment,
  FormationLayout,
  Notes,
  Slot,
} from "../types/formation";
import { FormationBanner } from "./formation-banner";
import { TeamColumn } from "./team-column";
import { TeamRowGroup } from "./team-row-group";
import { TeamRowHeading } from "./team-row-heading";
import { TeamSwitcher, type TeamChip } from "./team-switcher";

/** Layout is static data, built once at module load. */
const FORMATION = createMockFormation();

/** Teams in one row of the grid, and so in one foldable group. */
const TEAMS_PER_ROW = 5;

interface FormationGridProps {
  /** Banner headline shown above the columns */
  bannerTitle: string;
  /** Whether the battle on screen is the Guild War — the banner marks it */
  isGuildWar: boolean;
  /** Whether the battle on screen is already played — the banner says so */
  locked: boolean;
  /** Assignment currently shown — a draft, or the saved copy */
  assignment: Assignment;
  /** Members and Guests indexed by occupant id */
  occupantsById: Map<string, PoolCandidate>;
  /** Render without drag handles */
  readOnly?: boolean;
  /** Ids of members who are placed but marked absent for this battle */
  absentIds: Set<string>;
  /** Notes currently shown, keyed by slot id */
  notes: Notes;
  /** Called with the raw text when a slot's note changes */
  onNoteChange: (slotId: string, text: string) => void;
  /** Team names, keyed by team number. A team with no key shows its number. */
  names: TeamNames;
  /** Called with the committed name when a team header is edited */
  onNameChange: (team: number, name: string) => void;
  /** Colours Managers picked, keyed by team number. A team with no key shows its default colour. */
  colors: TeamColors;
  /** Called with the picked colour when a team header's colour button is used */
  onColorChange: (team: number, color: TeamColor | null) => void;
  /** Team icons, keyed by team number. A team with no key shows its colour dot. */
  icons: TeamIcons;
  /** Called with the picked icon; `null` puts the team back on its colour dot */
  onIconChange: (team: number, icon: TeamIcon | null) => void;
  /** True while a save is in flight — the grid is covered and frozen */
  saving?: boolean;
  /** Where the grid is drawn: the admin's screen, or the Discord image */
  layout?: FormationLayout;
  /**
   * Stored match number (1-based) of the capture sheet's grid. Set, it marks each team card that
   * has someone in it for the Team notice image; left out, no card is marked.
   */
  captureMatchIndex?: number;
}

/**
 * The whole formation: ten team columns laid out with CSS Grid, five per row on
 * large screens — two rows of five, each column holding a slot and its note side
 * by side. Slots are stored flat and grouped by team here, so changing the team
 * count only means changing the layout builder.
 *
 * Each row is its own grid inside a `TeamRowGroup`, which folds it away on the admin's screen;
 * rows carry the same gap as the columns, so two grids read as the one grid they replace.
 *
 * A banner as wide as the rows sits on top, naming the battle and the match.
 *
 * `layout` gathers what the Discord image and the focus mode do differently from the screen. The
 * image differs in two ways, both for one reason -
 * the image is read on its own, without the tabs and the controls around it: five columns whatever
 * the window, and the tall banner as its only headline. The screen keeps the banner to one line,
 * since the day tab right above it already names the battle. `focus` keeps the screen's grid but
 * leaves the banner out (the top bar of the mode names the battle) and shows each row open under a
 * plain heading instead of a foldable group.
 *
 * Takes the assignment as a prop rather than reading the store: what shows is
 * the draft when one exists and the saved copy otherwise, and that merge
 * belongs to the screen hook.
 * @param bannerTitle - Banner headline shown above the columns
 * @param isGuildWar - Whether the battle on screen is the Guild War
 * @param locked - Whether the battle on screen is already played
 * @param assignment - Assignment currently shown
 * @param occupantsById - Members and Guests indexed by occupant id
 * @param readOnly - Render without drag handles
 * @param absentIds - Ids of placed members who dropped out
 * @param notes - Notes currently shown, keyed by slot id
 * @param onNoteChange - Called with the raw text when a slot's note changes
 * @param names - Team names, keyed by team number
 * @param colors - Chosen team colours, keyed by team number
 * @param onColorChange - Called with the picked colour
 * @param icons - Chosen team icons, keyed by team number
 * @param onIconChange - Called with the picked icon
 * @param onNameChange - Called with the committed name of a team
 * @param saving - True while a save is in flight
 * @param layout - Where the grid is drawn, the screen by default
 * @param captureMatchIndex - Match number that marks the team cards for capture
 * @returns Grid of team columns
 */
export function FormationGrid({
  bannerTitle,
  isGuildWar,
  locked,
  assignment,
  occupantsById,
  readOnly = false,
  absentIds,
  notes,
  onNoteChange,
  names,
  colors,
  onColorChange,
  icons,
  onIconChange,
  onNameChange,
  saving = false,
  layout = "screen",
  captureMatchIndex,
}: FormationGridProps) {
  const isCapture = layout === "capture";
  const isFocus = layout === "focus";

  const teams = useMemo(() => {
    const grouped = new Map<number, Slot[]>();

    for (const slot of FORMATION.slots) {
      const slots = grouped.get(slot.team) ?? [];
      slots.push(slot);
      grouped.set(slot.team, slots);
    }

    return [...grouped.entries()]
      .sort(([a], [b]) => a - b)
      .map(([team, slots]) => ({
        team,
        slots: [...slots].sort((a, b) => a.position - b.position),
      }));
  }, []);

  /** The teams cut into the rows the grid draws them in, five per row. */
  const rows = useMemo(() => {
    const chunks: (typeof teams)[] = [];

    for (let i = 0; i < teams.length; i += TEAMS_PER_ROW) {
      chunks.push(teams.slice(i, i + TEAMS_PER_ROW));
    }

    return chunks;
  }, [teams]);

  const occupants = useMemo(() => {
    const map = new Map<string, PoolCandidate>();

    for (const [slotId, characterId] of Object.entries(assignment)) {
      if (characterId === null) continue;
      const character = occupantsById.get(characterId);
      if (character) map.set(slotId, character);
    }

    return map;
  }, [assignment, occupantsById]);

  /**
   * Count the slots of a team that hold someone.
   * @param slots - Slots to count
   * @returns How many of them are taken
   */
  const countFilled = (slots: Slot[]) =>
    slots.filter((slot) => occupants.has(slot.id)).length;

  const selectedTeam = useTeamViewStore((s) => s.selectedTeam);
  const selectTeam = useTeamViewStore((s) => s.selectTeam);
  const chips: TeamChip[] = teams.map(({ team, slots }) => ({
    team,
    label: teamLabel(team, names[String(team)] ?? ""),
    filled: countFilled(slots),
  }));

  return (
    <div className="relative">
      <div className="flex flex-col gap-3">
        {/* The screen's session tab above already names this battle, so only the capture, which has
            no tab, carries the banner. */}
        {isCapture ? (
          <FormationBanner
            title={bannerTitle}
            isGuildWar={isGuildWar}
            locked={locked}
            size="tall"
          />
        ) : null}

        {/* Below `md` the screen shows one team at a time: ten teams stacked made the page almost
            6,000px tall on a phone. The capture always holds all ten, whatever the window. */}
        {isCapture ? null : (
          <TeamSwitcher
            teams={chips}
            slotsPerTeam={SLOTS_PER_TEAM}
            selectedTeam={selectedTeam}
            onSelect={selectTeam}
          />
        )}

        {rows.map((row) => {
          const first = row[0].team;
          const last = row[row.length - 1].team;
          const filled = row.reduce(
            (count, { slots }) => count + countFilled(slots),
            0
          );

          const grid = (
            <div
              key={first}
              className={cn(
                "grid gap-3",
                isCapture
                  ? "grid-cols-5"
                  : "grid-cols-1 md:grid-cols-2 lg:grid-cols-5"
              )}
            >
              {row.map(({ team, slots }) => (
                <TeamColumn
                  key={team}
                  team={team}
                  name={names[String(team)] ?? ""}
                  onNameChange={onNameChange}
                  colors={colors}
                  onColorChange={onColorChange}
                  icons={icons}
                  onIconChange={onIconChange}
                  slots={slots}
                  occupants={occupants}
                  readOnly={readOnly}
                  absentIds={absentIds}
                  notes={notes}
                  onNoteChange={onNoteChange}
                  captureMatchIndex={captureMatchIndex}
                  // Hidden with CSS, not left out of the tree: no screen size to read in JS (so no
                  // hydration mismatch), and every slot stays registered with dnd-kit from `md` up.
                  className={
                    !isCapture && team !== selectedTeam
                      ? "max-md:hidden"
                      : undefined
                  }
                />
              ))}
            </div>
          );

          // The image sent to Discord is read on its own, so it never folds: all ten teams, no
          // headers, and nothing wrapping the row that the screen does not have either.
          if (isCapture) return grid;

          return isFocus ? (
            <section key={first} className="flex flex-col gap-3">
              <TeamRowHeading
                label={`Đội ${first}-${last}`}
                filled={filled}
                total={row.length * SLOTS_PER_TEAM}
              />
              {grid}
            </section>
          ) : (
            <TeamRowGroup
              key={first}
              label={`Đội ${first}-${last}`}
              filled={filled}
              total={row.length * SLOTS_PER_TEAM}
            >
              {grid}
            </TeamRowGroup>
          );
        })}
      </div>

      {/* Covers the grid rather than only spinning inside the toolbar button:
          the eyes are down here, and the cover also keeps a drag or a keystroke
          from landing on a formation already on its way to the server. */}
      {saving ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 rounded-container bg-background/60 text-sm font-medium backdrop-blur-[1px]">
          <Spinner />
          Đang lưu đội hình...
        </div>
      ) : null}
    </div>
  );
}
