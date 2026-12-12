import { expect, test } from "@playwright/test";

test("assigns per-tab guest identity via sessionStorage, syncs inline rename live and across reloads, and removes disconnected Participants promptly", async ({
  browser,
  request,
}) => {
  const createRes = await request.post("/api/boards");
  expect(createRes.status()).toBe(201);
  const { id: boardId } = (await createRes.json()) as { id: string };
  const boardUrl = `/b/${boardId}`;
  const context = await browser.newContext();

  try {
    // Tab A joins and gets a random friendly guest display name
    const pageA = await context.newPage();
    await pageA.goto(boardUrl);
    await expect(
      pageA.getByRole("status").filter({ hasText: /connected/i })
    ).toContainText(/connected/i, { timeout: 15_000 });

    await pageA.getByRole("button", { name: "Active participants" }).click();
    const nameInputA = pageA.getByRole("textbox", {
      name: "Your display name",
    });
    const initialNameA = await nameInputA.inputValue();
    expect(initialNameA).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);

    // Tab A saves a custom name in its sessionStorage
    await nameInputA.fill("Ada Lovelace");
    await nameInputA.press("Enter");

    // Tab B opens in the same browser context -> gets its own fresh random identity
    const pageB = await context.newPage();
    await pageB.goto(boardUrl);
    await expect(
      pageB.getByRole("status").filter({ hasText: /connected/i })
    ).toContainText(/connected/i, { timeout: 15_000 });

    await expect(pageA.getByTestId("participant-count")).toHaveText("2", {
      timeout: 10_000,
    });
    await expect(pageB.getByTestId("participant-count")).toHaveText("2", {
      timeout: 10_000,
    });

    await pageB.getByRole("button", { name: "Active participants" }).click();
    const nameInputB = pageB.getByRole("textbox", {
      name: "Your display name",
    });
    const initialNameB = await nameInputB.inputValue();
    expect(initialNameB).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(initialNameB).not.toBe("Ada Lovelace");

    // Live rename from Tab A propagates to Tab B without affecting Tab B's own name
    await nameInputA.fill("Grace Hopper");
    await nameInputA.press("Enter");

    const listB = pageB.getByRole("list", {
      name: "Active participants list",
    });
    await expect(listB).toContainText("Grace Hopper", { timeout: 10_000 });
    await expect(nameInputB).toHaveValue(initialNameB);

    // Reloading Tab A preserves the edited display name from sessionStorage
    await pageA.reload();
    await expect(
      pageA.getByRole("status").filter({ hasText: /connected/i })
    ).toContainText(/connected/i, { timeout: 15_000 });
    await expect(pageA.getByTestId("participant-count")).toHaveText("2", {
      timeout: 10_000,
    });

    await pageA.getByRole("button", { name: "Active participants" }).click();
    await expect(
      pageA.getByRole("textbox", { name: "Your display name" })
    ).toHaveValue("Grace Hopper");

    // Closing Tab B promptly removes it from Tab A's active list
    await pageB.close();

    await expect(pageA.getByTestId("participant-count")).toHaveText("1", {
      timeout: 10_000,
    });
    const listA = pageA.getByRole("list", {
      name: "Active participants list",
    });
    await expect(listA.getByRole("listitem")).toHaveCount(1, {
      timeout: 10_000,
    });
    await expect(listA).not.toContainText(initialNameB);
  } finally {
    await context.close();
  }
});
