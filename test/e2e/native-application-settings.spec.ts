import { expect, test } from "@playwright/test";

test("edits native application selections in course and assessment dialogs", async ({ page }) => {
  const selections = new Map<string, string>([["", "inherit"]]);
  const writes: unknown[] = [];
  let policy: "required" | "optional" | "blocked" = "optional";
  const items = [
    { id: "classicquiz_501", title: "Classic assessment", quizTypeDisplay: "Classic Quiz" },
    { id: "newquiz:101:502", title: "New assessment", quizTypeDisplay: "New Quiz" }
  ];
  await page.route("**/native-settings-preview", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><script id="seb-bootstrap" type="application/json">${JSON.stringify(
        {
          view: "teacher",
          data: {
            courseId: "101",
            courseName: "Biology",
            userId: "42",
            authToken: "test-token",
            nativeApplicationPilot: true,
            quizzes: items,
            quizSebSettings: Object.fromEntries(items.map((item) => [item.id, { sebRequired: true }])),
            courseDefaults: {
              courseId: "101",
              setupCompleted: true,
              hasQuitPassword: true,
              hasEffectiveQuitPassword: true,
              urlRules: [],
              externalTools: []
            },
            onboarding: { courseSecurityReady: true, courseSetupComplete: true }
          }
        }
      )}</script><script type="module" src="/assets/index.js"></script><link rel="stylesheet" href="/assets/index.css"></head><body><div id="root"></div></body></html>`
    })
  );
  await page.route("**/api/quizzes/course/101/native-applications**", async (route) => {
    const request = route.request();
    let contentId = new URL(request.url()).searchParams.get("contentId") || "";
    if (request.method() === "PUT") {
      const body = request.postDataJSON();
      expect(request.headers()["x-auth-token"]).toBe("test-token");
      expect(body.confirmNoActiveAssessments).toBe(true);
      contentId = body.contentId;
      selections.set(contentId, body.selection);
      writes.push(body);
    }
    const course = selections.get("") || "inherit";
    const assessment = selections.get(contentId) || "inherit";
    await route.fulfill({
      json: {
        success: true,
        policy,
        course,
        assessment: contentId ? assessment : "inherit",
        enabled:
          policy === "required" ||
          (policy === "optional" && (contentId && assessment !== "inherit" ? assessment : course) === "selected")
      }
    });
  });
  await page.goto("/native-settings-preview");
  await expect(page.getByRole("heading", { name: "Authorized applications" })).toHaveCount(0);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const course = page.getByRole("dialog", { name: "Safe Online Exam course policy" });
  await course.getByRole("button", { name: "Authorized applications" }).click();
  const coursePanel = course.getByRole("region", { name: "Authorized applications" });
  await coursePanel.getByRole("combobox", { name: "Zoom Workplace" }).selectOption("selected");
  const confirm = coursePanel.getByRole("checkbox");
  const save = coursePanel.getByRole("button", { name: "Save application selection" });
  await expect(save).toBeDisabled();
  expect(await confirm.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThanOrEqual(20);
  await confirm.check();
  await save.click();
  await expect(coursePanel.getByRole("status")).toHaveText("Application selection saved.");
  await expect(confirm).not.toBeChecked();
  await course.getByRole("button", { name: "Cancel", exact: true }).click();
  for (const item of items) {
    await page.locator("article.teacher-row").filter({ hasText: item.title }).getByTitle("Quiz settings").click();
    const dialog = page.getByRole("dialog", { name: item.title });
    const panel = dialog.getByRole("region", { name: "Authorized applications" });
    const selection = panel.getByRole("combobox", { name: "Zoom Workplace" });
    await expect(selection).toHaveValue("inherit");
    await selection.selectOption("excluded");
    await panel.getByRole("checkbox").check();
    await panel.getByRole("button", { name: "Save application selection" }).click();
    await expect(panel.getByRole("status")).toHaveText("Application selection saved.");
    await expect(panel.getByText("Effective policy: Zoom not allowed")).toBeVisible();
    await dialog.getByRole("button", { name: "Close settings" }).click();
  }
  for (const lockedPolicy of ["required", "blocked"] as const) {
    policy = lockedPolicy;
    await page.locator("article.teacher-row").filter({ hasText: items[0].title }).getByTitle("Quiz settings").click();
    const dialog = page.getByRole("dialog", { name: items[0].title });
    const panel = dialog.getByRole("region", { name: "Authorized applications" });
    await expect(
      panel.getByText(
        lockedPolicy === "required" ? "Effective policy: Zoom allowed" : "Effective policy: Zoom not allowed",
        { exact: true }
      )
    ).toBeVisible();
    await expect(panel.getByRole("combobox", { name: "Zoom Workplace" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Close settings" }).click();
  }
  expect(writes).toEqual([
    { contentId: "", selection: "selected", confirmNoActiveAssessments: true },
    ...items.map((item) => ({ contentId: item.id, selection: "excluded", confirmNoActiveAssessments: true }))
  ]);
});
