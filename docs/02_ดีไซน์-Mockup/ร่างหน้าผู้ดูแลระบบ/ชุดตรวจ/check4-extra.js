module.exports = function (Component, ok, html) {
  const V = (st) => { const c = new Component({ start: st }); return [c, c.renderVals()]; };
  let c, v;
  console.log('\n--- developer fixes ---');
  // 1) regen confirm
  [c, v] = V('result'); v.regenerate(); v = c.renderVals(); ok(!v.askOpen && v.isItemsView, 'd1 clean regen: no ask');
  const before = v.items.map((i) => i.hanzi).join('');
  v.items[0].remove(); v = c.renderVals(); v.regenerate(); v = c.renderVals();
  ok(v.askOpen && v.items.length === 9, 'd1 dirty regen asks'); console.log('d1:', v.askText, '[' + v.askYesLabel + ']');
  v.askNo(); v = c.renderVals(); ok(!v.askOpen && v.items.length === 9, 'd1 cancel keeps work');
  v.regenerate(); v = c.renderVals(); v.askYes(); v = c.renderVals(); ok(!v.askOpen && v.items.length === 10, 'd1 confirm regenerates');
  // 2) leave confirms
  v.items[1].remove(); v = c.renderVals(); v.backFromItems(); v = c.renderVals(); ok(v.askOpen && v.isItemsView, 'd2 back from dirty result asks'); v.askYes(); v = c.renderVals(); ok(v.isWizard && v.isStep5 && !v.askOpen, 'd2 confirm back');
  v.toList(); v = c.renderVals(); ok(v.askOpen && v.isWizard, 'd2 leave wizard asks'); console.log('d2:', v.askText); v.askYes(); v = c.renderVals(); ok(v.isList && !v.askOpen, 'd2 leave wizard');
  v.startNew(); v = c.renderVals(); v.toList(); v = c.renderVals(); ok(v.isList, 'd2 untouched wizard leaves directly');
  [c, v] = V('plcheck'); v.backFromItems(); v = c.renderVals(); ok(v.isPlUpload, 'd2 clean plcheck back direct');
  [c, v] = V('plcheck'); v.items[0].remove(); v = c.renderVals(); v.backFromItems(); v = c.renderVals(); ok(v.askOpen && v.isItemsView, 'd2 dirty plcheck asks'); v.askYes(); v = c.renderVals(); ok(v.isPlUpload, 'd2 plcheck leave');
  [c, v] = V('bankresult'); v.bankBackToForm(); v = c.renderVals(); ok(v.isBankForm, 'd2 clean bank back');
  [c, v] = V('bankresult'); v.genRows.find((r) => r.showActions).remove(); v = c.renderVals(); v.bankBackToForm(); v = c.renderVals(); ok(v.askOpen && v.isBankResult, 'd2 dirty bank asks'); v.askYes(); v = c.renderVals(); ok(v.isBankForm, 'd2 bank leave');
  // 3) exact split
  const comp = new Component({ start: 'list' });
  let badSplit = 0;
  for (const seed of [1, 7, 42, 999]) for (const [n, mix, want] of [[10, { 1: 20, 2: 20, 3: 20, 4: 20, 5: 20 }, '2,2,2,2,2'], [25, { 1: 20, 2: 20, 3: 20, 4: 20, 5: 20 }, '5,5,5,5,5'], [10, { 1: 50, 2: 30, 3: 20, 4: 0, 5: 0 }, '5,3,2,0,0'], [7, { 1: 40, 2: 30, 3: 30, 4: 0, 5: 0 }, '3,2,2,0,0']]) {
    const its = comp.genItems({ type: 'prepost', mix: mix, counts: { listen: n, dialog: 0, picture: 0 } }, seed);
    const got = [1, 2, 3, 4, 5].map((k) => its.filter((i) => i.cat === k).length).join(',');
    if (got !== want) { badSplit++; console.log('d3 bad', n, got, want); }
    if (new Set(its.map((i) => i.hanzi)).size !== its.length) { badSplit++; console.log('d3 dup word'); }
  }
  ok(badSplit === 0, 'd3 category split exact');
  [c, v] = V('step1'); v.typeGroups[1].cards[0].pick(); v = c.renderVals(); v.next(); v = c.renderVals(); v.next(); v = c.renderVals(); v.next(); v = c.renderVals(); v.next(); v = c.renderVals(); v.generate(); v = c.renderVals();
  console.log('d3 sub:', v.itemsSub.slice(0, 110)); ok(v.itemsSub.includes('หมวด 1 2 ข้อ') && v.itemsSub.includes('หมวด 5 2 ข้อ'), 'd3 result shows per-category counts');
  // 4) cap
  [c, v] = V('step4'); c.setState({ cat: 4, counts: { listen: 49, dialog: 0, picture: 0 } }); v = c.renderVals(); console.log('d4:', v.capText);
  v.fmtRows[0].inc(); v = c.renderVals(); ok(v.total === 50 && !v.overBank, 'd4 reach cap'); v.fmtRows[0].inc(); v = c.renderVals(); v.fmtRows[2].inc(); v = c.renderVals(); ok(v.total === 50, 'd4 cannot exceed cap');
  c.setState({ cat: 4, counts: { listen: 60, dialog: 0, picture: 0 } }); v = c.renderVals(); ok(v.overBank && v.nextDisabled, 'd4 over cap blocks next'); console.log('d4 over:', v.overText);
  // 5) edit saved set only when no takers
  [c, v] = V('list'); v.groups[1].rows[0].view(); v = c.renderVals(); ok(v.items.every((i) => !i.showActions) && v.hasLockNote && v.lockNote.includes('14 คน'), 'd5 set with takers locked'); console.log('d5 lock:', v.lockNote);
  v.backFromItems(); v = c.renderVals(); v.groups[0].rows.find((r) => r.name === 'ชุดที่ 2').view(); v = c.renderVals();
  ok(v.items.length === 25 && v.items.every((i) => i.showActions && i.canRegen), 'd5 set without takers editable'); console.log('d5 open:', v.lockNote);
  v.items[0].startEdit(); v = c.renderVals(); let e = v.items.find((i) => i.isEditing); e.draftChoices[0].onEdit({ target: { value: 'คำทดสอบ' } }); v = c.renderVals(); e = v.items.find((i) => i.isEditing); e.saveEdit(); v = c.renderVals();
  ok(v.items[0].edited && v.items[0].choices[0].text === 'คำทดสอบ', 'd5 edit saved into set');
  const h1 = v.items[1].hanzi; v.items[1].regen(); v = c.renderVals(); ok(v.items[1].hanzi !== h1, 'd5 regen one item');
  v.items[2].remove(); v = c.renderVals(); ok(v.items.length === 24, 'd5 remove item'); v.backFromItems(); v = c.renderVals();
  const r2 = v.groups[0].rows.find((r) => r.name === 'ชุดที่ 2'); ok(r2.meta.includes('24 ข้อ'), 'd5 list count updated'); console.log('d5 row:', r2.meta);
  r2.view(); v = c.renderVals(); ok(v.items.length === 24 && v.items[0].choices[0].text === 'คำทดสอบ', 'd5 edits persist');
  // placement: editable when no takers, locked otherwise
  [c, v] = V('plretire'); v.plRows[1].view(); v = c.renderVals(); ok(v.items.every((i) => !i.showActions) && v.lockNote.includes('7 คน'), 'd5 placement with takers locked');
  [c, v] = V('plcheck'); while (v.items.some((i) => i.hasProblem)) { v.items.find((i) => i.hasProblem).remove(); v = c.renderVals(); } v.plSave(); v = c.renderVals(); v.plRows[0].view(); v = c.renderVals();
  ok(v.items.every((i) => i.showActions && !i.canRegen), 'd5 new placement editable'); const pn = v.items.length; v.items[0].remove(); v = c.renderVals(); ok(v.items.length === pn - 1, 'd5 placement remove item');
  // 6) dates
  [c, v] = V('list'); console.log('d6:', v.groups[1].rows[0].meta);
  ok(v.groups[1].rows[0].meta.includes('เปิดตั้งแต่ 12 พ.ย. 2569') && v.groups[1].rows[0].meta.includes('สร้าง 10 พ.ย. 2569'), 'd6 dates shown');
  v.groups[1].rows[1].askActivate(); v = c.renderVals(); v.groups[1].rows[1].doActivate(); v = c.renderVals(); ok(v.groups[1].types[0].activeNo === 2 && v.groups[1].rows[1].meta.includes('เปิดตั้งแต่ 30 พ.ย. 2569'), 'd6 activation date set');
  [c, v] = V('plretire'); console.log('d6 pl:', v.plRows[1].meta); ok(v.plRows[1].meta.includes('เปิดตั้งแต่ 25 พ.ย. 2569'), 'd6 placement dates');
  // 8) duplicates in file
  [c, v] = V('plcheck'); console.log('d8:', v.itemsTitle, '|', v.problems.map((p) => p.text).join(' ; '));
  ok(v.items.length === 13 && v.problems.length === 3 && v.problems[2].text.includes('โจทย์ซ้ำกับข้อ 2') && v.plSaveDisabled, 'd8 duplicate question flagged');
  v.items[0].startEdit(); v = c.renderVals(); e = v.items.find((i) => i.isEditing); e.draftChoices[1].onEdit({ target: { value: 'โรงเรียน' } }); v = c.renderVals(); e = v.items.find((i) => i.isEditing); ok(e.draftInvalid, 'd8 duplicate choice blocked in edit'); console.log('d8 edit:', e.draftMsg);
  const comp2 = new Component({ start: 'list' }); ok(comp2.plProblem({ q: 'x', choices: ['ก', 'ก', 'ข', 'ค'], correct: 0 }).includes('มีตัวเลือกซ้ำกัน'), 'd8 duplicate choices in file flagged');
  ok(comp2.plRetireSets().every((x) => x.items.length === 10), 'd8 sample retire sets still 10 items');
  // 10) hanzi validation
  [c, v] = V('bankresult'); let w = v.genRows.find((r) => r.showActions); w.startEdit(); v = c.renderVals(); w = v.genRows.find((r) => r.isEditing); w.setH({ target: { value: 'กาแฟ' } }); v = c.renderVals(); w = v.genRows.find((r) => r.isEditing);
  ok(w.dInvalid && w.dMsg.includes('อักษรจีน'), 'd10 thai in hanzi blocked'); console.log('d10:', w.dMsg); w.setH({ target: { value: '咖啡' } }); v = c.renderVals(); w = v.genRows.find((r) => r.isEditing); ok(!w.dInvalid, 'd10 hanzi ok');
};
