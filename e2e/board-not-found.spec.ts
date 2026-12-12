import { expect, test } from "@playwright/test";

test("shows the not-found page with a link back to / for an unknown Board ID", async ({
  page,
}) => {
  await page.goto(`/b/unknown-board-${Date.now()}`);

  await expect(
    page.getByRole("heading", { name: "Page not found" })
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByText("The board or page you're looking for doesn't exist.")
  ).toBeVisible();

  const homeLink = page.getByRole("link", { name: "Back to Home" });
  await expect(homeLink).toBeVisible();
  await homeLink.click();

  await expect(page).toHaveURL(/\/$/);
});
