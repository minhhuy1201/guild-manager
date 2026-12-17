import { describe, expect, it } from "vitest";
import { pageQuerySchema, povDaysQuerySchema } from "@guild/shared/schemas";

import { isPagedQueryFiltered, pagedHref, readPagedQuery, writePagedQuery } from "../paged-query";

describe("readPagedQuery", () => {
  it("gives every default for a bare address", () => {
    expect(readPagedQuery(pageQuerySchema, new URLSearchParams())).toEqual({
      page: 1,
      pageSize: 10,
    });
  });

  it("reads each field from the address", () => {
    expect(readPagedQuery(pageQuerySchema, new URLSearchParams("page=3&pageSize=20"))).toEqual({
      page: 3,
      pageSize: 20,
    });
  });

  it("falls back to the default only for the field that is wrong, keeping the others", () => {
    expect(readPagedQuery(pageQuerySchema, new URLSearchParams("page=2&pageSize=999"))).toEqual({
      page: 2,
      pageSize: 10,
    });
    expect(readPagedQuery(pageQuerySchema, new URLSearchParams("page=0&pageSize=50"))).toEqual({
      page: 1,
      pageSize: 50,
    });
  });

  it("ignores a parameter the list does not own", () => {
    expect(readPagedQuery(pageQuerySchema, new URLSearchParams("view=mine&page=2"))).toEqual({
      page: 2,
      pageSize: 10,
    });
  });
});

describe("writePagedQuery", () => {
  it("leaves out every field that holds its default", () => {
    const params = writePagedQuery(
      pageQuerySchema,
      { page: 1, pageSize: 10 },
      new URLSearchParams()
    );

    expect(params.toString()).toBe("");
  });

  it("writes the fields that differ from their default", () => {
    const params = writePagedQuery(
      pageQuerySchema,
      { page: 2, pageSize: 50 },
      new URLSearchParams()
    );

    expect(params.toString()).toBe("page=2&pageSize=50");
  });

  it("keeps a parameter the list does not own and drops a field back at its default", () => {
    const params = writePagedQuery(
      pageQuerySchema,
      { page: 1, pageSize: 20 },
      new URLSearchParams("view=mine&page=4")
    );

    expect(params.toString()).toBe("view=mine&pageSize=20");
  });

  it("leaves the given parameters untouched", () => {
    const base = new URLSearchParams("page=4");

    writePagedQuery(pageQuerySchema, { page: 2, pageSize: 10 }, base);

    expect(base.toString()).toBe("page=4");
  });

  it("round-trips through readPagedQuery", () => {
    const query = { page: 5, pageSize: 20 } as const;
    const params = writePagedQuery(pageQuerySchema, query, new URLSearchParams());

    expect(readPagedQuery(pageQuerySchema, params)).toEqual(query);
  });
});

describe("a query with filters", () => {
  it("reads the filters, and a stringbool flag arrives as a boolean", () => {
    const params = new URLSearchParams("q=Rồng&kind=gw&hasPov=true");

    expect(readPagedQuery(povDaysQuerySchema, params)).toEqual({
      page: 1,
      pageSize: 10,
      q: "Rồng",
      kind: "gw",
      hasPov: true,
    });
  });

  it("sends a wrong filter back to its own default, keeping the right ones", () => {
    const params = new URLSearchParams("q=ab&kind=both&hasPov=maybe");

    expect(readPagedQuery(povDaysQuerySchema, params)).toMatchObject({
      q: "ab",
      kind: "all",
      hasPov: false,
    });
  });

  it("writes only the filters off their default, and the flag as text it reads back", () => {
    const query = { page: 1, pageSize: 10, q: "Rồng", kind: "all", hasPov: true } as const;
    const params = writePagedQuery(povDaysQuerySchema, query, new URLSearchParams());

    expect(params.toString()).toBe("q=R%E1%BB%93ng&hasPov=true");
    expect(readPagedQuery(povDaysQuerySchema, params)).toEqual(query);
  });
});

describe("isPagedQueryFiltered", () => {
  const BARE = { page: 3, pageSize: 50, q: "", kind: "all", hasPov: false } as const;

  it("is false for a bare query whatever its page and size", () => {
    expect(isPagedQueryFiltered(povDaysQuerySchema, BARE)).toBe(false);
  });

  it.each([{ q: "a" }, { kind: "scrim" }, { hasPov: true }] as const)(
    "is true once %o is set",
    (patch) => {
      expect(isPagedQueryFiltered(povDaysQuerySchema, { ...BARE, ...patch })).toBe(true);
    }
  );
});

describe("pagedHref", () => {
  const defaults = readPagedQuery(pageQuerySchema, new URLSearchParams());

  it("is the bare path for the default view", () => {
    expect(pagedHref("/pov", pageQuerySchema, defaults)).toBe("/pov");
  });

  it("adds the search string and keeps a parameter the list does not own", () => {
    expect(
      pagedHref("/pov", pageQuerySchema, { ...defaults, page: 2 }, new URLSearchParams("view=mine"))
    ).toBe("/pov?view=mine&page=2");
  });
});
