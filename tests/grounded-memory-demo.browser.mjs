// Drives /grounded-memory/demo in headless Chromium against a local export (python3 scripts/serve-export.py).
// The second part downloads the model from Hugging Face, so it needs the network.
import { chromium } from "playwright";
const base = process.env.BASE ?? "http://127.0.0.1:3001";
const shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`${base}/grounded-memory/demo`);
await page.getByText("What is this?").first().waitFor({ timeout: 15000 });
await page.getByLabel("Its name").fill("a stapler");
await page.getByRole("button", { name: "Teach", exact: true }).click();
await page.getByText("Taught: stapler.").waitFor();
await page.getByRole("button", { name: /Play the rest/ }).click();
await page.getByText("All sample photos shown").waitFor({ timeout: 120000 });
const count = async (label) => Number(await page.locator("dt", { hasText: label }).locator("xpath=following-sibling::dd[1]").first().innerText());
const named = await count("Named correctly without asking"), wrong = await count("Named wrongly without asking"), asked = await count("Something new, and it asked");
await page.getByText(/Held-out validation ·/).waitFor();
const reason = await page.locator("section[aria-label='The learning loop'] p").last().innerText();
console.log(JSON.stringify({ named, wrong, asked, reason }));
if (shots) await page.screenshot({ path: `${shots}/demo-after-samples.png`, fullPage: true });
// Your own photo: the model loads in the page, then a mug photo it has been taught about.
await page.locator("input[type=file]").setInputFiles(process.env.MUG);
await page.getByText(/Model ready/).waitFor({ timeout: 240000 });
const headline = await page.locator("section[aria-label='Teach the learner'] h2").innerText({ timeout: 60000 });
console.log(JSON.stringify({ ownPhotoHeadline: headline }));
if (shots) await page.screenshot({ path: `${shots}/demo-own-photo.png` });
await page.setViewportSize({ width: 390, height: 844 });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
console.log(JSON.stringify({ phoneHorizontalOverflow: overflow, pageErrors: errors }));
await browser.close();
if (errors.length || overflow || wrong > 1 || named < 20) process.exit(1);
