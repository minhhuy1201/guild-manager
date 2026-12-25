import {
  CAPABILITY_LABEL,
  GRANTABLE_COMMAND_LABEL,
  GUILD_CLASS_LABEL,
  GUILD_ROLE_LABEL,
} from "@guild/shared/enums";
import { memberSnapshotSchema, type MemberSnapshot } from "@guild/shared/schemas";

/** A Guild a snapshot may name by id. */
interface NamedGuild {
  id: string;
  name: string;
}

/** A change in words: a heading and one line per item. */
export interface AuditChangeText {
  title: string;
  lines: string[];
}

const EMPTY_VALUE = "Không có";

/**
 * A list of labels as one value.
 * @param labels - The labels
 * @returns Them joined, or a word for none
 */
function listed(labels: string[]): string {
  return labels.join(", ") || EMPTY_VALUE;
}

/**
 * The fields of a member in words, always in the same order.
 * @param member - The snapshot
 * @param guilds - Guilds to name the Guild id with
 * @returns Label and value per field
 */
function memberFields(member: MemberSnapshot, guilds: readonly NamedGuild[]): [string, string][] {
  return [
    ["Tên", member.name],
    ["Lưu phái", GUILD_CLASS_LABEL[member.guildClass]],
    ["Vai trò", GUILD_ROLE_LABEL[member.role]],
    ["Quyền", listed(member.capabilities.map((capability) => CAPABILITY_LABEL[capability]))],
    ["Lệnh", listed(member.grantedCommands.map((command) => GRANTABLE_COMMAND_LABEL[command]))],
    ["Discord ID", member.discordId ?? EMPTY_VALUE],
    ["Bang", guilds.find((guild) => guild.id === member.guildId)?.name ?? member.guildId],
  ];
}

/**
 * The names added to and removed from a member's Bonds.
 * @param before - Names before
 * @param after - Names after
 * @returns The lines
 */
function bondLines(before: string[], after: string[]): string[] {
  const added = after.filter((name) => !before.includes(name));
  const removed = before.filter((name) => !after.includes(name));

  return [
    ...(added.length > 0 ? [`Thêm: ${added.join(", ")}`] : []),
    ...(removed.length > 0 ? [`Gỡ: ${removed.join(", ")}`] : []),
  ];
}

/**
 * Whether a value is a list of member names, the shape of a Bond change.
 * @param value - Stored JSON
 * @returns True for an array of strings
 */
function isNameList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/**
 * A change that kept at least one line, or a sentence saying nothing differs.
 * @param lines - The changed items
 * @returns The change
 */
function changed(lines: string[]): AuditChangeText {
  return { title: "Thay đổi", lines: lines.length > 0 ? lines : ["Không mục nào thay đổi."] };
}

/**
 * Put the before and after of an entry into words.
 * @param before - Stored JSON, null for a created member
 * @param after - Stored JSON, null for a deleted member
 * @param guilds - Guilds to name a Guild id with
 * @returns The change, or null when the data is neither a member nor a Bond change
 */
export function describeAuditChange(
  before: unknown,
  after: unknown,
  guilds: readonly NamedGuild[]
): AuditChangeText | null {
  if (isNameList(before) && isNameList(after)) return changed(bondLines(before, after));

  const schema = memberSnapshotSchema.nullable();
  const old = schema.safeParse(before);
  const next = schema.safeParse(after);
  if (!old.success || !next.success) return null;

  if (old.data && next.data) {
    const oldFields = memberFields(old.data, guilds);

    return changed(
      memberFields(next.data, guilds).flatMap(([label, value], index) => {
        const oldValue = oldFields[index][1];
        return oldValue === value ? [] : [`${label}: ${oldValue}, thành ${value}`];
      })
    );
  }

  const member = old.data ?? next.data;
  if (!member) return null;

  return {
    title: old.data ? "Thành viên đã xoá" : "Thành viên mới",
    lines: memberFields(member, guilds).map(([label, value]) => `${label}: ${value}`),
  };
}
