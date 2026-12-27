import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/engineering", "/extension", "/misconceptions", "/research", "/report", "/developers", "/courses", "/timeline", "/login", "/tools/transcript"];

for (const path of PAGES) {
  test(`${path} has no serious accessibility violations`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}

for (const lang of ["ur", "ar"]) {
  test(`RTL layout for ${lang}`, async ({ page, context }) => {
    await context.addCookies([{ name: "mizan-lang", value: lang, url: "http://localhost" }]);
    await page.goto("/engineering");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
  });
}

test("reduced motion renders the static story", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("[data-story-mode]")).toHaveAttribute("data-story-mode", "static");
  await expect(page.getByRole("heading", { name: "What was left out changes everything." })).toBeVisible();
  await context.close();
});
