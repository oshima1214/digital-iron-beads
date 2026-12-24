/**
 * 画面に置く（実寸表示）と作品サイズの Web E2E。?phone=1 で iPhone、?pad=1 で iPad として、?ppi= で画面の細かさを変えて確かめる。
 */
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const PORT = 8097;
const BASE = `http://localhost:${PORT}`;
const MM = 5 / 25.4; // 1マス（inch）
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
}

(async () => {
  const server = spawn('npx', ['serve', 'dist', '-s', '-l', String(PORT)], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 2500));
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let size = 13;
  // 作品サイズは「自由に決める」（最後の番号）→ size
  page.on('dialog', (d) => d.accept(d.message().startsWith('作品サイズ（') ? String(size) : String(d.message().split('\n').length - 1)));
  const notice = () => page.getByTestId('phone-physical-notice');

  // ?phone= は、その画面を URL で直接開いたときだけ効く（m4 の ?pad= と同じ。アプリの中で移動すると URL の ? 以降は消える）
  let id13 = '';
  /** 白紙の作品を作って id を返す */
  const blank = async (n) => {
    size = n;
    await page.goto(`${BASE}/`);
    await page.getByTestId('new-project').click();
    await page.getByTestId('source-blank').click();
    await page.getByTestId('editor-canvas').waitFor({ timeout: 30000 });
    return new URL(page.url()).pathname.split('/').pop();
  };
  const widthOf = async (path, testId, viewport) => {
    await page.setViewportSize(viewport);
    await page.goto(`${BASE}${path}`);
    await page.getByTestId(testId).waitFor({ timeout: 30000 });
    await page.waitForTimeout(600);
    return (await page.getByTestId(testId).boundingBox()).width;
  };
  const near = (a, b) => Math.abs(a - b) <= 1;
  /** 13 の作品の編集画面を query 付きで直接開く */
  const openWork = async (query, viewport) => {
    if (viewport) await page.setViewportSize(viewport);
    await page.goto(`${BASE}/project/${id13}${query}`);
    await page.getByTestId('editor-canvas').waitFor({ timeout: 30000 });
    await page.waitForTimeout(600);
  };
  try {
    // 13 の作品を作る
    id13 = await blank(13);

    // ① 実寸（ppi=96 → 1マス 18.9px、13マス 245.7px）
    await openWork('?phone=1&ppi=96');
    const sheet = page.getByTestId('editor-sheet');
    const b = await sheet.boundingBox();
    const want = 13 * MM * 96;
    check('editor: 13 beads drawn at physical size', Math.abs(b.width - want) <= 1, `${b.width.toFixed(1)} vs ${want.toFixed(1)}`);
    check('editor: no notice when it fits', (await notice().count()) === 0);
    const cell = MM * 96;
    await page.getByTestId('color-5005').click();
    await page.mouse.click(b.x + cell * 0.5, b.y + cell * 0.5);
    check('editor: tapping the top-left cell paints one bead', /1ビーズ/.test(await page.getByTestId('editor-stats').textContent()), await page.getByTestId('editor-stats').textContent());

    // ② iPhone 15 の幅（393pt）に、余白なしでやっと入る細かさ
    const ppi15 = Math.floor(393 / (13 * MM));
    await openWork(`?phone=1&ppi=${ppi15}`, { width: 393, height: 852 });
    const w15 = (await page.getByTestId('editor-sheet').boundingBox()).width;
    check('editor: fits edge to edge on a 393pt wide screen', (await notice().count()) === 0 && Math.abs(w15 - 13 * MM * ppi15) <= 1, `${w15.toFixed(1)}`);

    // ③ 入らない
    await openWork('?phone=1&ppi=380', { width: 390, height: 844 });
    check('editor: notice when it does not fit', (await notice().count()) === 1 && (await notice().textContent()) === '実寸では表示できません（この iPhone は作品サイズ 5 まで）');

    // ナビ（13 の作品。①で1ビーズ塗ってある）
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/nav/${id13}?phone=1&ppi=96`);
    await page.getByTestId('nav-stage').waitFor({ timeout: 30000 });
    await page.waitForTimeout(600);
    const nb = await page.getByTestId('nav-sheet').boundingBox();
    check('nav: 13 beads drawn at physical size', Math.abs(nb.width - want) <= 1, `${nb.width.toFixed(1)} vs ${want.toFixed(1)}`);
    check('nav: no notice when it fits', (await notice().count()) === 0);
    await page.goto(`${BASE}/nav/${id13}?phone=1&ppi=380`);
    await page.getByTestId('nav-stage').waitFor({ timeout: 30000 });
    await page.waitForTimeout(600);
    check('nav: notice when it does not fit', (await notice().count()) === 1 && (await notice().textContent()) === '実寸では表示できません（この iPhone は作品サイズ 5 まで）');

    // 横向き：幅は入るが高さが足りない → 縦向きをすすめる
    await openWork(`?phone=1&ppi=${ppi15}`, { width: 852, height: 393 });
    check('editor: landscape suggests portrait', (await notice().textContent()) === '縦向きにすると、実寸で表示できます', String(await notice().count()));

    // ④ 14：15 の幅には入らない。Plus の幅（428pt）なら入る
    const id14 = await blank(14);
    const w14 = await widthOf(`/nav/${id14}?phone=1&ppi=${ppi15}`, 'nav-sheet', { width: 428, height: 926 });
    check('nav: 14 beads are physical on a 428pt wide screen', near(w14, 14 * MM * ppi15) && (await notice().count()) === 0, w14.toFixed(1));
    await widthOf(`/nav/${id14}?phone=1&ppi=${ppi15}`, 'nav-sheet', { width: 393, height: 852 });
    check('nav: 14 beads do not fit on 393pt', (await notice().textContent()) === '実寸では表示できません（この iPhone は作品サイズ 13 まで）');

    // ⑤ iPad mini（163pt/inch）：14 は縦向きのまま S プレートの大きさで出る
    const mini = { width: 744, height: 1133 };
    const s14 = 14 * MM * 163;
    const miniNav = await widthOf(`/nav/${id14}?pad=1&ppi=163`, 'nav-sheet', mini);
    check('iPad mini nav: S plate at physical size in portrait', near(miniNav, s14), `${miniNav.toFixed(1)} vs ${s14.toFixed(1)}`);
    const miniEdit = await widthOf(`/project/${id14}?pad=1&ppi=163`, 'editor-sheet', mini);
    check('iPad mini editor: S plate at physical size', near(miniEdit, s14), miniEdit.toFixed(1));
    // 13 の作品も S プレートの範囲（14×14）で描く
    const pad13 = await widthOf(`/nav/${id13}?pad=1&ppi=132`, 'nav-sheet', { width: 820, height: 1180 });
    check('iPad nav: 13 beads use the S plate area', near(pad13, 14 * MM * 132), pad13.toFixed(1));

    // ⑥ 21 の作品は L プレート。iPhone では今までどおりの大きさで、置ける大きさを案内する
    const id21 = await blank(21);
    const s21 = await widthOf(`/project/${id21}?phone=1&ppi=96`, 'editor-sheet', { width: 390, height: 844 });
    const box = await page.getByTestId('editor-canvas').boundingBox();
    check('editor: 21 beads fill the box as before', s21 >= Math.min(box.width, box.height) - 21, `${s21} / ${box.width}`);
    check('editor: 21 beads show the largest physical size', (await notice().textContent()) === '実寸では表示できません（この iPhone は作品サイズ 14 まで）');

    // ⑦ 作品サイズの選択：端末ごとの最初の大きさと案内。375pt でもはみ出さない
    const picker = async (query, viewport) => {
      await widthOf(`/new/text${query}`, 'text-size', viewport);
      return page.getByTestId('text-size-note').textContent();
    };
    const n15 = await picker(`?phone=1&ppi=${ppi15}`, { width: 393, height: 852 });
    check('picker: iPhone 15 starts at 13', n15 === 'Sプレート1枚 ・ 画面に置けます' && (await page.getByTestId('text-size-custom').textContent()) === '13 …', n15);
    await page.getByTestId('text-size-29').click();
    check('picker: 29 does not fit an iPhone', (await page.getByTestId('text-size-note').textContent()) === 'Lプレート1枚 ・ 画面には置けません');
    size = 30;
    await page.getByTestId('text-size-custom').click();
    check('picker: 30 needs four L plates', /^Lプレート4枚/.test(await page.getByTestId('text-size-note').textContent()));
    size = 117;
    await page.getByTestId('text-size-custom').click();
    await page.waitForTimeout(200);
    check('picker: 117 is refused', (await page.getByTestId('text-size-custom').textContent()) === '30 …');
    size = 115;
    await page.setViewportSize({ width: 375, height: 667 });
    await page.getByTestId('text-size-custom').click();
    await page.waitForTimeout(200);
    const pb = await page.getByTestId('text-size').boundingBox();
    const lb = await page.getByText('作品サイズ', { exact: true }).boundingBox();
    check('picker fits on 375pt', pb.x >= lb.x + lb.width && pb.x + pb.width <= 375 - 16, `${lb.x + lb.width} / ${pb.x}-${pb.x + pb.width}`);
    const nm = await picker('?pad=1&ppi=163', mini);
    check('picker: iPad mini starts at 14', nm === 'Sプレート1枚 ・ 画面に置けます' && (await page.getByTestId('text-size-14').getAttribute('aria-selected')) === 'true', nm);
    await page.getByTestId('text-size-29').click();
    check('picker: iPad mini places 29 in halves', (await page.getByTestId('text-size-note').textContent()) === 'Lプレート1枚 ・ 半分ずつ画面に置けます');
    const np = await picker('?pad=1&ppi=132', { width: 820, height: 1180 });
    check('picker: iPad starts at 29', np === 'Lプレート1枚 ・ 画面に置けます', np);

    // ⑧ 設定：実寸の調整。定規と点の列が画面に収まり、調整が実寸表示に効く
    const settings = async (query, viewport) => {
      await widthOf(`/settings${query}`, 'cal-plate-row', viewport);
      const r = await page.getByTestId('cal-ruler').boundingBox();
      const d = await page.getByTestId('cal-plate-row').boundingBox();
      const ok = [r, d].every((b) => b.x >= -1 && b.x + b.width <= viewport.width + 1);
      return { ok, dots: d.width, ruler: r.width - 2, note: await page.getByTestId('cal-dots-note').textContent() };
    };
    const inch = 1 / 25.4;
    for (const [name, query, vp, ppi, dots, mm] of [
      ['iPhone SE', '?phone=1&ppi=163', { width: 375, height: 667 }, 163, 11, 50],
      ['iPhone 15', `?phone=1&ppi=${ppi15}`, { width: 393, height: 852 }, ppi15, 13, 50],
      ['iPad mini', '?pad=1&ppi=163', mini, 163, 14, 100],
      ['iPad', '?pad=1&ppi=132', { width: 820, height: 1180 }, 132, 29, 100],
    ]) {
      const c = await settings(query, vp);
      check(`settings ${name}: ${dots} pins and a ${mm}mm ruler fit`, c.ok && near(c.dots, dots * 5 * inch * ppi) && near(c.ruler, mm * inch * ppi) && c.note.includes(`${dots}個`), JSON.stringify(c));
    }
    await settings('?phone=1&ppi=96', { width: 393, height: 852 });
    for (let k = 0; k < 5; k++) await page.getByTestId('cal-plus').click();
    check('settings: phone calibration is shown', /補正 1\.010/.test(await page.getByTestId('cal-value').textContent()));
    await page.waitForTimeout(300);
    const cal = await widthOf(`/nav/${id13}?phone=1&ppi=96`, 'nav-sheet', { width: 393, height: 852 });
    check('settings: calibration changes the physical size on iPhone', Math.abs(cal - want * 1.01) < 0.6, `${cal.toFixed(1)} vs ${(want * 1.01).toFixed(1)}`);
  } catch (e) {
    check('flow completed without exception', false, e.message);
    await page.screenshot({ path: `${__dirname}/failure-m6.png` });
  } finally {
    check('no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
    server.kill();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
