module.exports = function (Component, ok, html) {
  const V = (st, extra) => { const c = new Component(Object.assign({ start: st }, extra || {})); return [c, c.renderVals()]; };
  const markup = html.slice(0, html.indexOf('<script type="text/x-dc"'));
  let c, v;
  console.log('\n--- decided fixes (usability review) ---');

  // 1) pre/post: learners stay on the set they started with
  [c, v] = V('list'); let r = v.groups[0].rows[1]; r.askActivate(); v = c.renderVals(); r = v.groups[0].rows[1];
  console.log('u1:', r.activateText, '||', r.activateNote, '[' + r.activateYes + ']');
  r.doActivate(); v = c.renderVals(); console.log('u1 old set row:', v.groups[0].rows[0].meta);
  ok(v.groups[0].rows[0].meta.includes('จะได้ชุดนี้ตอนหลังเรียน') && v.groups[0].rows[1].active, 'u1 old pre/post set stays for its learners');

  // 2+3) wording
  ok(markup.includes('>เปิดให้ผู้เรียน</button>') && markup.includes('\nเปิดอยู่\n') && markup.includes('HSK 1') && markup.includes('สร้างโดย AI'), 'u2 open wording + roman names on screen');
  ok(!/[฀-๿](HSK|AI)|(HSK|AI)[฀-๿]/.test(html.slice(0, html.indexOf('words: {'))), 'u3 spaces around roman words');

  // 4) undo
  [c, v] = V('result'); const first = v.items.map((i) => i.hanzi).join('');
  v.items[2].remove(); v = c.renderVals(); ok(v.undoOpen && v.items.length === 9, 'u4 remove shows undo'); console.log('u4:', v.undoText);
  v.undoDo(); v = c.renderVals(); ok(!v.undoOpen && v.items.length === 10 && v.items.map((i) => i.hanzi).join('') === first, 'u4 undo restores the item');
  const h3 = v.items[3].hanzi; v.items[3].regen(); v = c.renderVals(); ok(v.undoOpen && v.items[3].hanzi !== h3, 'u4 regen shows undo'); console.log('u4:', v.undoText);
  v.undoDo(); v = c.renderVals(); ok(v.items[3].hanzi === h3, 'u4 undo brings the old item back');
  v.items[0].remove(); v = c.renderVals(); v.undoClose(); v = c.renderVals(); ok(!v.undoOpen && v.items.length === 9, 'u4 close keeps the change');
  [c, v] = V('plcheck'); v.items[4].remove(); v = c.renderVals(); ok(v.undoOpen && v.items.length === 12, 'u4 file check undo offered'); v.undoDo(); v = c.renderVals(); ok(v.items.length === 13, 'u4 file check undo');
  [c, v] = V('bankresult'); const w = v.genRows.find((x) => x.showActions); w.remove(); v = c.renderVals(); ok(v.undoOpen && v.genRows.length === 9, 'u4 word undo offered'); console.log('u4:', v.undoText); v.undoDo(); v = c.renderVals(); ok(v.genRows.length === 10, 'u4 word undo');
  [c, v] = V('list'); v.groups[0].rows[1].view(); v = c.renderVals(); v.items[1].remove(); v = c.renderVals(); ok(v.undoOpen && v.items.length === 24, 'u4 saved set undo offered'); v.undoDo(); v = c.renderVals(); ok(v.items.length === 25, 'u4 saved set undo');
  v.items[1].remove(); v = c.renderVals(); v.backFromItems(); v = c.renderVals(); ok(!v.undoOpen, 'u4 undo cleared on leaving');

  // 5) generating: count and cancel (timers held back to look at the in-between state)
  const realST = global.setTimeout; const q = []; global.setTimeout = (f) => { q.push(f); };
  [c, v] = V('step5'); v.generate(); v = c.renderVals(); ok(v.isGenerating && v.genHasCount && v.genCountText === 'ได้แล้ว 0 จาก 10 ข้อ', 'u5 starts at 0'); console.log('u5:', v.genTitle, '|', v.genCountText, '|', v.genBarStyle.slice(-10));
  q.shift()(); v = c.renderVals(); ok(v.genCountText === 'ได้แล้ว 4 จาก 10 ข้อ' && v.genBarStyle.endsWith('40%'), 'u5 progress 4/10');
  v.genCancel(); v = c.renderVals(); ok(v.isWizard && v.isStep5, 'u5 cancel returns to summary');
  while (q.length) q.shift()(); v = c.renderVals(); ok(v.isWizard && v.isStep5, 'u5 cancelled run never lands on the result page');
  [c, v] = V('bankform'); v.bankGenerate(); v = c.renderVals(); ok(v.isGenerating && v.genCountText === 'ได้แล้ว 0 จาก 10 คำ', 'u5 words count'); v.genCancel(); while (q.length) q.shift()(); v = c.renderVals(); ok(v.isBankForm, 'u5 words cancel');
  [c, v] = V('plupload'); v.plPick(); v = c.renderVals(); ok(v.isGenerating && !v.genHasCount, 'u5 file reading has no count'); while (q.length) q.shift()();
  global.setTimeout = realST;

  // 6) four steps, typed numbers, split preview
  [c, v] = V('step4'); v.fmtRows[0].setN({ target: { value: '25' } }); v = c.renderVals(); ok(v.total === 25, 'u6 type 25 directly');
  v.fmtRows[2].setN({ target: { value: '999' } }); v = c.renderVals(); ok(v.total === 70 && !v.overBank, 'u6 typed value clamped to the word count'); console.log('u6:', v.capText, '| total', v.total);
  v.fmtRows[0].setN({ target: { value: '' } }); v = c.renderVals(); v.fmtRows[2].setN({ target: { value: '0' } }); v = c.renderVals(); ok(v.total === 0 && v.hasNextHint && v.nextHint === 'ใส่จำนวนข้ออย่างน้อย 1 ข้อ', 'u6 hint when nothing to make');
  [c, v] = V('step1'); ok(v.hasNextHint && v.nextHint === 'เลือกชนิดชุดก่อน', 'u6 hint on step 1'); v.typeGroups[1].cards[0].pick(); v = c.renderVals(); ok(!v.hasNextHint, 'u6 hint gone');
  v.next(); v = c.renderVals(); v.mixRows[0].inc(); v = c.renderVals(); ok(v.nextHint === 'สัดส่วนต้องรวมได้ 100%' && v.hasNextHint, 'u6 hint for mix'); v.mixRows[0].dec(); v = c.renderVals();
  v.next(); v = c.renderVals(); console.log('u6 split:', v.splitLine); ok(v.isStep4 && v.splitLine.includes('หมวด 1 2 ข้อ'), 'u6 split preview in counts step');
  v.next(); v = c.renderVals(); console.log('u6 summary:', v.summaryRows[2].v); ok(v.summaryRows[2].v.includes('20% (2 ข้อ)'), 'u6 summary shows counts'); v.back(); v = c.renderVals(); v.back(); v = c.renderVals(); v.back(); v = c.renderVals(); ok(v.isStep1, 'u6 back walks 4 steps');

  // 7) save and open in one press
  [c, v] = V('result'); ok(!v.canSaveOpen && v.saveLabel === 'บันทึกเป็นชุดที่ 3', 'u7 no one-press open when a set is already open');
  [c, v] = V('step5'); c.setState({ cat: 3 }); v = c.renderVals(); v.generate(); v = c.renderVals(); ok(v.canSaveOpen && v.saveLabel === 'บันทึกไว้ก่อน', 'u7 first set of its kind offers save and open');
  v.saveOpen(); v = c.renderVals(); const g3 = v.groups.find((g) => g.title.startsWith('หมวด 3'));
  ok(v.isList && g3.rows[0].active && !v.canActivateNew && g3.rows[0].meta.includes('เปิดตั้งแต่ 30 พ.ย. 2569') && !g3.types[0].warn, 'u7 saved and open'); console.log('u7:', v.banner);
  [c, v] = V('step5'); c.setState({ cat: 4 }); v = c.renderVals(); v.generate(); v = c.renderVals(); v.save(); v = c.renderVals(); ok(v.canActivateNew && !v.groups[4].rows[0].active, 'u7 save only keeps it closed'); console.log('u7:', v.banner);
  [c, v] = V('plcheck'); while (v.items.some((i) => i.hasProblem)) { v.items.find((i) => i.hasProblem).remove(); v = c.renderVals(); }
  ok(v.plCanSaveOpen && v.plSaveLabel === 'บันทึกไว้ก่อน', 'u7 placement offers save and open'); v.plSaveOpen(); v = c.renderVals(); ok(v.plRows[0].active && !v.plCanActivateNew, 'u7 placement saved and open'); console.log('u7:', v.plBanner);

  // 10) overview
  [c, v] = V('list'); console.log('u10:', v.overview.map((o) => o.label + ' = ' + o.value).join(' | '));
  ok(v.overview.length === 5 && v.overview[0].value === 'ยังไม่เปิด' && v.overview[1].value === 'เปิดแล้ว 2 จาก 5 หมวด' && v.overview[2].value === 'เปิดแล้ว 1 จาก 5 หมวด' && v.overview[3].value === 'เปิดอยู่ · ชุดที่ 1' && v.overview[4].value === 'ยังไม่เปิด', 'u10 overview values');
  ok(!markup.includes('{{ tabs }}') && !markup.includes('isTab2') && !markup.includes('isStep2'), 'u12 level tabs and level step removed');

  // 16) no live editing of an open set
  [c, v] = V('step5'); c.setState({ cat: 5 }); v = c.renderVals(); v.generate(); v = c.renderVals(); v.saveOpen(); v = c.renderVals(); v.groups[5].rows[0].view(); v = c.renderVals();
  ok(v.items.every((i) => !i.showActions) && v.lockNote.startsWith('ชุดนี้เปิดให้ผู้เรียนอยู่'), 'u16 open set without takers is locked'); console.log('u16:', v.lockNote);

  // 9) help text for the AI on the import page
  ok(markup.includes('คำสั่งตัวอย่างสำหรับ AI') && markup.includes('[ใส่จำนวน]'), 'u9 example instruction present');
};
