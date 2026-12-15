/** A scene drawn behind a page's header, or behind the whole login page. */
export interface PageImage {
  /** Path under `public/` */
  src: string;
  /**
   * Which part of the picture the crop keeps. Every picture carries the game's logo in one corner;
   * on a wide screen the chosen position crops it out of the banner strip.
   */
  objectPosition: string;
  /** The picture's dominant colour, shown while it loads so the strip never flashes white */
  tint: string;
}

/** The pages that open with a banner. */
export type PageBannerKey =
  | "attendance"
  | "history"
  | "classOutlook"
  | "pov"
  | "teamBuilder"
  | "tactics"
  | "settings";

/** Banner of each page - one scene per screen, so a page is recognised before it is read. */
export const PAGE_BANNERS: Record<PageBannerKey, PageImage> = {
  attendance: {
    src: "/img/bg/attendance.jpg",
    objectPosition: "center 40%",
    tint: "#1f2b33",
  },
  history: {
    src: "/img/bg/history.jpg",
    objectPosition: "center 55%",
    tint: "#243a63",
  },
  // No scene of its own yet: shares the line-up picture until a dedicated one is added.
  classOutlook: {
    src: "/img/bg/team-builder.jpg",
    objectPosition: "center 45%",
    tint: "#6b4a2c",
  },
  // No scene of its own yet: shares the line-up picture until a dedicated one is added.
  pov: {
    src: "/img/bg/team-builder.jpg",
    objectPosition: "center 45%",
    tint: "#6b4a2c",
  },
  teamBuilder: {
    src: "/img/bg/team-builder.jpg",
    objectPosition: "center 45%",
    tint: "#6b4a2c",
  },
  tactics: {
    src: "/img/bg/tactics.jpg",
    objectPosition: "center 45%",
    tint: "#83653E",
  },
  settings: {
    src: "/img/bg/settings.jpg",
    objectPosition: "center 62%",
    tint: "#4a7bb5",
  },
};

/**
 * Scene behind the landing page's hero. It sits beside `LOGIN_BACKDROP` rather than inside
 * `PAGE_BANNERS`, which holds the scenes `PageHeader` draws - the landing page builds its own hero.
 *
 * `landing.jpg` starts life as a copy of `login.jpg`. Pointing at `login.jpg` would save a file and
 * cost the guild a surprise: changing the landing scene would silently change the login page's
 * backdrop too. One key, one file, one thing to swap.
 */
export const LANDING_HERO: PageImage = {
  src: "/img/bg/landing.jpg",
  objectPosition: "center 35%",
  tint: "#cfd6d2",
};

/** Scene inside the landing page's first pillar - a picture in a block, not the page's own scene. */
export const LANDING_PILLAR: PageImage = {
  src: "/img/bg/team-builder.jpg",
  objectPosition: "center 40%",
  tint: "#6b4a2c",
};

/** Backdrop of the login page, the one screen a signed-out visitor sees. */
export const LOGIN_BACKDROP: PageImage = {
  src: "/img/bg/login.jpg",
  objectPosition: "center 40%",
  tint: "#cfd6d2",
};
