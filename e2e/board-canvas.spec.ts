import { expect, test } from "@playwright/test";

test("renders full-viewport Excalidraw canvas at /b/<id> without errors", async ({
  page,
  request,
}) => {
  const createRes = await request.post("/api/boards");
  expect(createRes.status()).toBe(201);
  const { id: boardId } = (await createRes.json()) as { id: string };
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", msg => {
    if (msg.type() === "error") {
      const text = msg.text();
      // Upstream @excalidraw/excalidraw@0.18.x registers a legacy `unload` listener
      if (!text.includes("Permissions policy violation: unload")) {
        consoleErrors.push(text);
      }
    }
  });
  page.on("pageerror", error => {
    pageErrors.push(error.message);
  });

  await page.goto(`/b/${boardId}`);

  const interactiveCanvas = page.locator("canvas.interactive");
  await expect(interactiveCanvas).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Loading board...")).toBeHidden();

  const viewport = page.viewportSize();
  const box = await interactiveCanvas.boundingBox();
  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(viewport!.width - 2);
  expect(box!.height).toBeGreaterThanOrEqual(viewport!.height - 2);

  // Verify core drawing tools (Shape, Connector, Stroke) are available and interactive
  const rectangleTool = page.getByRole("radio", { name: /Rectangle/i });
  const arrowTool = page.getByRole("radio", { name: /Arrow/i });
  const drawTool = page.getByRole("radio", { name: /Draw/i });
  await expect(rectangleTool).toBeVisible();
  await expect(arrowTool).toBeVisible();
  await expect(drawTool).toBeVisible();

  // Draw a rectangle and undo via keyboard
  await rectangleTool.locator("..").click();
  await expect(rectangleTool).toBeChecked();
  await page.mouse.move(box!.x + 200, box!.y + 200);
  await page.mouse.down();
  await page.mouse.move(box!.x + 340, box!.y + 300);
  await page.mouse.up();
  await page.keyboard.press("Control+z");

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("copies the current board URL to clipboard and shows temporary feedback", async ({
  context,
  page,
  request,
}) => {
  const createRes = await request.post("/api/boards");
  expect(createRes.status()).toBe(201);
  const { id: boardId } = (await createRes.json()) as { id: string };

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);

  await page.goto(`/b/${boardId}`);

  const copyButton = page.getByRole("button", { name: /Copy Link/i });
  await expect(copyButton).toBeVisible({ timeout: 15_000 });

  await copyButton.click();

  await expect(
    page.getByRole("button", { name: /Link Copied!/i })
  ).toBeVisible();

  const clipboardText = await page.evaluate(() =>
    navigator.clipboard.readText()
  );
  expect(clipboardText).toBe(page.url());

  await expect(copyButton).toBeVisible({ timeout: 5_000 });
});
