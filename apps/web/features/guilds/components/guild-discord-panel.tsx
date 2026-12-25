"use client";

import { useState } from "react";
import { Shield } from "lucide-react";

import {
  BOT_CHANNEL_PURPOSE_LABEL,
  BOT_CHANNEL_PURPOSES,
} from "@guild/shared/enums";
import type {
  ClassRoles,
  DiscordServerOptions,
  GuildDiscordConfig,
} from "@guild/shared/schemas";

import { ErrorNotice } from "@/components/shared/error-notice";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { SectionTitle } from "@/components/shared/section-title";
import { toastSuccess } from "@/components/shared/toast";
import { UnsavedChangesBar } from "@/components/shared/unsaved-changes-bar";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useSessionRecovery } from "@/hooks/use-session-recovery";
import { useUnsavedWork } from "@/hooks/use-unsaved-work";
import { errorMessageOf } from "@/lib/error-message";
import { combineQueries } from "@/lib/query-group";
import {
  useClassRoles,
  useDiscordServerOptions,
  useGuildDiscordConfig,
  useUpdateClassRoles,
  useUpdateGuildDiscordConfig,
} from "../hooks/use-guild-discord";
import { CHANNEL_PURPOSE_DISPLAY } from "../lib/channel-purposes";
import {
  changedCount,
  channelPickOptions,
  classChannelPickOptions,
  rolePickOptions,
} from "../lib/discord-picks";
import { ClassPickCard } from "./class-pick-card";
import { DiscordPickField } from "./discord-pick-field";

/**
 * The grid of dropdowns. `grid-cols-1` is load-bearing: an implicit column grows to its longest
 * unbroken channel name and widens the whole page on a phone.
 */
const FIELD_GRID = "grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2";

/** Shown in the save bar when a save failed without a message of its own. */
const SAVE_FALLBACK_ERROR = "Không lưu được cấu hình Discord.";

/** The Guild's role, channels and class channels as edited: the config without its read-only fields. */
type GuildPicks = Pick<GuildDiscordConfig, "roleId" | "channels" | "classChannels">;

interface GuildDiscordPanelProps {
  /** Whether the viewer is an Admin, who alone sets the Federation's class roles */
  isAdmin: boolean;
}

/**
 * The "Bang hội" settings tab: the active Guild's Discord role, seven channels and class channels, and
 * for an Admin the class roles of the whole Federation. A Guild Leader sees their own Guild's blocks
 * only. Every dropdown lists the Discord server's own roles and channels; when they cannot be read the
 * tab shows the API's error and offers no field to type an id into.
 * @param props.isAdmin - Whether the viewer is an Admin
 * @returns The tab content
 */
export function GuildDiscordPanel({ isAdmin }: GuildDiscordPanelProps) {
  const configQuery = useGuildDiscordConfig();
  const classRolesQuery = useClassRoles(isAdmin);
  const serverQuery = useDiscordServerOptions();
  // A disabled query stays pending forever, so the class roles join the group only when fetched.
  const state = combineQueries(
    isAdmin
      ? [configQuery, classRolesQuery, serverQuery]
      : [configQuery, serverQuery],
    "Không tải được cấu hình Discord."
  );
  const classRoles = isAdmin ? classRolesQuery.data : null;

  return (
    <QueryBoundary state={state} skeleton={<GuildDiscordSkeleton />}>
      {configQuery.data && classRoles !== undefined && serverQuery.data ? (
        <GuildDiscordForm
          config={configQuery.data}
          classRoles={classRoles}
          server={serverQuery.data}
        />
      ) : null}
    </QueryBoundary>
  );
}

interface GuildDiscordFormProps {
  /** The active Guild's saved configuration */
  config: GuildDiscordConfig;
  /** The saved class roles; null hides their block (the viewer is not an Admin) */
  classRoles: ClassRoles | null;
  /** The Discord server's roles and channels */
  server: DiscordServerOptions;
}

/**
 * The blocks of dropdowns (the class roles only for an Admin) and the save bar holding their unsaved
 * picks.
 * @param props - See `GuildDiscordFormProps`
 * @returns The form
 */
function GuildDiscordForm({ config, classRoles, server }: GuildDiscordFormProps) {
  const [guildDraft, setGuildDraft] = useState<GuildPicks | null>(null);
  const [classDraft, setClassDraft] = useState<ClassRoles | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const updateGuild = useUpdateGuildDiscordConfig();
  const updateClassRoles = useUpdateClassRoles();
  const recoverSession = useSessionRecovery();

  const guildPicks = guildDraft ?? {
    roleId: config.roleId,
    channels: config.channels,
    classChannels: config.classChannels,
  };
  const classPicks = classDraft ?? classRoles;
  const changes =
    changedCount(
      { roleId: config.roleId, ...config.channels },
      { roleId: guildPicks.roleId, ...guildPicks.channels }
    ) +
    changedCount(config.classChannels, guildPicks.classChannels) +
    (classRoles && classPicks ? changedCount(classRoles, classPicks) : 0);
  const saving = updateGuild.isPending || updateClassRoles.isPending;

  useUnsavedWork(changes > 0);

  /** Throw every unsaved pick away. */
  const handleReset = () => {
    setGuildDraft(null);
    setClassDraft(null);
    setSaveError(null);
  };

  /** Save whichever block changed; a block that saved keeps its new value even if the other fails. */
  const handleSave = async () => {
    setSaveError(null);
    try {
      if (guildDraft) {
        await updateGuild.mutateAsync(guildDraft);
        setGuildDraft(null);
      }
      if (classDraft) {
        await updateClassRoles.mutateAsync(classDraft);
        setClassDraft(null);
      }
      toastSuccess("Đã lưu cấu hình Discord.");
    } catch (error) {
      if (recoverSession(error)) return;
      setSaveError(errorMessageOf(error, SAVE_FALLBACK_ERROR));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <SectionTitle>Discord của {config.guildName}</SectionTitle>
          {config.roleId === null ? (
            <ErrorNotice
              message={`${config.guildName} chưa nối Discord: chưa chọn role bang. Thành viên đã có vẫn đăng nhập được, nhưng người mới chưa vào được và bot chưa ping được bang.`}
            />
          ) : null}
          <p className="text-sm text-muted-foreground">
            Danh sách lấy trực tiếp từ server Discord. Kênh bot không xem được sẽ không có trong danh
            sách.
          </p>
          <div className={FIELD_GRID}>
            <DiscordPickField
              id="guild-role"
              label="Role bang"
              icon={<Shield />}
              hint="Người mới cần role này để vào bang. Bot ping role này khi gọi cả bang."
              value={guildPicks.roleId}
              options={rolePickOptions(server.roles, guildPicks.roleId)}
              onChange={(roleId) => setGuildDraft({ ...guildPicks, roleId })}
            />
            {BOT_CHANNEL_PURPOSES.map((purpose) => {
              const { icon: Icon, hint } = CHANNEL_PURPOSE_DISPLAY[purpose];

              return (
                <DiscordPickField
                  key={purpose}
                  id={`guild-channel-${purpose}`}
                  label={`Kênh ${BOT_CHANNEL_PURPOSE_LABEL[purpose]}`}
                  icon={<Icon />}
                  hint={hint}
                  value={guildPicks.channels[purpose]}
                  options={channelPickOptions(
                    purpose,
                    server.channels,
                    guildPicks.channels[purpose]
                  )}
                  onChange={(channelId) =>
                    setGuildDraft({
                      ...guildPicks,
                      channels: { ...guildPicks.channels, [purpose]: channelId },
                    })
                  }
                />
              );
            })}
          </div>
        </CardContent>
      </Card>

      <ClassPickCard
        title="Kênh phái"
        description={`Riêng của ${config.guildName}. Kênh chat của từng phái, được dẫn link trong lời chào người mới.`}
        idPrefix="class-channel"
        labelPrefix="Kênh "
        picks={guildPicks.classChannels}
        optionsFor={(current) => classChannelPickOptions(server.channels, current)}
        onChange={(classChannels) => setGuildDraft({ ...guildPicks, classChannels })}
      />

      {classPicks ? (
        <ClassPickCard
          title="Role phái"
          description="Chung cho cả Liên đoàn. Mỗi role chỉ gán được cho một phái."
          idPrefix="class-role"
          picks={classPicks}
          optionsFor={(current) => rolePickOptions(server.roles, current)}
          onChange={setClassDraft}
        />
      ) : null}

      {changes > 0 ? (
        <UnsavedChangesBar
          message={`${changes} thay đổi chưa lưu`}
          resetLabel="Huỷ"
          saving={saving}
          errorMessages={saveError ? [saveError] : []}
          onSave={() => void handleSave()}
          onReset={handleReset}
        />
      ) : null}
    </div>
  );
}

/** Number of skeleton fields shown while loading: the role and the seven channels. */
const SKELETON_FIELDS = 8;

/**
 * Placeholder shown while the configuration and the server's lists load.
 * @returns Skeleton fields in the form's grid
 */
function GuildDiscordSkeleton() {
  return (
    <Card>
      <CardContent className={FIELD_GRID}>
        {Array.from({ length: SKELETON_FIELDS }, (_, index) => (
          <Skeleton key={index} className="h-20 w-full rounded-lg" />
        ))}
      </CardContent>
    </Card>
  );
}
