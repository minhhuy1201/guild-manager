import { describe, expect, it } from "vitest";

import { splitSessionLabel } from "../split-session-label";

describe("splitSessionLabel", () => {
  it("cắt ở dấu phân cách cuối: ngày giờ một bên, loại trận một bên", () => {
    expect(splitSessionLabel("Thứ 7 · 20:00 · Bang Chiến")).toEqual({
      when: "Thứ 7 · 20:00",
      kind: "Bang Chiến",
    });
  });

  it("nhãn chỉ có hai phần thì không có loại trận", () => {
    expect(splitSessionLabel("Thứ 7 · 20:00")).toEqual({
      when: "Thứ 7 · 20:00",
      kind: "",
    });
  });

  it("nhãn không có dấu phân cách giữ nguyên", () => {
    expect(splitSessionLabel("Scrim")).toEqual({ when: "Scrim", kind: "" });
  });
});
