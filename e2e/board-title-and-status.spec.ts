import { expect, test } from "@playwright/test";

test("syncs Board title and browser tab title live across two Participants", async ({
  browser,
  request,
}) => {
  const createRes = await request.post("/api/boards");
  expect(createRes.status()).toBe(201);
  const { id: boardId } = (await createRes.json()) as { id: string };
  const boardUrl = `/b/${boardId}`;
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

    const titleInputA = pageA.getByRole("textbox", { name: "Board title" });
    const titleInputB = pageB.getByRole("textbox", { name: "Board title" });

    // Participant A renames the Board -> Participant B's input & tab title update live
    await titleInputA.fill("Architecture Review");
    await titleInputA.press("Enter");

    await expect(titleInputB).toHaveValue("Architecture Review");
    await expect(pageA).toHaveTitle("Architecture Review — Collaboard");
    await expect(pageB).toHaveTitle("Architecture Review — Collaboard");

    // Clearing the title and committing falls back to "Untitled Board" for both Participants
    await titleInputA.fill("   ");
    await titleInputA.blur();

    await expect(titleInputA).toHaveValue("Untitled Board");
    await expect(titleInputB).toHaveValue("Untitled Board");
    await expect(pageB).toHaveTitle("Untitled Board — Collaboard");
  } finally {
    await contextA.close();
    await contextB.close();
  }
});

test("shows reconnecting on brief network drop and re-syncs offline edits on reconnect", async ({
  browser,
  request,
}) => {
  const createRes = await request.post("/api/boards");
  expect(createRes.status()).toBe(201);
  const { id: boardId } = (await createRes.json()) as { id: string };
  const boardUrl = `/b/${boardId}`;
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();

  try {
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    await Promise.all([pageA.goto(boardUrl), pageB.goto(boardUrl)]);

    const headerStatusA = pageA.getByRole("status").last();
    const headerStatusB = pageB.getByRole("status").last();

    await expect(headerStatusA).toContainText(/connected/i, { timeout: 15_000 });
    await expect(headerStatusB).toContainText(/connected/i, { timeout: 15_000 });

    // Disconnect Participant A only
    await contextA.setOffline(true);
    await expect(headerStatusA).toContainText(/reconnecting/i, {
      timeout: 10_000,
    });
    await expect(headerStatusB).toContainText(/connected/i);

    // Edit title while offline
    const titleInputA = pageA.getByRole("textbox", { name: "Board title" });
    const titleInputB = pageB.getByRole("textbox", { name: "Board title" });
    await titleInputA.fill("Edited Offline");
    await titleInputA.press("Enter");

    // Participant B should not receive it yet
    await expect(titleInputB).toHaveValue("Untitled Board");

    // Reconnect Participant A -> status returns to connected and edit syncs to B
    await contextA.setOffline(false);
    await expect(headerStatusA).toContainText(/connected/i, { timeout: 15_000 });
    await expect(titleInputB).toHaveValue("Edited Offline", {
      timeout: 15_000,
    });
    await expect(pageB).toHaveTitle("Edited Offline — Collaboard");
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
