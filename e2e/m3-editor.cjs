/**
 * M3 の Web E2E：白紙 13 → ペン・ドラッグ・バケツ・Undo/Redo・選択削除・縁取り・左右反転 → 再読み込み後に保存内容を確認。
 */
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const PORT = 8096;
const BASE = `http://localhost:${PORT}`;
const PHONE = { width: 390, height: 844 };
const PAD = { width: 820, height: 1180 };
const N = 13;
const RED = 3; // 5005
const YELLOW = 2; // 5003
const BLACK = 8; // 5018
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
}

(async () => {
  const server = spawn('npx', ['serve', 'dist', '-s', '-l', String(PORT)], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 2500));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: PHONE });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let answer = '1';
  // 作品サイズは「自由に決める」（5番目）→ 13
  page.on('dialog', (d) => {
    const m = d.message();
    return d.accept(m.startsWith('作品サイズ（') ? String(N) : m.startsWith('作品サイズ') ? '5' : answer);
  });
  const cellPos = async (x, y) => {
    const box = await page.getByTestId('editor-canvas').boundingBox();
    const cell = Math.floor(Math.min(box.width, box.height) / N);
    const ox = box.x + (box.width - cell * N) / 2;
    const oy = box.y + (box.height - cell * N) / 2;
    return [ox + (x + 0.5) * cell, oy + (y + 0.5) * cell];
  };
  const tap = async (x, y) => page.mouse.click(...(await cellPos(x, y)));
  const stats = () => page.getByTestId('editor-stats').textContent();
  const noScroll = async (label) => {
    for (const vp of [PHONE, PAD]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(400);
      const [sh, ih] = await page.evaluate(() => [document.scrollingElement.scrollHeight, window.innerHeight]);
      check(`no scroll: ${label} @${vp.width}x${vp.height}`, sh <= ih, `${sh} <= ${ih}`);
    }
    await page.setViewportSize(PHONE);
    await page.waitForTimeout(300);
  };
  try {
    await page.goto(BASE);
    await page.getByTestId('new-project').click();
    await page.getByTestId('source-blank').click();
    await page.getByTestId('editor-canvas').waitFor({ timeout: 30000 });
    await page.waitForTimeout(500);
    await noScroll('editor');
    // いちばん狭い iPhone（SE・mini の 375pt）でも、上の段のボタンが重ならず画面に収まる
    await page.setViewportSize({ width: 375, height: 667 });
    await page.waitForTimeout(300);
    const bar = [];
    for (const id of ['to-home', 'screen-name', 'undo', 'redo', 'view-menu', 'to-nav']) bar.push(await page.getByTestId(id).boundingBox());
    const fitsBar = bar.every((b, i) => b.x >= 12 && b.x + b.width <= 363.5 && (i === 0 || b.x >= bar[i - 1].x + bar[i - 1].width));
    check('top bar fits on a 375pt wide screen', fitsBar, bar.map((b) => `${Math.round(b.x)}-${Math.round(b.x + b.width)}`).join(' '));
    check('editor: screen name', (await page.getByTestId('screen-name').textContent()) === '編集');
    await page.setViewportSize(PHONE);
    await page.waitForTimeout(300);

    await page.getByTestId('color-5005').click();
    await tap(0, 0);
    await page.mouse.move(...(await cellPos(0, 2)));
    await page.mouse.down();
    await page.mouse.move(...(await cellPos(4, 2)), { steps: 1 }); // 1回で飛ばす → 補間されるはず
    await page.mouse.up();
    check('pen tap + drag (interpolated)', /1色 ・ 6ビーズ/.test(await stats()), await stats());

    await page.getByTestId('tool-bucket').click();
    await page.getByTestId('color-5003').click();
    await tap(10, 10);
    check('bucket fills background', /2色 ・ 169ビーズ/.test(await stats()), await stats());
    await page.getByTestId('undo').click();
    check('undo bucket', /1色 ・ 6ビーズ/.test(await stats()), await stats());
    await page.getByTestId('redo').click();
    check('redo bucket', /2色 ・ 169ビーズ/.test(await stats()), await stats());
    // 同じ色の場所をタップ：何も変わらないが、理由を出す
    await tap(10, 10);
    check('bucket same color shows notice', await page.getByTestId('editor-notice').isVisible());
    await page.getByTestId('color-5005').click();
    check('choosing a color clears the notice', (await page.getByTestId('editor-notice').count()) === 0);
    // 指が少しずれたタップ（9px）でも塗れる
    const [bx, by] = await cellPos(10, 10);
    await page.mouse.move(bx, by);
    await page.mouse.down();
    await page.mouse.move(bx + 9, by, { steps: 3 });
    await page.mouse.up();
    check('bucket works with a slightly sliding tap', /1色 ・ 169ビーズ/.test(await stats()), await stats()); // 黄色の背景が赤に
    await page.getByTestId('undo').click();
    check('undo sliding-tap bucket', /2色 ・ 169ビーズ/.test(await stats()), await stats());

    await page.getByTestId('tool-select').click();
    await tap(0, 0);
    check('select one cell', (await page.getByTestId('selection-count').textContent()) === '1マス');
    await page.getByTestId('sel-delete').click();
    check('delete selection', /2色 ・ 168ビーズ/.test(await stats()), await stats());

    await page.getByTestId('color-5018').click();
    answer = '1'; // 太さ 1
    await page.getByTestId('tool-outline').click();
    await page.waitForTimeout(200);
    check('outline fills the deleted border cell', /3色 ・ 169ビーズ/.test(await stats()), await stats());

    answer = '1'; // 左右反転 オン
    await page.getByTestId('view-menu').click();
    await page.waitForTimeout(200);
    check('mirror on', /反転中/.test(await stats()), await stats());
    await page.getByTestId('tool-pen').click();
    await page.getByTestId('color-5005').click();
    await tap(0, 0); // 見た目の左上 = データの (12,0)

    answer = '2'; // 完成イメージ オン
    await page.getByTestId('view-menu').click();
    await page.waitForTimeout(300);
    check('melted preview on', /完成イメージ/.test(await stats()), await stats());
    await noScroll('editor melted');

    await page.waitForTimeout(800); // 自動保存
    await page.reload();
    await page.waitForTimeout(1500);
    const cells = await page.evaluate(() => {
      const k = Object.keys(localStorage).find((x) => x.startsWith('dib:project:'));
      const p = JSON.parse(localStorage.getItem(k));
      return Array.from(atob(p.sheet.cells), (ch) => ch.charCodeAt(0));
    });
    const expected = new Array(N * N).fill(YELLOW);
    expected[0] = BLACK;
    for (let x = 0; x <= 4; x++) expected[2 * N + x] = RED;
    expected[12] = RED;
    const diff = cells.map((v, i) => (v === expected[i] ? null : `${i}:${v}≠${expected[i]}`)).filter(Boolean);
    check('saved cells match after reload', diff.length === 0, diff.slice(0, 5).join(' '));

    // ペン・消しゴムの太さ（スライダー 1〜7）
    const setBrush = async (n) => {
      const box = await page.getByTestId('brush-size').boundingBox();
      await page.mouse.click(box.x + 2 + ((box.width - 4) * (n - 1)) / 6, box.y + box.height / 2);
      await page.waitForTimeout(200);
    };
    const brushValue = () => page.getByTestId('brush-size-value').textContent();
    await page.goto(BASE);
    await page.getByTestId('new-project').click();
    await page.getByTestId('source-blank').click();
    await page.getByTestId('editor-canvas').waitFor({ timeout: 30000 });
    await page.waitForTimeout(500);
    check('brush: pen starts at 1', (await brushValue()) === '1マス', await brushValue());
    await setBrush(3);
    check('brush: slider sets pen to 3', (await brushValue()) === '3マス', await brushValue());
    await page.getByTestId('color-5005').click();
    await tap(6, 6);
    check('brush: 3 paints 3×3', /1色 ・ 9ビーズ/.test(await stats()), await stats());
    await tap(0, 0);
    check('brush: clipped at the corner (+4)', /1色 ・ 13ビーズ/.test(await stats()), await stats());
    await page.getByTestId('undo').click();
    check('brush: one undo per tap', /1色 ・ 9ビーズ/.test(await stats()), await stats());
    await page.getByTestId('tool-eraser').click();
    check('brush: eraser keeps its own size', (await brushValue()) === '1マス', await brushValue());
    await tap(6, 6);
    check('brush: eraser 1 removes one bead', /1色 ・ 8ビーズ/.test(await stats()), await stats());
    await setBrush(7);
    await tap(6, 6);
    check('brush: eraser 7 clears the rest', /0色 ・ 0ビーズ/.test(await stats()), await stats());
    await noScroll('editor with brush slider');
    await page.waitForTimeout(800);
    await page.reload();
    await page.getByTestId('editor-canvas').waitFor({ timeout: 30000 });
    await page.waitForTimeout(500);
    check('brush: pen size remembered after reload', (await brushValue()) === '3マス', await brushValue());

    // 範囲選択（2点タップ）：1点目のあとに案内が出て、2点目で矩形が選ばれる
    await page.getByTestId('tool-select').click();
    await page.getByTestId('range-mode').click();
    await tap(2, 2);
    check('range: first tap shows the hint', /もう一方の角をタップ/.test(await stats()), await stats());
    check('range: nothing selected yet', (await page.getByTestId('selection-count').textContent()) === '0マス');
    await tap(4, 3);
    check('range: second tap selects 3×2', (await page.getByTestId('selection-count').textContent()) === '6マス', await page.getByTestId('selection-count').textContent());
    check('range: hint is gone', !/もう一方の角/.test(await stats()), await stats());
    await tap(8, 8);
    await page.getByTestId('tool-pen').click();
    await page.getByTestId('tool-select').click();
    check('range: switching tools cancels the pending corner', !/もう一方の角/.test(await stats()), await stats());
  } catch (e) {
    check('flow completed without exception', false, e.message);
    await page.screenshot({ path: `${__dirname}/failure-m3.png` });
  } finally {
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
    server.kill();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
