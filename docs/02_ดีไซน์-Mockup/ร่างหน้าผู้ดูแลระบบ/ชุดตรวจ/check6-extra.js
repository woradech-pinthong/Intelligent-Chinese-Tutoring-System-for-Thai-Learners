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
  ok(markup.includes('>เปิดให้ผู้เรียน</button>') && markup.includes('\nเปิดอยู่\n') && markup.includes('HSK 1') && markup.includes('AI ร่าง'), 'u2 open wording + roman names on screen');
  ok(!/[฀-๿](HSK|AI)|(HSK|AI)[฀-๿]/.test(html.slice(0, html.indexOf('words: {'))), 'u3 spaces around roman words');

  // 4) undo
  [c, v] = V('result'); const first = v.items.map((i) => i.hanzi).join('');
  v.items[2].remove(); v = c.renderVals(); ok(v.undoOpen && v.items.length === 9, 'u4 remove shows undo'); console.log('u4:', v.undoText);
  v.undoDo(); v = c.renderVals(); ok(!v.undoOpen && v.items.length === 10 && v.items.map((i) => i.hanzi).join('') === first, 'u4 undo restores the item');
  const h3 = v.items[3].hanzi; v.items[3].regen(); v = c.renderVals(); ok(v.undoOpen && v.items[3].hanzi !== h3, 'u4 regen shows undo'); console.log('u4:', v.undoText);
  v.undoDo(); v = c.renderVals(); ok(v.items[3].hanzi === h3, 'u4 undo brings the old item back');
  v.items[0].remove(); v = c.renderVals(); v.undoClose(); v = c.renderVals(); ok(!v.undoOpen && v.items.length === 9, 'u4 close keeps the change');
  [c, v] = V('plcheck'); v.items[4].remove(); v = c.renderVals(); ok(v.undoOpen && v.items.length === 12, 'u4 file check undo offered'); v.undoDo(); v = c.renderVals(); ok(v.items.length === 13, 'u4 file check undo');
  [c, v] = V('result'); v.save(); v = c.renderVals(); v.viewNew(); v = c.renderVals(); v.items[1].remove(); v = c.renderVals(); ok(v.undoOpen && v.items.length === 9, 'u4 saved set undo offered'); v.undoDo(); v = c.renderVals(); ok(v.items.length === 10, 'u4 saved set undo');
  v.items[1].remove(); v = c.renderVals(); v.backFromItems(); v = c.renderVals(); ok(!v.undoOpen, 'u4 undo cleared on leaving');

  // 5) generating: count and cancel (timers held back to look at the in-between state)
  const realST = global.setTimeout; const q = []; global.setTimeout = (f) => { q.push(f); };
  [c, v] = V('step5'); v.generate(); v = c.renderVals(); ok(v.isGenerating && v.genHasCount && v.genCountText === 'ได้แล้ว 0 จาก 10 ข้อ', 'u5 starts at 0'); console.log('u5:', v.genTitle, '|', v.genCountText, '|', v.genBarStyle.slice(-10));
  q.shift()(); v = c.renderVals(); ok(v.genCountText === 'ได้แล้ว 4 จาก 10 ข้อ' && v.genBarStyle.endsWith('40%'), 'u5 progress 4/10');
  v.genCancel(); v = c.renderVals(); ok(v.isWizard && v.isStep5, 'u5 cancel returns to summary');
  while (q.length) q.shift()(); v = c.renderVals(); ok(v.isWizard && v.isStep5, 'u5 cancelled run never lands on the result page');
  [c, v] = V('plupload'); v.plPick(); v = c.renderVals(); ok(v.isGenerating && !v.genHasCount, 'u5 file reading has no count'); while (q.length) q.shift()();
  global.setTimeout = realST;

  // 6) four steps, typed numbers, split preview
  [c, v] = V('step4'); v.fmtRows[0].setN({ target: { value: '25' } }); v = c.renderVals(); ok(v.total === 31 && v.fmtRows[0].n === 25, 'u6 type 25 directly');
  v.fmtRows[2].setN({ target: { value: '999' } }); v = c.renderVals(); ok(v.total === 70 && !v.overBank, 'u6 typed value clamped to the word count'); console.log('u6:', v.capText, '| total', v.total);
  v.fmtRows.forEach((f, i) => { c.renderVals().fmtRows[i].setN({ target: { value: '' } }); }); v = c.renderVals(); ok(v.total === 0 && v.hasNextHint && v.nextHint === 'ควิซท้ายหมวดต้องมีอย่างน้อย 10 ข้อ', 'u6 hint when below the minimum (v26: quiz needs 10)');
  [c, v] = V('step1'); ok(v.hasNextHint && v.nextHint === 'เลือกชนิดชุดก่อน', 'u6 hint on step 1'); v.typeGroups[1].cards[0].pick(); v = c.renderVals(); ok(!v.hasNextHint, 'u6 hint gone');
  v.next(); v = c.renderVals(); ok(v.isStep3 && !v.nextDisabled && v.mixRows.length === 5 && v.mixRows[0].words === '70 คำในคลัง', 'u6 all-category kinds have nothing to pick in the category step');
  v.next(); v = c.renderVals(); console.log('u6 split:', v.splitLine); ok(v.isStep4 && v.splitLine === 'ดึงจากทุกหมวดเท่ากัน หมวดละ 4 ข้อ', 'u6 split preview in counts step'); v.fmtRows[0].inc(); v = c.renderVals(); ok(v.nextDisabled && v.nextHint === 'จำนวนข้อรวมต้องหารด้วย 5 ลงตัว', 'u6 uneven totals are stopped'); v.fmtRows[0].dec(); v = c.renderVals();
  v.next(); v = c.renderVals(); console.log('u6 summary:', v.summaryRows[2].v); ok(v.summaryRows[2].v === 'ทุกหมวด หมวดละ 4 ข้อ' && v.summaryRows[5].k === 'เวลาทำ' && v.summaryRows[5].v.startsWith('35 นาที'), 'u6 summary shows counts and time'); v.back(); v = c.renderVals(); v.back(); v = c.renderVals(); v.back(); v = c.renderVals(); ok(v.isStep1, 'u6 back walks 4 steps');

  // 7) save and open in one press
  [c, v] = V('result'); ok(!v.canSaveOpen && v.saveLabel === 'บันทึกเป็นชุดที่ 3' && !markup.includes('บันทึกและเปิดให้ผู้เรียน'), 'u7 saving never opens a set in the same press');
  [c, v] = V('step5'); c.setState({ cat: 3 }); v = c.renderVals(); v.generate(); v = c.renderVals(); ok(!v.canSaveOpen && v.saveLabel === 'บันทึกเป็นชุดที่ 1', 'u7 first set of its kind is also saved first');
  v.save(); v = c.renderVals(); const g3 = v.groups.find((g) => g.title.startsWith('หมวด 3'));
  ok(v.isList && !g3.rows[0].active && !g3.rows[0].needReview && g3.rows[0].canOpen && v.canActivateNew && v.viewNewLabel === 'ดูข้อสอบ' && g3.types[0].warn, 'u7 saved word-bank set is not open yet but can be opened without approval (v26)'); console.log('u7:', v.banner);
  v.viewNew(); v = c.renderVals(); ok(!v.canApprove && v.lockNote.startsWith('ชุดนี้ยังไม่เคยเปิดให้ผู้เรียน') && v.itemsSub.includes('ยังไม่เคยเปิด'), 'u7 the saved-set page has no approval step'); v.backFromItems(); v = c.renderVals(); v.activateNew(); v = c.renderVals(); v.groups[3].rows[0].doActivate(); v = c.renderVals(); ok(v.isList && v.groups[3].rows[0].active, 'u7 saved set opened directly'); console.log('u7:', v.groups[3].rows[0].meta);
  [c, v] = V('plcheck'); while (v.items.some((i) => i.hasProblem)) { v.items.find((i) => i.hasProblem).remove(); v = c.renderVals(); }
  ok(!v.plCanSaveOpen && v.plSaveLabel === 'บันทึกเป็นชุดที่ 1', 'u7 placement is saved first'); v.plSave(); v = c.renderVals(); ok(!v.plRows[0].active && v.plRows[0].needReview && !v.plCanActivateNew, 'u7 placement waits for review'); console.log('u7:', v.plBanner); v.plViewNew(); v = c.renderVals(); v.askApprove(); v = c.renderVals(); v.askYes(); v = c.renderVals(); ok(v.isList && v.plRows[0].canOpen && v.plCanActivateNew, 'u7 placement approved'); v.plActivateNew(); v = c.renderVals(); v.plRows[0].doActivate(); v = c.renderVals(); ok(v.plRows[0].active, 'u7 placement opened after approval');

  // 10) overview
  [c, v] = V('list'); console.log('u10:', v.overview.map((o) => o.label + ' = ' + o.value).join(' | '));
  ok(v.overview.length === 5 && v.overview[0].value === 'ยังไม่เปิด' && v.overview[1].value === 'เปิดแล้ว 2 จาก 5 หมวด' && v.overview[2].value === 'เปิดแล้ว 1 จาก 5 หมวด' && v.overview[3].value === 'เปิดอยู่ · ชุดที่ 1' && v.overview[4].value === 'ยังไม่เปิด', 'u10 overview values');
  ok(!markup.includes('{{ tabs }}') && !markup.includes('isTab2') && !markup.includes('isStep2'), 'u12 level tabs and level step removed');

  // 16) no live editing of an open set
  [c, v] = V('step5'); c.setState({ cat: 5 }); v = c.renderVals(); v.generate(); v = c.renderVals(); v.save(); v = c.renderVals(); v.activateNew(); v = c.renderVals(); v.groups[5].rows[0].doActivate(); v = c.renderVals(); v.groups[5].rows[0].view(); v = c.renderVals();
  ok(v.items.every((i) => !i.showActions) && v.lockNote.startsWith('ชุดนี้เปิดให้ผู้เรียนอยู่') && !v.canApprove, 'u16 open set without takers is locked'); console.log('u16:', v.lockNote); v.backFromItems(); v = c.renderVals(); v.groups[5].rows[0].askClose(); v = c.renderVals(); v.groups[5].rows[0].doClose(); v = c.renderVals(); v.groups[5].rows[0].view(); v = c.renderVals(); ok(v.items.every((i) => !i.showActions) && v.lockNote.startsWith('ชุดนี้เคยเปิดให้ผู้เรียนแล้ว'), 'u16 a set opened once stays locked after closing'); console.log('u16:', v.lockNote);

  // 9) help text for the AI on the import page (v26: JSON, 25 items)
  ok(markup.includes('คำสั่งตัวอย่างสำหรับ AI') && markup.includes('จำนวน 25 ข้อ') && markup.includes('ตอบเป็น JSON'), 'u9 example instruction present');
};
