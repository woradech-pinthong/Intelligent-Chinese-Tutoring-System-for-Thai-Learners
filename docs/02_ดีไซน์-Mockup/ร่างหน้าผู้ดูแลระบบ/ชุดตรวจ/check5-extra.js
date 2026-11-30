module.exports = function (Component, ok, html) {
  const V = (st, extra) => { const c = new Component(Object.assign({ start: st }, extra || {})); return [c, c.renderVals()]; };
  const markup = html.slice(0, html.indexOf('<script type="text/x-dc"'));
  const starts = ['list', 'retire', 'step1', 'step3', 'step4', 'step5', 'result', 'resultedit', 'genfail', 'placement', 'plupload', 'plfileerror', 'plretire', 'plcheck', 'bank', 'banksearch'];
  let c, v;
  console.log('\n--- layout + wording fixes ---');

  // wording: banned words must not appear anywhere on screen (markup text or any rendered string)
  const banned = ['เจน', 'เติม', 'ข้อที่ถูก', 'คำตอบที่ถูก', 'คลังเนื้อหา', 'หลังบ้าน', 'แอดมิน', 'เสมือนจริง', 'ยังไม่ได้ใช้งาน', 'เครื่องหมายถูก', 'ไม่ ทำต่อ', 'ค่าที่เลือก', 'ใช้งาน', 'เอไอ', 'เอชเอสเค', 'ระวัง'];
  const logic = html.slice(html.indexOf('<script type="text/x-dc"'), html.indexOf('words: {')) + html.slice(html.indexOf('genSample'));
  const hitMarkup = banned.filter((w) => markup.includes(w));
  const hitLogic = banned.filter((w) => logic.includes(w));
  ok(hitMarkup.length === 0, 'w markup has no banned words: ' + hitMarkup.join(','));
  ok(hitLogic.length === 0, 'w logic has no banned words: ' + hitLogic.join(','));
  const walk = (x, out, seen) => { if (typeof x === 'string') out.push(x); else if (x && typeof x === 'object' && !seen.has(x)) { seen.add(x); for (const k in x) walk(x[k], out, seen); } };
  let hits = 0;
  for (const st of starts) { [c, v] = V(st); const out = []; walk(v, out, new Set()); for (const t of out) for (const w of banned) if (t.includes(w)) { hits++; if (hits < 6) console.log('w banned in', st, ':', t.slice(0, 80)); } }
  ok(hits === 0, 'w no banned words in rendered values');
  ok(!/>ดูข้อ</.test(markup) && (markup.match(/>ดูข้อสอบ</g) || []).length === 2 && markup.includes('{{ viewNewLabel }}') && markup.includes('{{ plViewNewLabel }}') && markup.split('{{ r.viewText }}').length === 3, 'w ดูข้อสอบ: 2 fixed, 4 follow the state');
  ok(markup.includes('>ระบบจัดการข้อสอบ<') && markup.includes('>ผู้ดูแลระบบ<'), 'w header names');
  ok(markup.includes('answer_index') && !markup.includes('เฉลย (ตัวเลือกที่ 1–4)'), 'w import form is JSON: the answer field is answer_index (v26)');

  // v26: sets are built from the word bank; only imported files may carry the "AI ร่าง" chip
  [c, v] = V('step5'); v.generate(); c.state.screen = 'generating'; v = c.renderVals(); console.log('gen:', v.genTitle, '|', v.genSub);
  ok(!v.genTitle.includes('AI') && v.genTitle.includes('คลังคำ'), 'generating text says word bank, not AI');
  [c, v] = V('result'); ok(!v.itemsAi && v.itemsTitle === 'ควิซท้ายหมวด 1 · ชุดที่ 3', 'no ai chip on a word-bank set + set name as title'); console.log('result head:', v.itemsTitle, '|', v.itemsSub, '|', v.backLabel);
  [c, v] = V('genfail'); console.log('fail:', v.failTitle, '|', v.failReason, '|', v.failKeepLabel, '|', v.failBackLabel);
  [c, v] = V('list'); v.groups[1].rows[0].view(); v = c.renderVals(); ok(!v.itemsAi, 'no ai chip on word-bank set detail');
  [c, v] = V('plcheck'); ok(!v.itemsAi, 'no ai chip on file check (checkbox instead)'); console.log('plcheck head:', v.itemsTitle, '|', v.itemsSub);
  [c, v] = V('plretire'); v.plRows[0].view(); v = c.renderVals(); ok(v.itemsAi && !v.itemsSub.includes('AI'), 'ai chip on placement detail, not in sub'); console.log('pl detail:', v.itemsTitle, '|', v.itemsSub);

  // list: merged empty groups, status chip, button order
  [c, v] = V('list');
  ok(v.groups.slice(3).every((g) => g.allEmpty && !g.someRows) && v.groups.slice(0, 3).every((g) => g.someRows && !g.allEmpty), 'l groups 3-5 merged, others detailed');
  console.log('l empty text:', v.groups[3].emptyText, '|', v.groups[3].types.map((t) => t.createLabel).join(' / '));
  console.log('l row:', v.groups[1].rows[0].name, '|', v.groups[1].rows[0].meta);
  c = new Component({ start: 'list', empty: true }); v = c.renderVals(); ok(v.groups.every((g) => g.allEmpty), 'l empty board all merged'); console.log('l empty g0:', v.groups[0].emptyText);
  v.groups[4].types[0].create(); v = c.renderVals(); ok(v.isWizard && v.isStep4 && v.nextName === 'ควิซท้ายหมวด 4 · ชุดที่ 1', 'l create from merged box');
  const rowStart = markup.indexOf('<sc-for list="{{ tp.rows }}"');
  const rowBlock = markup.slice(rowStart, markup.indexOf('{{ r.confirmActivate }}', rowStart));
  ok(rowBlock.indexOf('r.askActivate') < rowBlock.indexOf('r.askDelete') && rowBlock.indexOf('r.askDelete') < rowBlock.indexOf('r.view'), 'l button order: activate, delete, view');
  ok(!markup.includes('tp.status'), 'l status line removed');
  ok(!markup.includes('สร้างชุดแรก') && !markup.includes('นำเข้าชุดแรก'), 'l duplicate empty-state buttons removed');

  // confirm wording
  [c, v] = V('list'); let r = v.groups[1].rows[1]; ok(r.activateYes === 'เปลี่ยนชุดที่เปิด', 'c switch label');
  r = v.groups[0].rows[1]; ok(r.hasActivateNote && r.activateYesStyle.includes('#1D4FA3'), 'c prepost note separate, normal button'); console.log('c prepost:', r.activateText, '||', r.activateNote);
  [c, v] = V('step4'); v.toList(); v = c.renderVals(); ok(v.askYesLabel === 'ออกจากหน้านี้' && v.askNoLabel === 'อยู่หน้านี้ต่อ', 'c leave labels'); console.log('c ask:', v.askText, '[' + v.askYesLabel + '] [' + v.askNoLabel + ']');
  [c, v] = V('result'); v.items[0].remove(); v = c.renderVals(); v.regenerate(); v = c.renderVals(); ok(v.askYesLabel === 'สุ่มใหม่ทั้งชุด' && v.askNoLabel === 'ยกเลิก', 'c regen labels');

  // items: choices 2x2, short buttons, category chip only for mixed sets
  ok(markup.includes('grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px') && !markup.includes('minmax(150px'), 'i choices 2 columns');
  ok(/\n แก้\n|\nแก้\n/.test(markup) && markup.includes('\nสุ่มใหม่\n') && markup.includes('>ลบ</button>') && !markup.includes('แก้ข้อนี้') && !markup.includes('ลบข้อนี้') && !markup.includes('ข้อนี้ใหม่'), 'i short action labels');
  [c, v] = V('result'); ok(v.items.every((i) => !i.showCat), 'i no category chip for single-category set');
  [c, v] = V('list'); v.groups[0].rows[0].view(); v = c.renderVals(); ok(v.items.every((i) => i.showCat && /^หมวด [1-5]$/.test(i.catChip)), 'i category chip for mixed set');
  [c, v] = V('plcheck'); ok(v.items.every((i) => !i.showCat) && v.problems[1].text.includes('ไม่ได้ระบุเฉลย'), 'i placement items + problem wording');

  // category names on two lines, bank tabs
  [c, v] = V('step3'); console.log('n cards:', v.catCards.map((x) => x.name1 + ' / ' + x.name2).join(' | '));
  ok(v.catCards.every((x) => x.name1.endsWith(' &') && x.name2 && (x.name1 + ' ' + x.name2) === x.name), 'n step 3 names split at &');
  [c, v] = V('bank'); console.log('n tabs:', v.bankCats.map((x) => x.top + ' / ' + x.name1 + ' / ' + x.name2).join(' | '));
  ok(v.bankCats.every((x) => x.top && x.name1 && x.name2) && v.bankCats[0].style.includes('#1D4FA3') && markup.includes('repeat(5, minmax(0, 1fr))'), 'n bank tabs 5 columns two-line names');
  [c, v] = V('banksearch'); ok(v.searchWords.every((w) => /^หมวด [1-5]$/.test(w.catLabel)) && v.searchSub === 'พบ 2 คำ จาก 2 หมวด', 'n search chip short');

  // step wording, upload order
  [c, v] = V('step4'); ok(v.steps.length === 4 && v.steps[2].label === 'จำนวนข้อ' && v.steps[3].label === 'สรุปและสร้าง' && v.steps[2].num === 3, 's step labels');
  [c, v] = V('step1'); ok(v.typeGroups[1].title.endsWith('ข้อสอบจำลอง'), 's mock exam named once');
  const up = markup.slice(markup.indexOf('1 · ดาวน์โหลดแบบฟอร์ม'), markup.indexOf('2 · เลือกไฟล์ที่กรอกแล้ว'));
  ok(up.includes('รอบนี้รับเฉพาะข้ออ่าน') && (markup.match(/รอบนี้รับเฉพาะข้ออ่าน/g) || []).length === 1, 'u constraint moved into step 1');
  ok(markup.includes('max-width: 760px') && markup.includes('max-width: 640px'), 's control rows narrowed');
};
