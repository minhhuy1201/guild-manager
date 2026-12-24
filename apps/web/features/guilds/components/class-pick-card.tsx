import Image from "next/image";

import { GUILD_CLASS_LABEL, GUILD_CLASS_OPTIONS, type GuildClass } from "@guild/shared/enums";

import { SectionTitle } from "@/components/shared/section-title";
import { Card, CardContent } from "@/components/ui/card";
import { GUILD_CLASS_IMAGE, guildClassSurface } from "@/lib/guild-class";
import type { PickOption } from "../lib/discord-picks";
import { DiscordPickField } from "./discord-pick-field";

interface ClassPickCardProps {
  title: string;
  /** One line under the title: what the picks are for */
  description: string;
  /** Prefix of each dropdown's id, followed by the class */
  idPrefix: string;
  /** Word before the class name in each label, so two cards on one tab never name a field alike */
  labelPrefix?: string;
  /** The picked id of each class, null when nothing is picked */
  picks: Record<GuildClass, string | null>;
  /** The entries of one dropdown, given its picked id */
  optionsFor: (current: string | null) => PickOption[];
  /** Receive every pick after one changed */
  onChange: (next: Record<GuildClass, string | null>) => void;
}

/**
 * A card with one Discord dropdown per class, each on the class's own surface.
 * @param props - See `ClassPickCardProps`
 * @returns The card
 */
export function ClassPickCard({
  title,
  description,
  idPrefix,
  labelPrefix = "",
  picks,
  optionsFor,
  onChange,
}: ClassPickCardProps) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <SectionTitle>{title}</SectionTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {GUILD_CLASS_OPTIONS.map((guildClass) => (
            <div
              key={guildClass}
              className="rounded-inner border p-3"
              style={guildClassSurface(guildClass)}
            >
              <DiscordPickField
                id={`${idPrefix}-${guildClass}`}
                label={`${labelPrefix}${GUILD_CLASS_LABEL[guildClass]}`}
                icon={
                  <Image
                    src={GUILD_CLASS_IMAGE[guildClass]}
                    alt=""
                    width={32}
                    height={32}
                    className="size-8 rounded-full object-cover"
                  />
                }
                value={picks[guildClass]}
                options={optionsFor(picks[guildClass])}
                onChange={(id) => onChange({ ...picks, [guildClass]: id })}
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
