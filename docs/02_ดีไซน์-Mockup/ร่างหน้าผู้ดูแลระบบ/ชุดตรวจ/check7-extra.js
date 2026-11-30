module.exports = function (Component, ok, html) {
  const V = (st, extra) => { const c = new Component(Object.assign({ start: st }, extra || {})); return [c, c.renderVals()]; };
  const markup = html.slice(0, html.indexOf('<script type="text/x-dc"'));
  let c, v;
  console.log('\n--- six postponed items ---');

  // 5) one page: placement is the first group of the set list, two menus
  [c, v] = V('placement'); ok(v.isList && v.navItems.length === 2 && v.navItems[0].label === 'ชุดข้อสอบ' && v.navItems[0].current === 'page', 'p5 placement start lands on the set list, 2 menus');
  ok(v.plWarn && v.plWarnText === 'ยังไม่มีชุด ผู้เรียนจึงยังไม่เห็นแบบทดสอบวัดระดับ' && v.overview[0].label === 'แบบทดสอบวัดระดับ', 'p5 placement group warns when empty');
  ok(!markup.includes('isPlList') && markup.indexOf('{{ plWarnText }}') < markup.indexOf('<sc-for list="{{ groups }}"'), 'p5 placement group sits above the category groups');
  v.plStart(); v = c.renderVals(); ok(v.isPlUpload && v.navItems[0].current === 'page', 'p5 import opens from the list'); v.plPick(); v = c.renderVals();
  while (v.items.some((i) => i.hasProblem)) { v.items.find((i) => i.hasProblem).remove(); v = c.renderVals(); }
  v.plSave(); v = c.renderVals(); ok(v.isList && v.plRows.length === 1 && v.hasPlBanner && v.plWarn && v.plWarnText.startsWith('ยังไม่ได้เปิดชุดไหน'), 'p5 saved placement set shows on the list page');
  v.plViewNew(); v = c.renderVals(); ok(v.isItemsView && v.itemsTitle === 'แบบทดสอบวัดระดับ · ชุดที่ 1', 'p6 banner opens the new placement set'); v.backFromItems(); v = c.renderVals(); ok(v.isList, 'p5 back to the list');
  v.groups[1].rows[0].view(); v = c.renderVals(); ok(v.isItemsView && v.itemsTitle === 'ควิซท้ายหมวด 1 · ชุดที่ 1', 'p5 set detail still opens after a placement flow'); v.backFromItems(); v = c.renderVals();
  v.startNew(); v = c.renderVals(); ok(v.isWizard, 'p5 wizard opens after a placement flow');
  [c, v] = V('plretire'); ok(v.isList && v.plRows[0].confirmRetire && v.groups.length === 6 && !v.plWarn, 'p5 retire board is the list page');
  [c, v] = V('bank'); v.navItems[0].pick(); v = c.renderVals(); ok(v.isList, 'p5 menu returns to the list');

  // 1) several categories in one go
  [c, v] = V('step1'); v.typeGroups[0].cards[0].pick(); v = c.renderVals(); v.next(); v = c.renderVals();
  ok(v.catPickedText === 'เลือกแล้ว 0 หมวด' && v.nextDisabled, 'p1 nothing picked'); console.log('p1:', v.catPickMissingLabel);
  v.catPickMissing(); v = c.renderVals(); ok(v.catCards.filter((x) => x.pressed).length === 3 && v.catPickedText === 'เลือกแล้ว 3 หมวด', 'p1 picks the 3 categories without an open quiz');
  v.catCards[0].pick(); v = c.renderVals(); ok(v.catCards.filter((x) => x.pressed).length === 4, 'p1 toggle adds'); v.catCards[0].pick(); v = c.renderVals(); ok(v.catCards.filter((x) => x.pressed).length === 3, 'p1 toggle removes');
  v.next(); v = c.renderVals(); console.log('p1 cap:', v.capText); ok(v.capText.includes('50 ข้อ') && v.capText.includes('น้อยที่สุด'), 'p1 cap follows the smallest category');
  v.next(); v = c.renderVals(); console.log('p1 summary:', v.summaryRows[2].v, '|', v.saveAsText); ok(v.saveAsText === 'ควิซท้ายหมวด 3 · ชุดที่ 1 และอีก 2 หมวด', 'p1 summary names the batch');
  v.startGen(); v = c.renderVals(); ok(v.isResult && v.batchOn && v.itemsTitle === 'ควิซท้ายหมวด 3 · ชุดที่ 1' && v.itemsSub.startsWith('ชุดที่ 1 จาก 3 ในรอบนี้'), 'p1 first of three'); console.log('p1:', v.itemsSub);
  v.saveOpen(); v = c.renderVals(); ok(v.isResult && v.itemsTitle === 'ควิซท้ายหมวด 4 · ชุดที่ 1' && v.itemsSub.startsWith('ชุดที่ 2 จาก 3'), 'p1 saving moves to the next category');
  v.batchSkip(); v = c.renderVals(); ok(v.isResult && v.itemsTitle === 'ควิซท้ายหมวด 5 · ชุดที่ 1', 'p1 skip moves on without saving');
  v.save(); v = c.renderVals(); console.log('p1 done:', v.banner);
  ok(v.isList && v.banner === 'บันทึกครบ 2 ชุด เปิดให้ผู้เรียนแล้ว 1 ชุด' && !v.batchOn && !v.hasNewId, 'p1 batch ends on the list with a summary');
  ok(v.groups[3].rows.length === 1 && v.groups[3].rows[0].active && v.groups[4].rows.length === 0 && v.groups[5].rows.length === 1 && !v.groups[5].rows[0].active, 'p1 sets landed in the right categories');
  // leaving mid-batch keeps only what is left
  [c, v] = V('step3'); v.catCards[2].pick(); v = c.renderVals(); v.catCards[3].pick(); v = c.renderVals(); v.next(); v = c.renderVals(); v.next(); v = c.renderVals(); v.startGen(); v = c.renderVals(); v.save(); v = c.renderVals();
  ok(v.itemsTitle === 'ควิซท้ายหมวด 4 · ชุดที่ 1', 'p1 second in batch'); v.backFromItems(); v = c.renderVals(); ok(v.isWizard && v.isStep5 && v.summaryRows[2].v.startsWith('หมวด 4 ·') && !v.batchOn, 'p1 going back keeps only the remaining category');
  // single category still behaves as before
  [c, v] = V('step5'); v.startGen(); v = c.renderVals(); ok(v.isResult && !v.batchOn, 'p1 single category is not a batch');

  // 2) note on a set
  [c, v] = V('result'); ok(v.canNote, 'p2 note field on the result page'); v.setNote({ target: { value: '  ฉบับแก้คำผิด ' } }); v = c.renderVals(); v.save(); v = c.renderVals();
  const nr = v.groups[1].rows.find((r) => r.name === 'ชุดที่ 3'); ok(nr.hasNote && nr.note === 'ฉบับแก้คำผิด', 'p2 note saved and shown on the row'); nr.view(); v = c.renderVals(); console.log('p2 detail:', v.itemsSub); ok(v.itemsSub.startsWith('ฉบับแก้คำผิด · ') && !v.canNote, 'p2 note on the detail page');
  [c, v] = V('list'); ok(v.groups[1].rows[1].note === 'ชุดสำรอง' && !v.groups[1].rows[0].hasNote, 'p2 sample note');
  [c, v] = V('step5'); v.generate(); v = c.renderVals(); ok(v.noteDraft === '', 'p2 note starts empty');

  // 4) word bank as a table
  [c, v] = V('bank'); ok(v.bankRows.length === 25 && v.bankShownText === 'แสดง 25 จาก 70 คำ' && v.bankHasMore, 'p4 first 25 rows');
  v.bankMore(); v = c.renderVals(); ok(v.bankRows.length === 50, 'p4 show more'); v.bankMore(); v = c.renderVals(); ok(v.bankRows.length === 70 && !v.bankHasMore, 'p4 all rows');
  const firstRaw = v.bankRows[0].h; v.sortP(); v = c.renderVals(); const ps = v.bankRows.map((r) => c.norm(r.p)); ok(ps.every((x, i) => i === 0 || ps[i - 1].localeCompare(x) <= 0) && v.sortPLabel === 'พินอิน ▲', 'p4 sort by pinyin'); console.log('p4 pinyin order:', v.bankRows.slice(0, 5).map((r) => r.p).join(', '));
  v.sortM(); v = c.renderVals(); ok(v.sortMLabel === 'ความหมาย ▲' && v.sortPLabel === 'พินอิน', 'p4 sort by meaning'); v.sortM(); v = c.renderVals(); ok(v.bankRows[0].h === firstRaw, 'p4 sort off restores the order');
  v.bankCats[2].pick(); v = c.renderVals(); ok(v.bankRows.length === 25 && v.bankShownText === 'แสดง 25 จาก 63 คำ', 'p4 switching category resets paging');
  [c, v] = V('banksearch'); ok(v.searchRows.length === 3 && v.searchRows.every((r) => r.hasCat) && v.searchRows[1].isAi, 'p4 search results as rows'); console.log('p4 search:', v.searchRows.map((r) => r.h + ' ' + r.catLabel).join(' | '));
  [c, v] = V('bankresult'); v.bankSave(); v = c.renderVals(); ok(v.bankRows.slice(0, 4).every((r) => r.isNew && r.isAi && r.rowStyle.includes('#F3FAF6')), 'p4 new words first and highlighted');
  ok(!markup.includes('minmax(170px') && (markup.match(/role="table"/g) || []).length === 2 && !/<tbody>\s*<sc-for/.test(markup), 'p4 two div tables, no loops inside a real table body');

  // 3) chip colours
  const colours = new Set((markup.match(/border-radius: 999px; font-size: 1[34]px; font-weight: 600; background: #[0-9A-F]{6}; color: #[0-9A-F]{6}/g) || []).map((x) => x.slice(-36)));
  console.log('p3 chip colour pairs in markup:', [...colours].join(' ; '));
  ok(!markup.includes('#E3F2F4') && !markup.includes('#EDE9F7') && !markup.includes('#E6F3EC; color: #1E5B38">ใหม่'), 'p3 old chip colours gone');
  [c, v] = V('step4'); ok(v.fmtRows[0].skillStyle === v.fmtRows[2].skillStyle && v.fmtRows[0].skillStyle.includes('border: 1px solid #C9C9C2'), 'p3 skill chips share the information style');

  // 6) problem filter
  [c, v] = V('plcheck'); ok(v.items.length === 13 && v.plOnlyBadLabel === 'แสดงเฉพาะข้อที่ต้องแก้', 'p6 all items by default'); v.plToggleOnlyBad(); v = c.renderVals();
  ok(v.items.length === 3 && v.items.every((i) => i.hasProblem) && v.plOnlyBadLabel === 'แสดงทุกข้อ' && v.items.map((i) => i.no).join(',') === '10,11,13', 'p6 only the 3 problem items, numbers kept');
  v.items[0].remove(); v = c.renderVals(); v.items[0].remove(); v = c.renderVals(); v.items[0].remove(); v = c.renderVals(); ok(v.items.length === 10 && !v.hasProblems && !v.plSaveDisabled, 'p6 filter lets go once nothing is wrong');
  [c, v] = V('result'); v.save(); v = c.renderVals(); ok(v.hasNewId, 'p6 banner offers the new set'); v.viewNew(); v = c.renderVals(); ok(v.isItemsView && v.itemsTitle === 'ควิซท้ายหมวด 1 · ชุดที่ 3', 'p6 banner opens the new set');
};
