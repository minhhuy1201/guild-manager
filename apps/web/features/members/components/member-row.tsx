"use client";

import { HeartHandshake } from "lucide-react";
import { GuildRole, GUILD_ROLE_LABEL } from "@guild/shared/enums";
import type { GuildMember } from "@guild/shared/schemas";

import {
  DeleteAction,
  EditAction,
  RowActionButton,
  RowActions,
} from "@/components/shared/action-buttons";
import { GuildClassIcon } from "@/components/shared/guild-class-icon";
import { Badge } from "@/components/ui/badge";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ACTIONS_COLUMN, DISCORD_COLUMN } from "../lib/columns";
import type { MemberAccess } from "../lib/member-access";
import { ViewOnlyMark } from "./view-only-mark";

/** Badge variant per role: the administrator and the Guild Leader stand out, everyone else stays quiet. */
const ROLE_BADGE_VARIANT: Record<
  GuildRole,
  React.ComponentProps<typeof Badge>["variant"]
> = {
  [GuildRole.ADMIN]: "default",
  [GuildRole.GUILD_LEADER]: "default",
  [GuildRole.MANAGER]: "secondary",
  [GuildRole.MEMBER]: "outline",
};

interface MemberRowProps {
  /** Member of this row */
  member: GuildMember;
  /** What the viewer may do to this row */
  access: MemberAccess;
  /** Called on the Bond button */
  onBonds: (member: GuildMember) => void;
  /** Called on Edit */
  onEdit: (member: GuildMember) => void;
  /** Called on Delete */
  onDelete: (member: GuildMember) => void;
}

/**
 * One member row in the management table. Read-only: every change goes through the member form.
 * @param props.member - Member of this row
 * @param props.access - What the viewer may do to this row
 * @param props.onBonds - Called on the Bond button
 * @param props.onEdit - Called on Edit
 * @param props.onDelete - Called on Delete
 * @returns The table row
 */
export function MemberRow({
  member,
  access,
  onBonds,
  onEdit,
  onDelete,
}: MemberRowProps) {
  return (
    <TableRow>
      <TableCell className="font-medium">{member.name}</TableCell>
      <TableCell>
        <GuildClassIcon guildClass={member.guildClass} />
      </TableCell>
      <TableCell className={DISCORD_COLUMN}>
        {member.discordId === null ? (
          <span className="text-sm text-muted-foreground">Chưa liên kết</span>
        ) : (
          <div className="flex flex-col">
            <span className="text-sm">
              {member.discordUsername ?? member.discordId}
            </span>
            <span className="text-xs text-muted-foreground">
              {member.lastLoginAt
                ? formatDateTime(member.lastLoginAt)
                : "Chưa đăng nhập lần nào"}
            </span>
          </div>
        )}
      </TableCell>
      <TableCell>
        <Badge variant={ROLE_BADGE_VARIANT[member.role]}>
          {GUILD_ROLE_LABEL[member.role]}
        </Badge>
      </TableCell>
      <TableCell className={cn("text-center", ACTIONS_COLUMN)}>
        {access.canEdit ? (
          <RowActions className="max-sm:gap-0">
            <RowActionButton
              label={`Nhất Tuyến Khiên của ${member.name}`}
              icon={<HeartHandshake className="size-4" />}
              onClick={() => onBonds(member)}
            />
            <EditAction
              label={`Sửa ${member.name}`}
              onClick={() => onEdit(member)}
            />
            {access.canDelete && (
              <DeleteAction
                label={`Xoá ${member.name}`}
                onClick={() => onDelete(member)}
              />
            )}
          </RowActions>
        ) : (
          <ViewOnlyMark reason={access.viewOnlyReason} />
        )}
      </TableCell>
    </TableRow>
  );
}
