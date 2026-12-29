import { expect, test } from "@playwright/test";

test("skip pill moves focus to the workspace", async ({ page }) => {
  await page.goto("/");
  const pill = page.getByRole("link", { name: /Skip to Workspace/ });
  await pill.click();
  await expect(page.locator("#workspace")).toBeFocused();
});

test("security headers are present", async ({ page }) => {
  const res = await page.goto("/engineering");
  const headers = res?.headers() ?? {};
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["strict-transport-security"]).toContain("max-age=");
});

test("text-only mode stays under 50 KB with no scripts or images", async ({ request }) => {
  const res = await request.get("/lite");
  const body = await res.text();
  expect(res.status()).toBe(200);
  expect(Buffer.byteLength(body)).toBeLessThan(50 * 1024);
  expect(body).not.toMatch(/<script|<img/i);
});

test("login has no public sign-up", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "MIZAN Governance & Scholar Sign In" })).toBeVisible();
  await expect(page.getByText(/sign up|register|create account/i)).toHaveCount(0);
});

test("protected areas redirect when signed out", async ({ page }) => {
  await page.goto("/scholar/dashboard");
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
});

test("the verify API validates input with problem+json", async ({ request }) => {
  const res = await request.post("/api/v1/verify", { data: { text: "short" } });
  expect(res.status()).toBe(400);
  expect(res.headers()["content-type"]).toContain("application/problem+json");
});

test("the extension downloads as a valid zip", async ({ request }) => {
  const res = await request.get("/api/extension/download");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/zip");
  expect(res.headers()["content-disposition"]).toContain("mizan-chrome-extension.zip");
  const body = await res.body();
  expect(body.subarray(0, 4).toString("hex")).toBe("504b0304");
  expect(body.includes(Buffer.from("manifest.json"))).toBe(true);
});

test("search and AI discovery files are served", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("User-agent: GPTBot");
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
  const index = await request.get("/sitemap.xml");
  expect(index.headers()["content-type"]).toContain("application/xml");
  expect(await index.text()).toContain("/sitemaps/claims.xml");
  const statics = await (await request.get("/sitemaps/static.xml")).text();
  expect(statics).toContain('hreflang="ur"');
  expect(statics).toContain('hreflang="x-default"');
  expect((await request.get("/sitemaps/nope.xml")).status()).toBe(404);
  expect(await (await request.get("/llms.txt")).text()).toMatch(/^# MIZAN/);
});

test("pages declare canonical, hreflang and structured data", async ({ page }) => {
  await page.goto("/engineering?lang=ur");
  await expect(page.locator("html")).toHaveAttribute("lang", "ur");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/engineering\?lang=ur$/);
  await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute("href", /\/engineering$/);
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld ?? "{}")["@graph"].some((n: { "@type": string }) => n["@type"] === "WebSite")).toBe(true);
});

test("the OpenAPI document is published", async ({ request }) => {
  const res = await request.get("/api/v1/openapi.json");
  expect(res.ok()).toBe(true);
  expect((await res.json()) as { openapi: string }).toMatchObject({ openapi: "3.1.0" });
});

// The flows below need a live Supabase project with a provisioned scholar. They run when
// E2E_SCHOLAR_EMAIL / E2E_SCHOLAR_PASSWORD point at a test account on a staging database.
const scholarEmail = process.env.E2E_SCHOLAR_EMAIL;
const scholarPassword = process.env.E2E_SCHOLAR_PASSWORD;

test.describe("signed-in scholar", () => {
  test.skip(!scholarEmail || !scholarPassword, "staging scholar credentials not provided");

  test("signs in and sees the dashboard windows", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(scholarEmail ?? "");
    await page.getByLabel("Password").fill(scholarPassword ?? "");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/scholar\/dashboard/);
    for (const label of ["Last 1 hour", "24 hours", "7 days", "30 days", "All time"]) {
      await expect(page.getByRole("link", { name: label })).toBeVisible();
    }
    await page.goto("/scholar/alerts");
    await expect(page.getByRole("heading", { name: "Alert queue" })).toBeVisible();
  });
});
