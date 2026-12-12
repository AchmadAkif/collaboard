import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

async function createBoard(request: APIRequestContext): Promise<string> {
  const res = await request.post("/api/boards");
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };
  return id;
}

async function openBoard(page: Page, boardId: string) {
  const wsPromise = page.waitForEvent("websocket", ws =>
    ws.url().endsWith("/ws")
  );
  await page.goto(`/b/${boardId}`);

  const canvas = page.locator("canvas.interactive");
  await expect(canvas).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Loading board...")).toBeHidden();
  await wsPromise;

  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error(
      "Expected Excalidraw interactive canvas to have a bounding box"
    );
  }
  return { canvas, box };
}

async function selectTool(page: Page, name: RegExp) {
  const radio = page.getByRole("radio", { name });
  await expect(radio).toBeVisible();
  await radio.locator("..").click();
  await expect(radio).toBeChecked();
}

async function dragOnCanvas(
  page: Page,
  startX: number,
  startY: number,
  endX: number,
  endY: number
) {
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(endX, endY, { steps: 6 });
  await page.mouse.up();
}

async function hasAnySelectedElements(
  page: Page,
  box: { x: number; y: number; width: number; height: number }
): Promise<boolean> {
  // Click an open area of the canvas away from toolbars/sidebars, then Select All
  await page.mouse.click(box.x + box.width - 120, box.y + box.height - 120);
  await page.keyboard.press("Control+a");
  return page.getByRole("button", { name: "Delete" }).isVisible();
}

test.describe("Live Board sync over WebSockets", () => {
  test("syncs Shapes, Strokes, Connectors, and deletions live between two tabs", async ({
    browser,
    request,
  }) => {
    const boardId = await createBoard(request);
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      const { box: boxA } = await openBoard(pageA, boardId);
      const { box: boxB } = await openBoard(pageB, boardId);

      // Tab B starts empty
      expect(await hasAnySelectedElements(pageB, boxB)).toBe(false);

      // Tab A draws a Shape (Rectangle) in the clear center of the canvas
      await selectTool(pageA, /Rectangle/i);
      await dragOnCanvas(
        pageA,
        boxA.x + 420,
        boxA.y + 200,
        boxA.x + 560,
        boxA.y + 300
      );

      // Tab B receives the Shape live
      await expect
        .poll(() => hasAnySelectedElements(pageB, boxB), { timeout: 10_000 })
        .toBe(true);

      // Tab A draws a Stroke (Freedraw) and a bound Connector (Arrow)
      await selectTool(pageA, /Draw/i);
      await dragOnCanvas(
        pageA,
        boxA.x + 640,
        boxA.y + 200,
        boxA.x + 740,
        boxA.y + 280
      );

      await selectTool(pageA, /Arrow/i);
      await dragOnCanvas(
        pageA,
        boxA.x + 560,
        boxA.y + 250,
        boxA.x + 640,
        boxA.y + 250
      );

      // Tab A deletes all elements
      await pageA.keyboard.press("Escape");
      await pageA.mouse.click(
        boxA.x + boxA.width - 120,
        boxA.y + boxA.height - 120
      );
      await pageA.keyboard.press("Control+a");
      await pageA.keyboard.press("Delete");

      // Tab B reflects the deletion live
      await expect
        .poll(() => hasAnySelectedElements(pageB, boxB), { timeout: 10_000 })
        .toBe(false);
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });

  test("isolates edits between different Board IDs", async ({
    browser,
    request,
  }) => {
    const boardA = await createBoard(request);
    const boardB = await createBoard(request);
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      const { box: boxA } = await openBoard(pageA, boardA);
      const { box: boxB } = await openBoard(pageB, boardB);

      // Draw a Rectangle on Board A
      await selectTool(pageA, /Rectangle/i);
      await dragOnCanvas(
        pageA,
        boxA.x + 420,
        boxA.y + 200,
        boxA.x + 560,
        boxA.y + 300
      );

      // Confirm Board A has the element
      await expect
        .poll(() => hasAnySelectedElements(pageA, boxA), { timeout: 5_000 })
        .toBe(true);

      // Allow time for any accidental cross-board propagation
      await pageB.waitForTimeout(500);

      // Board B remains completely empty
      expect(await hasAnySelectedElements(pageB, boxB)).toBe(false);
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });

  test("keeps local zoom independent per Participant", async ({
    browser,
    request,
  }) => {
    const boardId = await createBoard(request);
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      await openBoard(pageA, boardId);
      await openBoard(pageB, boardId);

      const zoomDisplayA = pageA.getByRole("button", { name: /Reset zoom/i });
      const zoomDisplayB = pageB.getByRole("button", { name: /Reset zoom/i });

      await expect(zoomDisplayA).toHaveText("100%");
      await expect(zoomDisplayB).toHaveText("100%");

      // Zoom in on Tab A
      await pageA.getByRole("button", { name: /Zoom in/i }).click();
      await expect(zoomDisplayA).not.toHaveText("100%");

      // Tab B stays at 100%
      await pageB.waitForTimeout(300);
      await expect(zoomDisplayB).toHaveText("100%");
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });
});
