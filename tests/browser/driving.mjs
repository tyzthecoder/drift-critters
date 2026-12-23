// The driving checks of test.html. node tests/browser/driving.mjs
import { launch, newPage, serve, until } from './harness.mjs';
const server = await serve(), browser = await launch(), page = await newPage(browser);
await page.goto(`${server.url}test.html`);
await until(page, () => /PASSED|FAILED/.test(document.title), null, 110000).catch(() => {});
const text = await page.evaluate(() => document.body.innerText), bad = text.split('\n').filter((l) => /^FAIL/.test(l));
console.log(await page.title(), `${text.split('\n').filter((l) => /^(ok|PASS)/i.test(l)).length} checks`, bad.join('\n'), page.problems.join('\n'));
process.exitCode = await page.title() === 'PASSED' ? 0 : 1; await browser.close(); server.close();
