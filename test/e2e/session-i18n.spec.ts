import { expect, test } from "@playwright/test";

for (const rejected of [false, true]) {
  test(`Spanish session launch ${rejected ? "recovery" : "success"} sends one POST`, async ({ page }) => {
    const startPath = "/seb/session/1/classicquiz_2/test";
    let posts = 0;
    await page.addInitScript(() => {
      (window as any).SafeExamBrowser = {
        security: { configKey: "a".repeat(64), updateKeys: (done: () => void) => done() }
      };
    });
    await page.route("**/spanish-session-preview", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script id="seb-bootstrap" type="application/json">${JSON.stringify({ view: "seb-session-start", locale: "es", data: { startPath, canvasOrigin: "https://canvas.example.edu" } })}</script><div id="root"></div><script type="module" src="/assets/index.js"></script></body></html>`
      })
    );
    await page.route(`**${startPath}`, async (route) => {
      posts++;
      expect(route.request().method()).toBe("POST");
      expect(route.request().postDataJSON()).toEqual({ configKeyHash: "a".repeat(64) });
      expect(route.request().headers()["x-soe-session-request-id"]).toBeTruthy();
      if (rejected) {
        await route.fulfill({
          status: 403,
          json: { success: false, message: "This launch could not be verified or has already been used." }
        });
      } else {
        await route.fulfill({
          status: 201,
          json: { success: true, sessionUrl: "https://canvas.example.edu/quiz-ready" }
        });
      }
    });
    await page.route("https://canvas.example.edu/quiz-ready", (route) =>
      route.fulfill({ contentType: "text/html", body: "<h1>Evaluacion lista</h1>" })
    );
    await page.goto("/spanish-session-preview");
    if (rejected) {
      await expect(page.getByRole("heading", { name: "No se pudo abrir la evaluación" })).toBeVisible();
      await expect(page.getByText(/El lanzamiento no pudo verificarse, ha expirado o ya fue utilizado/u)).toBeVisible();
      await expect(page).toHaveURL(/\/spanish-session-preview$/u);
    } else {
      await expect(page.getByRole("heading", { name: "Evaluacion lista" })).toBeVisible();
      await expect(page).toHaveURL("https://canvas.example.edu/quiz-ready");
    }
    expect(posts).toBe(1);
  });
}
