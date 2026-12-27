export interface ConsoleNavItem {
  href: string;
  label: string;
}

/** True when `href` is the tab for `pathname`; the most specific tab wins (e.g. /admin/reports over /admin). */
export function isActiveTab(pathname: string, href: string, all: readonly ConsoleNavItem[]): boolean {
  if (pathname === href) return true;
  if (!pathname.startsWith(`${href}/`)) return false;
  return !all.some((i) => i.href.length > href.length && (pathname === i.href || pathname.startsWith(`${i.href}/`)));
}
