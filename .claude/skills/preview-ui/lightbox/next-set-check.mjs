// "Neste notesett" in the lightbox harness on 61178 (see ../SKILL.md). Run from
// apps/web:
//   node ../../.claude/skills/preview-ui/lightbox/next-set-check.mjs [shots dir]
// Checks when the next set is asked for, that the pill offers it, which keys
// take it, that it opens on its first page with no verdict, what back does, and
// what happens with no set left or no answer.
import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/");
const { chromium, devices } = require("playwright");
const url = "http://localhost:61178/iframe.html?id=next-set--from-set-to-set&viewMode=story";
const shots = process.argv[2];
let failed = 0;
const ok = (name, pass, extra = "") => {
  if (!pass) failed++;
  console.log(`${pass ? "ok  " : "FAIL"} ${name}${extra !== "" ? `  (${extra})` : ""}`);
};
const browser = await chromium.launch();

const open = async (server = {}, context = { viewport: { width: 1400, height: 850 }, deviceScaleFactor: 2 }) => {
  const page = await (await browser.newContext(context)).newPage();
  await page.goto(url);
  await page.waitForTimeout(1500);
  await page.evaluate((s) => (window.__nextServer = s), server);
  return page;
};
const on = (page) => page.locator("#on").innerText();
const set = (page) => page.locator("#set").textContent();
const asked = (page) => page.evaluate(() => window.__nextSet.asked.length);
const search = (page) => page.evaluate(() => new URLSearchParams(location.search).get("vurder"));
/** The pill only: the verdict above the page is a status too. */
const pillOf = (page) => page.getByRole("status").filter({ hasText: /Alle sider er vurdert|Ingen flere sett/ });
const pill = async (page) => ((await pillOf(page).count()) ? pillOf(page).innerText() : "");
const press = async (page, key, wait = 250) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(wait);
};
const shot = async (page, name) => shots && (await page.screenshot({ path: `${shots}/${name}.png` }));

{
  const page = await open();
  ok("nothing is asked for on the set's page", (await asked(page)) === 0);
  await page.locator("#loch-flute").click();
  await page.waitForTimeout(500);
  ok("three pages left: the next set is asked for", (await asked(page)) === 1);
  const prefetched = await page.evaluate(() => window.__nextSet.prefetched.join());
  ok("and loaded, with its lightbox to open", /^\/notesett\/goddess\?vurder=\w+$/.test(prefetched), prefetched);

  await press(page, "Enter");
  await press(page, "d");
  await press(page, "Enter");
  await press(page, "d");
  ok("no pill while a page is left", (await pill(page)) === "", await pill(page));
  await press(page, "d");
  ok("and D stays on the last page then", (await on(page)) === "loch-tuba", await on(page));
  await press(page, "Enter", 400);
  ok("the last verdict offers the next set, without one on the cover", /Alle sider er vurdert[^]*Neste notesett: Goddess of Fire/.test(await pill(page)), await pill(page));
  await shot(page, "offer");
  await page.waitForTimeout(3000);
  ok("and the offer stays", (await pill(page)) !== "");
  await press(page, "Enter", 400);
  ok("Enter takes the verdict back, and the offer with it", (await pill(page)) === "" && (await on(page)) === "loch-tuba");
  await press(page, "Enter", 400);

  await press(page, "a");
  await press(page, "d");
  ok("D between pages still turns the page", (await on(page)) === "loch-tuba" && (await set(page)) === "Loch Lomond");
  await press(page, "d", 700);
  ok("D on the last page opens the next set", (await set(page)) === "Goddess of Fire", await set(page));
  ok("on its first page with no verdict", (await on(page)) === "goddess-horn", await on(page));
  ok("and the address does not open it again on a reload", (await search(page)) === null);

  await press(page, "Escape", 400);
  ok("Escape closes the page view", (await on(page)) === "closed" && (await set(page)) === "Goddess of Fire");
  await page.goBack();
  await page.waitForTimeout(500);
  ok("back goes to the set before, closed", (await set(page)) === "Loch Lomond" && (await on(page)) === "closed", `${await set(page)} ${await on(page)}`);
  await page.close();
}
{
  const page = await open();
  await page.locator("#loch-flute").click();
  for (const key of ["Enter", "d", "Enter", "d", "Enter"]) await press(page, key);
  await page.getByRole("button", { name: /Neste notesett: Goddess/ }).click();
  await page.waitForTimeout(700);
  ok("the button in the pill goes there too", (await on(page)) === "goddess-horn", await on(page));
  for (const key of ["Enter", "d", "n"]) await press(page, key);
  await shot(page, "offer-long-title");
  await press(page, "ArrowRight", 700);
  ok("and on to the third", (await on(page)) === "long-flute", await on(page));
  for (const key of ["Enter", "d", "Enter", "d", "Enter"]) await press(page, key, 300);
  ok("no set left: the pill says so", /Ingen flere sett å gå gjennom/.test(await pill(page)), await pill(page));
  await shot(page, "none-left");
  await press(page, "d", 500);
  ok("and D stays", (await on(page)) === "long-tuba", await on(page));
  await page.getByRole("button", { name: "Til notesettene" }).click();
  await page.waitForTimeout(500);
  ok("the button goes to the list", (await set(page)) === "Notesett");
  await page.close();
}
{
  const page = await open({ answerMs: 1500 });
  await page.locator("#loch-flute").click();
  for (const key of ["Enter", "d", "Enter", "d", "Enter"]) await press(page, key, 60);
  await press(page, "d", 100);
  ok("a slow answer: the set stays on screen until it is there", (await on(page)) === "loch-tuba");
  await page.waitForTimeout(2000);
  ok("and then opens", (await on(page)) === "goddess-horn", await on(page));
  await page.close();
}
{
  const page = await open({ fail: true });
  await page.locator("#loch-flute").click();
  for (const key of ["Enter", "d", "Enter", "d", "Enter"]) await press(page, key);
  ok("no answer: it is not asked for again and again", (await asked(page)) === 1, await asked(page));
  await press(page, "d", 500);
  ok("no answer: the pill says so", /Fant ikke neste notesett/.test(await pill(page)), await pill(page));
  await page.evaluate(() => (window.__nextServer = {}));
  await press(page, "d", 900);
  ok("and a new try goes there", (await on(page)) === "goddess-horn", await on(page));
  await page.close();
}
{
  const page = await open();
  await shot(page, "header");
  await page.getByRole("button", { name: /Neste notesett/ }).click();
  await page.waitForTimeout(700);
  ok("the button on the set's page opens the next set's page view", (await on(page)) === "goddess-horn", await on(page));
  await page.goBack();
  await page.waitForTimeout(400);
  ok("back closes the page view", (await on(page)) === "closed" && (await set(page)) === "Goddess of Fire");
  await page.goBack();
  await page.waitForTimeout(400);
  ok("and back again goes to the set that was left", (await set(page)) === "Loch Lomond", await set(page));
  await page.close();
}
{
  const page = await open({}, devices["iPhone 13"]);
  await page.locator("#loch-flute").tap();
  await page.waitForTimeout(500);
  for (const _ of [1, 2, 3]) {
    await page.getByRole("button", { name: /Godkjenn/ }).first().tap();
    await page.waitForTimeout(300);
    if (_ < 3) await press(page, "ArrowRight", 400);
  }
  await shot(page, "phone");
  const box = await pillOf(page).boundingBox();
  ok("on a phone the pill fits the screen", box !== null && box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
  await page.getByRole("button", { name: /Neste notesett: / }).tap();
  await page.waitForTimeout(700);
  ok("and goes to the next set", (await on(page)) === "goddess-horn", await on(page));
  await page.close();
}
await browser.close();
console.log(failed === 0 ? "\nall ok" : `\n${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
