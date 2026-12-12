import { test, expect } from "@playwright/test";
test("daily check-in and monthly history", async ({ page, context }, info) => {
  const url = process.env.CHECK_URL || "/";
  await page.goto(url);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(
    page.getByRole("heading", { name: "Today", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Check-in", { exact: true })).toHaveCount(0);
  if (await page.locator(".bottom-nav").isVisible()) {
    await page.getByRole("link", { name: "More", exact: true }).click();
    await expect(page.locator(".bottom-nav .active span")).toHaveCSS(
      "width",
      "1px",
    );
  }
  await page.getByRole("link", { name: "Mood & progress" }).click();

  const input = page.getByLabel("What did you do or work on?");
  await input.fill("Started");
  await input.press("Enter");
  await button("Edit Started").click();
  await input.fill("Opened the bills");
  await button("Save").click();
  const rate = (scale: string, value: string) =>
    page.getByRole("group", { name: scale }).getByText(value, { exact: true });
  const day = (v: string) => rate("Day", v);
  const calm = (v: string) => rate("Composure", v);
  await day("5").click();
  await calm("1").click();
  await day("Clear").click();
  await expect(calm("1")).toHaveAttribute("aria-pressed", "true");
  await expect(button("Edit Opened the bills")).toBeVisible();
  await input.fill("Draft today");
  await button("Previous day").click();
  await expect(input).toHaveValue("");
  await button("Next day").click();
  await expect(input).toHaveValue("Draft today");
  await expect(button("Next day")).toBeDisabled();
  page.once("dialog", (d) => d.accept());
  await button("Delete Opened the bills").click();
  await expect(button("Edit Opened the bills")).toHaveCount(0);
  const slider = page.getByRole("slider").first();
  await expect(page.getByText(/Tap or drag/)).toHaveCount(0);
  for (const chart of await page.getByRole("slider").all()) {
    await chart.press("End");
    await expect(chart).toHaveCSS("outline-style", "none");
    await expect(chart.locator("line[stroke-dasharray]")).toHaveCount(1);
    await expect(chart.locator("line[opacity]")).toHaveCount(0);
  }
  await button("Previous month").click();
  while ((await slider.getAttribute("aria-valuemax")) !== "31")
    await button("Previous month").click();
  await slider.press("Home");
  for (const [i, v] of ["5", "3", "Hard to tell", "4"].entries()) {
    if (i) await button("Next day").click();
    await day(v).click();
    await calm(String(i + 1)).click();
  }
  await expect(page.locator(".mood .trend")).toHaveCount(1);
  await expect(page.locator(".composure .trend")).toHaveCount(3);
  await slider.press("ArrowLeft");
  await expect(day("Hard to tell")).toHaveAttribute("aria-pressed", "true");
  if (info.project.name === "mobile") {
    await page.setViewportSize({ width: 320, height: 740 });
    await slider.scrollIntoViewIfNeeded();
    const rect = (await slider.boundingBox())!;
    await page.touchscreen.tap(rect.x + rect.width - 4, rect.y + 30);
    await expect(slider).toHaveAttribute("aria-valuenow", "31");
    await page.mouse.move(rect.x + 4, rect.y + 30);
    await page.mouse.down();
    await page.mouse.move(rect.x + (rect.width * 3.5) / 31, rect.y + 30);
    await page.mouse.up();
    await expect(page.getByRole("slider").last()).toHaveAttribute(
      "aria-valuenow",
      "4",
    );
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator("html")).toHaveAttribute(
        "data-theme",
        colorScheme,
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(320);
      await page.screenshot({
        path: info.outputPath(colorScheme + ".png"),
        scale: "css",
        fullPage: true,
      });
    }
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await context.setOffline(true);
  }
  await page.reload();
  await expect(calm("1")).toHaveAttribute("aria-pressed", "true");
  await expect(day("Clear")).toBeDisabled();
});
test("activity preference hides only the recap activity", async ({ page }) => {
  const url = process.env.CHECK_URL || "/";
  const activity = page.getByRole("heading", { name: "Activity from the app" });
  const toggle = page.getByRole("checkbox", {
    name: /Show activity from the app/,
  });
  await page.goto(url + "#mood");
  await expect(activity).toBeVisible();
  const input = page.locator("#ci-line");
  await expect(input).not.toHaveAttribute("placeholder");
  await input.fill("Walked");
  await input.press("Enter");
  await expect(page.getByText("Walked", { exact: true })).toBeVisible();
  await page.goto(url + "#settings");
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await page.goto(url + "#mood");
  await expect(page.getByText("Walked", { exact: true })).toBeVisible();
  await expect(activity).toHaveCount(0);
  await page.goto(url + "#settings");
  await toggle.click();
  await expect(toggle).toBeChecked();
  await page.goto(url + "#mood");
  await expect(activity).toBeVisible();
});
test("Calendar task dots, habit visibility and shared daily recap", async ({
  page,
}, info) => {
  const url = process.env.CHECK_URL || "/";
  const b = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto(url);
  await b("Add habit").click();
  await page.getByLabel("Name", { exact: true }).fill("Walk");
  await b("Save habit").click();
  await page.goto(url + "#calendar");
  const habits = page.locator(".section-habits");
  await expect(habits).toContainText("Walk");
  await expect(page.locator(".date-dots i")).toHaveCount(0);
  await expect(page.locator(".section-tasks .panel")).toHaveCount(0);
  await expect(page.locator(".section-tasks")).toContainText("No tasks");
  await page
    .locator(".section-tasks")
    .getByRole("button", { name: "Add task" })
    .click();
  await page.getByLabel("Name", { exact: true }).fill("Call");
  await b("Save task").click();
  await expect(page.locator(".is-today .date-dots i")).toHaveCount(1);
  await b("Hide habits").click();
  await expect(b("Show habits")).toBeVisible();
  await page.reload();
  await expect(b("Show habits")).toHaveAttribute("aria-expanded", "false");
  await expect(habits).not.toContainText("Walk");
  const day = page
    .getByRole("group", { name: "Day", exact: true })
    .getByText("4", { exact: true });
  const calm = page
    .getByRole("group", { name: "Composure" })
    .getByRole("button", { name: "Hard to tell" });
  const slider = page.getByRole("slider", { name: "Day" });
  await slider.press("End");
  await expect(slider).toHaveAttribute("aria-valuenow", "5");
  await page
    .getByRole("group", { name: "Day" })
    .getByRole("button", { name: "Clear rating" })
    .click();
  await expect(slider).toHaveAttribute("aria-valuetext", "Unrated");
  await slider.scrollIntoViewIfNeeded();
  const rail = (await slider.locator(".rating-rail").boundingBox())!;
  if (info.project.name === "mobile") {
    await page.touchscreen.tap(rail.x, rail.y + 2);
    await expect(slider).toHaveAttribute("aria-valuetext", /Bad/);
  }
  await page.mouse.move(rail.x, rail.y + 2);
  await page.mouse.down();
  await page.mouse.move(rail.x + rail.width * 0.67, rail.y + 2, { steps: 10 });
  const fill = slider.locator(".rating-fill");
  await expect(slider).toHaveAttribute("aria-valuenow","4");
  const fraction = await fill.evaluate((el) =>
    parseFloat((el as HTMLElement).style.width),
  );
  expect(fraction).toBeGreaterThan(67);
  expect(fraction).toBeLessThan(75);
  await page.mouse.up();
  await expect(fill).toHaveAttribute("style", /75%/);
  if(info.project.name==="mobile"){
    const touch=await page.context().newCDPSession(page);
    const scroll=await page.evaluate(()=>window.scrollY);
    await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:rail.x+rail.width*.75,y:rail.y+2}]});
    await touch.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:rail.x+rail.width*.5,y:rail.y-65}]});
    await expect(slider).toHaveAttribute("aria-valuenow","3");
    await expect(slider).toHaveAttribute("data-dragging","true");
    await touch.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:rail.x+rail.width*.75,y:rail.y-85}]});
    await expect(slider).toHaveAttribute("aria-valuenow","4");
    await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await expect(slider).toHaveAttribute("data-dragging","false");
    expect(await page.evaluate(()=>window.scrollY)).toBe(scroll);
    await touch.detach();
  }
  await calm.click();
  await expect(calm).toHaveAttribute("aria-pressed", "true");
  await calm.click();
  await expect(calm).toHaveAttribute("aria-pressed", "false");
  await page.locator("#ci-line").fill("Sorted mail");
  await page.locator("#ci-line").press("Enter");
  await expect(b("Edit Sorted mail")).toBeVisible();
  if (info.project.name === "mobile") {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.locator(".calendar-recap").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath("calendar.png"),
      scale: "css",
    });
    expect(
      await page
        .locator(".bottom-nav .active")
        .evaluate((el) => getComputedStyle(el, "::before").content),
    ).toBe("none");
  }
  await b("Show habits").click();
  await expect(habits).toContainText("Walk");
  const future = page.locator(".calendar-grid .is-today + button");
  if (await future.count()) {
    await future.click();
    await expect(page.locator(".calendar-recap")).toBeHidden();
  }
  await page.goto(url + "#mood");
  await expect(day).toHaveAttribute("aria-pressed", "true");
  await expect(b("Edit Sorted mail")).toBeVisible();
});
test("Mist and Plum themes persist and keep Calendar rows unfilled", async({page},info)=>{
 const url=process.env.CHECK_URL || "/";
 await page.goto(url+"#settings");
 for(const theme of ["mist","plum","washi","amoled","aizome","sumi","obsidian"]){
 await page.getByRole("combobox",{name:"Appearance",exact:true}).selectOption(theme);
 await expect(page.locator("html")).toHaveAttribute("data-theme",theme);
 await page.reload();await expect(page.locator("html")).toHaveAttribute("data-theme",theme);
 if(theme==="amoled"){
   await expect(page.locator("body")).toHaveCSS("background-color","rgb(0, 0, 0)");
   await expect(page.locator(".settings-panel").first()).toHaveCSS("background-color","rgb(0, 0, 0)");
 }
 const ratio=await page.evaluate(()=>{
 const c=getComputedStyle(document.documentElement);
 function lum(s:string){const ctx=document.createElement("canvas").getContext("2d")!;ctx.fillStyle=s;ctx.fillRect(0,0,1,1);const rgb=[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722}
 const bg=lum(c.getPropertyValue("--bg")),fg=lum(c.getPropertyValue("--muted"));
 return (Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05);
 });
 expect(ratio).toBeGreaterThanOrEqual(4.5);
 await page.goto(url+"#calendar");
 if(info.project.name==="mobile")await page.screenshot({path:info.outputPath(theme+".png"),scale:"css"});
 await page.goto(url+"#settings");
 }
});
test("optional happiness ratings stay saved when hidden", async({page})=>{
 const url=process.env.CHECK_URL || "/";
 const group=page.getByRole("group",{name:"Happiness",exact:true});
 const toggle=page.getByRole("checkbox",{name:/Show happiness tracker/});
 await page.goto(url+"#mood");
 await expect(group).toHaveCount(0);
 await expect(page.getByRole("slider")).toHaveCount(2);
 await page.goto(url+"#settings");
 await expect(toggle).not.toBeChecked();
 await toggle.click();await expect(toggle).toBeChecked();await expect(toggle).toBeChecked();
 await page.reload();await expect(toggle).toBeChecked();
 await page.goto(url+"#mood");
 await expect(page.getByRole("slider")).toHaveCount(3);
 await group.getByRole("button",{name:"5 · Happy",exact:true}).click();
 await expect(group.getByRole("button",{name:"5 · Happy",exact:true})).toHaveAttribute("aria-pressed","true");
 await page.goto(url+"#calendar");
 const slider=page.getByRole("slider",{name:"Happiness",exact:true});
 await expect(slider).toHaveAttribute("aria-valuenow","5");
 await slider.press("Home");await expect(slider).toHaveAttribute("aria-valuetext","1 · Sad");
 await page.goto(url+"#settings");await toggle.click();await expect(toggle).not.toBeChecked();
 await page.goto(url+"#calendar");await expect(slider).toHaveCount(0);
 await page.goto(url+"#settings");await toggle.click();await expect(toggle).toBeChecked();
 await page.goto(url+"#mood");
 await expect(group.getByRole("button",{name:"1 · Sad",exact:true})).toHaveAttribute("aria-pressed","true");
 // Clearing other ratings must preserve a happiness-only day.
 await page.getByRole("group",{name:"Day",exact:true}).getByRole("button",{name:"3",exact:true}).click();
 await page.getByRole("group",{name:"Day",exact:true}).getByRole("button",{name:"Clear",exact:true}).click();
 await page.reload();
 await expect(group.getByRole("button",{name:"1 · Sad",exact:true})).toHaveAttribute("aria-pressed","true");
 await group.getByRole("button",{name:"Hard to tell",exact:true}).click();
 await expect(group.getByRole("button",{name:"Hard to tell",exact:true})).toHaveAttribute("aria-pressed","true");
});
