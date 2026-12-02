import { expect, test } from "@playwright/test";

test("renders the Collaboard shell and proxies /health", async ({
  page,
  request,
}) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/Collaboard/);
  await expect(
    page.getByRole("heading", { name: "Collaboard" })
  ).toBeVisible();

  const healthResponse = await request.get("/health");
  expect(healthResponse.status()).toBe(200);
  await expect(healthResponse.json()).resolves.toEqual({ status: "ok" });
});
