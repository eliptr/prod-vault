import { test, expect } from "@playwright/test";
test("daily check-in and monthly history", async ({ page, context }, info) => {
  const url = process.env.CHECK_URL || "/";
  await page.goto(url);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(
    page.getByRole("heading", { name: "Today", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Check-in", { exact: true })).toHaveCount(0);
  if (await page.locator(".bottom-nav").isVisible()) {
    await page.getByRole("link", { name: "More", exact: true }).click();
    await expect(page.locator(".bottom-nav .active span")).toHaveCSS(
      "width",
      "1px",
    );
  }
  await page.getByRole("link", { name: "Mood & progress" }).click();
  await page.locator(".journal-day[aria-current]").click();
  const input = page.getByLabel("What did you do or work on?");
  await input.fill("Started");
  await input.press("Enter");
  await button("Edit Started").click();
  await input.fill("Opened the bills");
  await button("Save").click();
  await button("Hard to tell").click();
  await expect(button("Hard to tell")).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("sheet.png") });
  await button("Done").click();
  await page.goto(url + "#mood");
  const current = page.locator(".journal-day[aria-current]");
  await expect(current).toContainText("Hard to tell");
  await current.click();
  page.once("dialog", (d) => d.accept());
  await button("Delete Opened the bills").click();
  await button("Clear mood").click();
  await button("Done").click();
  await button("Previous month").click();
  for (const [i, label] of [
    "Good",
    "Okay",
    "Hard to tell",
    "Great",
  ].entries()) {
    await page.locator(".journal-day").nth(i).click();
    await button(label).click();
    await button("Done").click();
  }
  await expect(page.locator(".track line")).toHaveCount(1);
  await page.screenshot({ path: info.outputPath("chart.png") });
  if (info.project.name === "mobile") {
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await context.setOffline(true);
  }
  await page.reload();
  await button("Previous month").click();
  await expect(page.locator(".track i")).toHaveCount(3);
});
