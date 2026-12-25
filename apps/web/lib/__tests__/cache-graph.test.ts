import { describe, expect, it } from "vitest";

import { attendanceKeys } from "@/features/attendance/api/attendance-keys";
import { bondKeys } from "@/features/bonds/api/bonds-keys";
import { catRaceKeys } from "@/features/cat-race/api/cat-race-keys";
import { classSurveyKeys } from "@/features/class-survey/api/class-survey-keys";
import { memberKeys } from "@/features/members/api/members-keys";
import { settingsKeys } from "@/features/settings/api/battle-sessions-keys";
import { tacticKeys } from "@/features/tactics/api/tactics-keys";
import { teamBuilderKeys } from "@/features/team-builder/api/team-builder-keys";
import { CACHE_DEPENDENTS, CACHE_TOPICS } from "../cache-graph";

describe("CACHE_DEPENDENTS", () => {
  it("mọi chủ đề đều có mục trong đồ thị", () => {
    for (const topic of CACHE_TOPICS) {
      expect(CACHE_DEPENDENTS[topic]().length).toBeGreaterThan(0);
    }
  });

  it("sửa danh sách thành viên làm cũ điểm danh, xếp team, đua mèo, khảo sát lưu phái lẫn Bond", () => {
    expect(CACHE_DEPENDENTS.roster()).toEqual([
      memberKeys.all,
      attendanceKeys.characters(),
      attendanceKeys.records(),
      teamBuilderKeys.all,
      catRaceKeys.all,
      classSurveyKeys.all,
      bondKeys.all,
    ]);
  });

  it("đổi lịch đánh làm cũ record điểm danh", () => {
    expect(CACHE_DEPENDENTS.schedule()).toEqual([
      settingsKeys.all,
      attendanceKeys.sessions(),
      attendanceKeys.records(),
      teamBuilderKeys.all,
    ]);
  });

  it("điểm danh chỉ làm cũ record", () => {
    expect(CACHE_DEPENDENTS.attendance()).toEqual([attendanceKeys.records()]);
  });

  it("cửa sổ điểm danh đóng/mở làm cũ trận, record và danh sách lịch", () => {
    // The settings screen draws the same set of flags on every row - the "Mở lại điểm danh" button
    // only appears while a day is locked, so a stale list invites an admin to press a button the
    // backend already refuses.
    expect(CACHE_DEPENDENTS["attendance-window"]()).toEqual([
      attendanceKeys.sessions(),
      attendanceKeys.records(),
      settingsKeys.all,
    ]);
  });

  it("bật hay tắt tự động điểm danh làm cũ trạng thái, record và xếp team", () => {
    expect(CACHE_DEPENDENTS["auto-attend"]()).toEqual([
      attendanceKeys.autoAttend(),
      attendanceKeys.records(),
      teamBuilderKeys.all,
    ]);
  });

  it("lưu đội hình hay cài đặt đội làm cũ xếp team và màu đội trên bản đồ chiến thuật", () => {
    expect(CACHE_DEPENDENTS.formation()).toEqual([
      teamBuilderKeys.all,
      tacticKeys.teamColors(),
    ]);
  });

  it("gọi hai lần trả về key bằng nhau", () => {
    // The thunk only defers reading the key factory; it must not produce different keys.
    expect(CACHE_DEPENDENTS.schedule()).toEqual(CACHE_DEPENDENTS.schedule());
  });
});
