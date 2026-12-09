import { expect, test } from "@playwright/test";

test("assigns guest identity, syncs inline rename live and across reloads, and removes disconnected Participants promptly", async ({
  browser,
}) => {
  const boardUrl = `/b/e2e-participants-${Date.now()}`;
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();

  try {
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    await Promise.all([pageA.goto(boardUrl), pageB.goto(boardUrl)]);

    const statusA = pageA.getByRole("status").filter({ hasText: /connected/i });
    const statusB = pageB.getByRole("status").filter({ hasText: /connected/i });
    await expect(statusA).toContainText(/connected/i, { timeout: 15_000 });
    await expect(statusB).toContainText(/connected/i, { timeout: 15_000 });

    // Both Participants see count = 2 in the Board header
    await expect(pageA.getByTestId("participant-count")).toHaveText("2", {
      timeout: 10_000,
    });
    await expect(pageB.getByTestId("participant-count")).toHaveText("2", {
      timeout: 10_000,
    });

    // Open the active Participants panel on both tabs
    await pageA.getByRole("button", { name: "Active participants" }).click();
    await pageB.getByRole("button", { name: "Active participants" }).click();

    const nameInputA = pageA.getByRole("textbox", {
      name: "Your display name",
    });
    const nameInputB = pageB.getByRole("textbox", {
      name: "Your display name",
    });

    // Random friendly guest display names were assigned on join
    const initialNameA = await nameInputA.inputValue();
    const initialNameB = await nameInputB.inputValue();
    expect(initialNameA).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(initialNameB).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);

    // Participant A edits their guest display name -> updates live for Participant B
    await nameInputA.fill("Ada Lovelace");
    await nameInputA.press("Enter");

    const listB = pageB.getByRole("list", {
      name: "Active participants list",
    });
    await expect(listB).toContainText("Ada Lovelace", { timeout: 10_000 });

    // Reloading Participant A preserves the edited display name from localStorage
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
    ).toHaveValue("Ada Lovelace");

    // Closing Participant B's tab promptly removes them from Participant A's active list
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
    await contextA.close();
    await contextB.close();
  }
});
