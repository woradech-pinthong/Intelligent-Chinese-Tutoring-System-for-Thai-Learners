module.exports = function (Component, ok, html) {
  const V = (st, extra) => { const c = new Component(Object.assign({ start: st }, extra || {})); return [c, c.renderVals()]; };
  const markup = html.slice(0, html.indexOf('<script type="text/x-dc"'));
  const props = JSON.parse(html.match(/data-props='([^']*)'/)[1]);
  let c, v;
  console.log('\n--- left menu ---');

  // the menu lists every page, named exactly like the page titles
  const labels = ['ชุดข้อสอบ', 'สร้างชุดใหม่', 'นำเข้าแบบทดสอบวัดระดับ', 'คลังคำศัพท์'];
  [c, v] = V('list');
  ok(v.menuItems.map((m) => m.label).join('|') === labels.join('|'), 'm1 four items in order');
  for (const l of labels) ok(markup.includes('font-weight: 600">' + l + '</h1>'), 'm1 menu label equals a page title: ' + l);
  const navBlock = markup.slice(markup.indexOf('aria-label="เมนูหลัก"'), markup.indexOf('</nav>'));
  let at = -1;
  ok(['>ระบบจัดการข้อสอบ<', 'สร้างชุดใหม่', '>ข้อสอบ<', 'ชุดข้อสอบ', 'นำเข้าแบบทดสอบวัดระดับ', '>คำศัพท์<', 'คลังคำศัพท์'].every((t) => { const i = navBlock.indexOf(t, at + 1); const good = i > at; at = i; return good; }), 'm1 menu order: name, main task, then the two groups');
  ok(v.menuItems.every((m) => m.style.includes('min-height: 44px') && m.style.includes('width: 100%')), 'm1 every item is full width, 44 px tall');
  ok(v.mNewStyle.includes('background: #2F6FD6') && v.mSetsStyle === v.menuItems[0].style && v.mSetsCount === '6 ชุด' && v.mBankCount === '300 คำ', 'm1 main-task button and counts');
  ok(V('list', { empty: true })[1].mSetsCount === '0 ชุด' && V('plretire')[1].mSetsCount === '8 ชุด' && V('banksearch')[1].mBankCount === '300 คำ' && !markup.includes('mBankGen'), 'm1 counts follow the data');
  ok((navBlock.match(/<svg /g) || []).length === 5 && (navBlock.match(/<button /g) || []).length === 7, 'm1 four menu buttons + log out with icons, two answer buttons');

  // exactly one item is marked as the current page, on every start
  const want = { list: 'sets', retire: 'sets', step1: 'newset', step3: 'newset', step4: 'newset', step5: 'newset', result: 'newset', resultedit: 'newset', genfail: 'newset', navask: 'newset', placement: 'sets', plupload: 'import', plfileerror: 'import', plretire: 'sets', plcheck: 'import', bank: 'bank', banksearch: 'bank', login: 'sets', loadfail: 'sets', savefail: 'newset' };
  ok(props.start.options.every((st) => st in want) && props.start.options.length === Object.keys(want).length, 'm2 every start has an expected menu item');
  for (const st of props.start.options) {
    [c, v] = V(st);
    const cur = v.menuItems.filter((m) => m.current === 'page');
    ok(cur.length === 1 && cur[0].key === want[st] && cur[0].on && v.menuItems.filter((m) => m.on).length === 1, 'm2 current item on ' + st + ': ' + cur.map((m) => m.key).join(','));
    const marked = v.menuItems.filter((m) => m.style.includes('border: 1px solid #FFFFFF; background: #FFFFFF') || m.style.includes('border: 2px solid #FFFFFF'));
    ok(marked.length === 1 && marked[0].key === want[st], 'm2 only the current item looks current on ' + st);
  }
  [c, v] = V('list'); v.groups[1].rows[0].view(); v = c.renderVals(); ok(v.isItemsView && v.menuItems[0].current === 'page', 'm2 looking at a saved set keeps the set list current');

  // one press goes anywhere when nothing would be lost
  [c, v] = V('list'); v.menuItems[1].pick(); v = c.renderVals(); ok(v.isWizard && v.isStep1 && !v.navAskOpen, 'm3 list -> new set');
  v.menuItems[3].pick(); v = c.renderVals(); ok(v.isBankList && !v.navAskOpen, 'm3 untouched wizard -> word bank, no question');
  v.menuItems[2].pick(); v = c.renderVals(); ok(v.isPlUpload && !v.hasPlFileError, 'm3 -> import');
  v.menuItems[3].pick(); v = c.renderVals(); ok(v.isBankList, 'm3 -> word bank');
  v.menuItems[0].pick(); v = c.renderVals(); ok(v.isList, 'm3 -> set list');
  [c, v] = V('plfileerror'); v.menuItems[0].pick(); v = c.renderVals(); ok(v.isList, 'm3 file error -> set list'); v.menuItems[2].pick(); v = c.renderVals(); ok(v.isPlUpload && !v.hasPlFileError, 'm3 import starts clean again');
  [c, v] = V('banksearch'); v.menuItems[1].pick(); v = c.renderVals(); ok(v.isWizard && v.isStep1, 'm3 search -> new set');

  // a question first when unsaved work would be lost
  [c, v] = V('step4'); ok(!v.navAskOpen, 'm4 no question until the menu is pressed');
  v.menuItems[3].pick(); v = c.renderVals(); console.log('m4:', v.navAskText);
  ok(v.navAskOpen && v.isWizard && v.isStep4 && v.navAskText === 'ออกจากหน้านี้ไป "คลังคำศัพท์" ใช่ไหม การตั้งค่าชุดที่เลือกไว้จะหายไป' && v.navAskYesLabel === 'ออกจากหน้านี้', 'm4 wizard asks before leaving');
  v.navAskNo(); v = c.renderVals(); ok(!v.navAskOpen && v.isWizard && v.isStep4 && v.total === 10, 'm4 staying keeps the wizard as it was');
  v.menuItems[3].pick(); v = c.renderVals(); v.navAskYes(); v = c.renderVals(); ok(v.isBankList && !v.navAskOpen, 'm4 confirming goes to the word bank');
  v.menuItems[1].pick(); v = c.renderVals(); ok(v.isWizard && v.isStep1 && v.nextDisabled && v.typeGroups.every((g) => g.cards.every((x) => !x.pressed)), 'm4 a new set starts empty');
  [c, v] = V('navask'); ok(v.navAskOpen && v.isWizard && v.isStep4 && v.navAskText.includes('"คลังคำศัพท์"'), 'm4 the board start shows the question');
  [c, v] = V('step4'); v.toList(); v = c.renderVals(); ok(v.askOpen, 'm4 inline question open'); v.menuItems[0].pick(); v = c.renderVals(); ok(v.navAskOpen && !v.askOpen, 'm4 only one question at a time');
  [c, v] = V('step4'); v.menuItems[1].pick(); v = c.renderVals(); ok(v.navAskOpen && v.navAskText.includes('"สร้างชุดใหม่"'), 'm4 restarting the wizard also asks');

  const rowsBefore = V('list')[1].groups[1].rows.length;
  [c, v] = V('result'); v.menuItems[0].pick(); v = c.renderVals(); console.log('m5:', v.navAskText);
  ok(v.navAskOpen && v.isResult && v.navAskText.includes('ชุดนี้ยังไม่ได้บันทึก'), 'm5 unsaved result asks'); v.navAskYes(); v = c.renderVals();
  ok(v.isList && v.groups[1].rows.length === rowsBefore && !v.hasBanner, 'm5 leaving a result saves nothing');
  [c, v] = V('plcheck'); v.menuItems[3].pick(); v = c.renderVals(); console.log('m5:', v.navAskText);
  ok(v.navAskOpen && v.isPlCheck && v.navAskText.includes('ไฟล์นี้ยังไม่ได้บันทึกเป็นชุด'), 'm5 unsaved file asks'); v.navAskYes(); v = c.renderVals(); v.menuItems[0].pick(); v = c.renderVals();
  ok(v.isList && v.plRows.length === 0, 'm5 leaving a file check saves nothing');
  [c, v] = V('genfail'); v.menuItems[3].pick(); v = c.renderVals(); ok(v.navAskOpen && v.isGenFail && v.navAskText.includes('การตั้งค่าชุด'), 'm5 failed set generation still holds settings, so it asks');
  [c, v] = V('result'); v.save(); v = c.renderVals(); v.menuItems[3].pick(); v = c.renderVals(); ok(v.isBankList && !v.navAskOpen, 'm5 after saving nothing is asked');

  // leaving while AI is working or a file is being read: timers must not pull the page back
  const realTimeout = global.setTimeout;
  let q = [];
  global.setTimeout = (f) => { q.push(f); };
  try {
    [c, v] = V('step5'); v.startGen(); v = c.renderVals(); ok(v.isGenerating, 'm6 generating');
    v.menuItems[3].pick(); v = c.renderVals(); console.log('m6:', v.navAskText); ok(v.navAskOpen && v.isGenerating && v.navAskText.includes('จะถูกยกเลิก'), 'm6 generating asks');
    v.navAskYes(); v = c.renderVals(); q.forEach((f) => f()); q = []; v = c.renderVals(); ok(v.isBankList, 'm6 late timers do not reopen the result');
    v.menuItems[0].pick(); v = c.renderVals(); ok(v.isList, 'm6 back on the list');
    [c, v] = V('step5'); v.startGen(); v = c.renderVals(); v.menuItems[3].pick(); v = c.renderVals(); q.forEach((f) => f()); q = []; v = c.renderVals();
    ok(v.isResult && v.navAskOpen && v.navAskText.includes('ชุดนี้ยังไม่ได้บันทึก'), 'm6 unanswered question follows on to the result with the right warning');
    [c, v] = V('plupload'); v.plPick(); v = c.renderVals(); ok(v.isGenerating, 'm6 reading a file'); v.menuItems[2].pick(); v = c.renderVals(); ok(v.isPlUpload, 'm6 import pressed while reading goes back to the start');
    q.forEach((f) => f()); q = []; v = c.renderVals(); ok(v.isPlUpload && !v.isPlCheck, 'm6 late read does not open the check page');
    [c, v] = V('plupload'); v.plPick(); v = c.renderVals(); q.forEach((f) => f()); q = []; v = c.renderVals(); ok(v.isPlCheck && v.items.length === 13, 'm6 an undisturbed read still opens the check page');
    [c, v] = V('plupload'); v.plPickBad(); v = c.renderVals(); q.forEach((f) => f()); q = []; v = c.renderVals(); ok(v.isPlUpload && v.hasPlFileError, 'm6 an undisturbed bad file still shows the error');
    // location bar while something is running
    const T = (x) => x.crumbs.map((k) => k.label).join(' › ');
    [c, v] = V('step5'); v.startGen(); v = c.renderVals(); ok(T(v) === 'ชุดข้อสอบ › สร้างชุดใหม่ › กำลังสร้างชุดจากคลังคำ', 'm8 location while generating a set: ' + T(v)); q = [];
    [c, v] = V('plupload'); v.plPick(); v = c.renderVals(); ok(T(v) === 'ชุดข้อสอบ › นำเข้าแบบทดสอบวัดระดับ › กำลังอ่านไฟล์', 'm8 location while reading a file: ' + T(v)); q = [];
  } finally { global.setTimeout = realTimeout; }

  // location bar: says where the page sits, and its first part is a way up
  const N = 'ชุดข้อสอบ › สร้างชุดใหม่ › ';
  const trails = {
    list: 'ชุดข้อสอบ', retire: 'ชุดข้อสอบ', placement: 'ชุดข้อสอบ', plretire: 'ชุดข้อสอบ',
    step1: N + 'ขั้น 1 จาก 4 · ชนิดชุด', step3: N + 'ขั้น 2 จาก 4 · หมวด', step4: N + 'ขั้น 3 จาก 4 · จำนวนข้อ', navask: N + 'ขั้น 3 จาก 4 · จำนวนข้อ', step5: N + 'ขั้น 4 จาก 4 · สรุปและสร้าง',
    result: N + 'ควิซท้ายหมวด 1 · ชุดที่ 3', resultedit: N + 'ควิซท้ายหมวด 1 · ชุดที่ 3', genfail: N + 'สร้างข้อสอบไม่สำเร็จ',
    plupload: 'ชุดข้อสอบ › นำเข้าแบบทดสอบวัดระดับ', plfileerror: 'ชุดข้อสอบ › นำเข้าแบบทดสอบวัดระดับ', plcheck: 'ชุดข้อสอบ › นำเข้าแบบทดสอบวัดระดับ › ตรวจไฟล์ก่อนบันทึก',
    bank: 'คลังคำศัพท์', banksearch: 'คลังคำศัพท์',
    login: 'ชุดข้อสอบ', loadfail: 'ชุดข้อสอบ', savefail: N + 'ควิซท้ายหมวด 1 · ชุดที่ 3'
  };
  for (const st of props.start.options) {
    [c, v] = V(st);
    const k = v.crumbs;
    ok(k.map((x) => x.label).join(' › ') === trails[st], 'm8 location on ' + st + ': ' + k.map((x) => x.label).join(' › '));
    ok(k.every((x, i) => x.isLink === (i === 0 && k.length > 1) && x.isText === !x.isLink && x.hasSep === (i < k.length - 1)) && k[k.length - 1].style.includes('font-weight: 600'), 'm8 only the first part is a link, the last part is bold on ' + st);
  }
  [c, v] = V('list'); v.groups[1].rows[0].view(); v = c.renderVals(); ok(v.crumbs.map((x) => x.label).join(' › ') === 'ชุดข้อสอบ › ควิซท้ายหมวด 1 · ชุดที่ 1', 'm8 location on a saved set');
  v.crumbs[0].go(); v = c.renderVals(); ok(v.isList && v.crumbs.length === 1, 'm8 first part goes back up');
  [c, v] = V('step4'); v.crumbs[0].go(); v = c.renderVals(); ok(v.isWizard && v.navAskOpen && v.navAskText.includes('"ชุดข้อสอบ"'), 'm8 the location bar also asks before unsaved work is lost');
  ok((markup.match(/aria-label="ตำแหน่งหน้า"/g) || []).length === 1 && markup.indexOf('aria-label="ตำแหน่งหน้า"') < markup.indexOf('<main '), 'm8 location bar sits above the page');

  // step bar: any step already filled in opens directly, forwards as well as back
  const kinds = (x) => x.steps.map((t) => (t.isDone ? 'D' : (t.isJump ? 'J' : 'p'))).join('');
  [c, v] = V('step1'); ok(kinds(v) === 'pppp', 'm9 nothing to jump to before a kind is picked');
  v.typeGroups[0].cards[0].pick(); v = c.renderVals(); ok(kinds(v) === 'pJpp', 'm9 quiz picked: category step opens, later ones wait for a category: ' + kinds(v));
  v.steps[1].go(); v = c.renderVals(); ok(v.isStep3 && kinds(v) === 'Dppp', 'm9 jumped to the category step');
  v.catCards[0].pick(); v = c.renderVals(); ok(kinds(v) === 'DpJJ', 'm9 category picked: both later steps open: ' + kinds(v));
  v.steps[3].go(); v = c.renderVals(); ok(v.isStep5 && kinds(v) === 'DDDp' && v.summaryRows.length > 0, 'm9 straight to the summary');
  v.steps[0].go(); v = c.renderVals(); ok(v.isStep1 && kinds(v) === 'pJJJ', 'm9 back to the first step, everything filled stays reachable: ' + kinds(v));
  [c, v] = V('step1'); v.typeGroups[1].cards[0].pick(); v = c.renderVals(); ok(kinds(v) === 'pJJJ', 'm9 all-category kinds can go straight to the summary: ' + kinds(v));
  [c, v] = V('step4'); ok(kinds(v) === 'DDpJ' && v.steps[3].goLabel === 'ข้ามไปขั้น 4 สรุปและสร้าง' && v.steps[0].goLabel === 'กลับไปแก้ขั้น 1 ชนิดชุด', 'm9 labels say back or ahead');
  ok(v.steps.every((t) => [t.isDone, t.isJump, t.notDone].filter((x) => x).length === 1), 'm9 each step draws exactly one way');
  ok(v.steps[3].circleStyle.includes('border: 1px solid #1D4FA3') && v.steps[3].labelStyle.includes('underline') && (markup.match(/\{\{ st\.isJump \}\}/g) || []).length === 1, 'm9 a reachable step looks like a link');

  // markup: one menu, to the left of the page, old header links gone
  ok((markup.match(/aria-label="เมนูหลัก"/g) || []).length === 1 && markup.indexOf('aria-label="เมนูหลัก"') < markup.indexOf('<header ') && markup.indexOf('</header>') < markup.indexOf('<main '), 'm7 menu first, then the location bar, then the page');
  ok(V('list')[1].rootStyle.includes('background: linear-gradient(to right, #17305C 0, #17305C 248px, #F6F6F3 248px)') && V('login')[1].rootStyle.includes('background: #F6F6F3') && markup.includes('width: 248px; box-sizing: border-box; padding: 20px 14px 24px; background: #17305C'), 'm7 the band behind the menu matches the menu (no band on the login page)');
  ok(!html.includes('navItems') && !html.includes('navOn') && markup.includes('width: 248px') && props.$preview.width === 1440, 'm7 old links removed, frame is 1440 wide');
  ok(markup.includes('<main style="max-width: 1120px; margin: 0 auto; padding: 32px 24px 64px;'), 'm7 page column keeps its width');
};
