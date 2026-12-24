import { sectionPath } from "@/config/routes";

/**
 * Load the new Guild. A detail page's id belongs to the old Guild and answers 404 in the new one, so
 * it gives way to its feature's page; `replace` keeps the Back button from returning to that id.
 */
export function loadNewGuild(): void {
  const { pathname } = window.location;
  const section = sectionPath(pathname);

  if (pathname === section) window.location.reload();
  else window.location.replace(section);
}
