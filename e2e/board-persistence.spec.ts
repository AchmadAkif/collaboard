import { expect, test, type Page } from "@playwright/test";

async function waitForBoardReady(page: Page) {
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

async function selectTool(page: Page, name: RegExp) {
  const radio = page.getByRole("radio", { name });
  await expect(radio).toBeVisible();
  await radio.locator("..").click();
  await expect(radio).toBeChecked();
}

async function hasAnySelectedElements(
  page: Page,
  box: { x: number; y: number; width: number; height: number }
): Promise<boolean> {
  await page.mouse.click(box.x + box.width - 120, box.y + box.height - 120);
  await page.keyboard.press("Control+a");
  return page.getByRole("button", { name: "Delete" }).isVisible();
}

test.describe("Board persistence across reloads", () => {
  test("restores Board title and canvas Shapes after reloading /b/<id>", async ({
    page,
    request,
  }) => {
    // Create a new Board via the API
    const createRes = await request.post("/api/boards");
    expect(createRes.status()).toBe(201);
    const { id: boardId } = (await createRes.json()) as { id: string };

    await page.goto(`/b/${boardId}`);
    const { box } = await waitForBoardReady(page);

    // Edit the Board title
    const titleInput = page.getByRole("textbox", { name: "Board title" });
    await titleInput.fill("Persisted Roadmap");
    await titleInput.press("Enter");
    await expect(page).toHaveTitle("Persisted Roadmap — Collaboard");

    // Draw a Shape (Rectangle) on the canvas
    await selectTool(page, /Rectangle/i);
    await page.mouse.move(box.x + 420, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + 560, box.y + 300, { steps: 6 });
    await page.mouse.up();

    // Wait for Hocuspocus debounced store (2000ms) to flush to SQLite
    await page.waitForTimeout(2_500);

    // Reload the browser tab on /b/<id>
    await page.reload();
    const { box: reloadedBox } = await waitForBoardReady(page);

    // Board title and tab title are restored
    await expect(
      page.getByRole("textbox", { name: "Board title" })
    ).toHaveValue("Persisted Roadmap", { timeout: 10_000 });
    await expect(page).toHaveTitle("Persisted Roadmap — Collaboard");

    // Canvas Shape is restored
    await expect
      .poll(() => hasAnySelectedElements(page, reloadedBox), {
        timeout: 10_000,
      })
      .toBe(true);
  });
});
