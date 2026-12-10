import { expect, test, type Page } from "@playwright/test";

function uniqueBoardId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function openBoard(page: Page, boardId: string) {
  await page.goto(`/b/${boardId}`);

  const canvas = page.locator("canvas.interactive");
  await expect(canvas).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Loading board...")).toBeHidden();
  await expect(
    page.getByRole("status").filter({ hasText: /connected/i })
  ).toContainText(/connected/i, { timeout: 15_000 });

  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error(
      "Expected Excalidraw interactive canvas to have a bounding box"
    );
  }
  return { canvas, box };
}

async function countInteractiveCanvasPixels(page: Page): Promise<number> {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      "canvas.interactive"
    );
    if (!canvas) return 0;
    const ctx = canvas.getContext("2d");
    if (!ctx) return 0;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let nonTransparent = 0;
    for (let i = 3; i < data.length; i += 4) {
      if ((data[i] ?? 0) > 0) nonTransparent++;
    }
    return nonTransparent;
  });
}

async function selectTool(page: Page, name: RegExp) {
  const radio = page.getByRole("radio", { name });
  await expect(radio).toBeVisible();
  await radio.locator("..").click();
  await expect(radio).toBeChecked();
}

test.describe("Live Participant cursors & remote selection highlights", () => {
  test("renders remote cursor and selection highlight on peer tab and clears them on disconnect", async ({
    browser,
  }) => {
    const boardId = uniqueBoardId("cursors-selection");
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      const { box: boxA } = await openBoard(pageA, boardId);
      await openBoard(pageB, boardId);

      // Tab B's interactive canvas starts blank (no remote cursor or selection yet)
      const baselinePixelsB = await countInteractiveCanvasPixels(pageB);
      expect(baselinePixelsB).toBe(0);

      // Tab A moves its pointer over the canvas -> Tab B renders A's labeled colored cursor
      await pageA.mouse.move(boxA.x + 360, boxA.y + 240);
      await pageA.mouse.move(boxA.x + 420, boxA.y + 280, { steps: 4 });

      await expect
        .poll(() => countInteractiveCanvasPixels(pageB), { timeout: 10_000 })
        .toBeGreaterThan(0);

      const cursorOnlyPixelsB = await countInteractiveCanvasPixels(pageB);

      // Tab A draws a Shape (Rectangle), which remains selected after drawing ->
      // Tab B renders both A's cursor AND the remote selection highlight
      await selectTool(pageA, /Rectangle/i);
      await pageA.mouse.move(boxA.x + 420, boxA.y + 200);
      await pageA.mouse.down();
      await pageA.mouse.move(boxA.x + 580, boxA.y + 320, { steps: 6 });
      await pageA.mouse.up();

      await expect
        .poll(() => countInteractiveCanvasPixels(pageB), { timeout: 10_000 })
        .toBeGreaterThan(cursorOnlyPixelsB);

      // Closing Tab A promptly clears both its cursor and selection highlight from Tab B
      await pageA.close();

      await expect
        .poll(() => countInteractiveCanvasPixels(pageB), { timeout: 10_000 })
        .toBe(0);
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });
});
