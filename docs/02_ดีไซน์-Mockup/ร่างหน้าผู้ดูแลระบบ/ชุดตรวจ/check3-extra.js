module.exports = function (Component, ok, html) {
  const V = (st) => { const c = new Component({ start: st }); return [c, c.renderVals()]; };
  let c, v;
  console.log('\n--- 11 fixes ---');

  // 1) no leftover team note
  [c, v] = V('step1');
  const allDesc = v.typeGroups.flatMap((g) => g.cards.map((x) => x.desc)).join(' | ');
  ok(!allDesc.includes('[') && !allDesc.includes('รอทีม'), '1 no bracket note in step 1'); console.log('1 practice desc:', v.typeGroups[0].cards[1].desc);

  // 2) defaults only listening; notes on picture/dialog; sample sets have no picture items
  [c, v] = V('step4');
  ok(v.fmtRows.length === 5 && v.fmtRows.map((f) => f.n).join(',') === '4,4,0,2,0' && v.total === 10 && v.listenN === 4 && v.readN === 6, '2 default counts follow the quiz default 4/4/0/2');
  ok(v.fmtRows.slice(0, 4).every((f) => !f.hasNote && !f.off) && v.fmtRows[4].off && v.fmtRows[4].hasNote, '2 only the picture format is unavailable, with a note'); console.log('2 note:', v.fmtRows[4].label, '|', v.fmtRows[4].note);
  [c, v] = V('result');
  ok(v.items.length === 10 && v.items.map((i) => i.fmt).join(',') === 'listen,listen,listen,listen,readm,readm,readm,readm,tf,tf', '2 result follows the default mix of formats');
  [c, v] = V('list');
  for (const g of v.groups) for (const r of g.rows) { r.view(); const d = c.renderVals(); ok(d.items.every((i) => ['listen', 'readm', 'mhanzi', 'tf'].indexOf(i.fmt) >= 0), '2 sample set ' + r.title + ' uses only available formats'); d.backFromItems(); }
  console.log('2 row meta:', v.groups[1].rows[0].meta);

  // 3) markup: delete button only for inactive rows (both lists)
  const delBtns = html.match(/<sc-if value="\{\{ r\.showDel \}\}"[^>]*>\s*<button type="button" onClick="\{\{ r\.askDelete \}\}"/g) || [];
  ok(delBtns.length === 2, '3 delete/retire wrapped in a condition in both lists (' + delBtns.length + ')');
  ok(!/cantDelete|cantText/.test(html), '3 no can\'t-delete box left');

  // 4) sketch notes unified
  const notes = (html.match(/>หมายเหตุหน้าร่าง</g) || []).length;
  const loose = html.slice(0, html.indexOf('<script type="text/x-dc"')).match(/ในหน้าร่าง|หน้าร่างนี้/g) || [];
  const looseJs = (html.match(/'[^']*(ในหน้าร่าง|หน้าร่างนี้)[^']*'/g) || []);
  ok(notes === 4, '4 four note boxes left after the word-generation screens went (' + notes + ')'); ok(loose.length === 0 && looseJs.length === 0, '4 no loose sketch text ' + loose.concat(looseJs).join(','));

  // 5/6) types inside groups, warnings, create per type
  [c, v] = V('list');
  const show = (g) => g.title.slice(0, 12) + ': ' + g.types.map((t) => t.label + '[' + t.rows.map((r) => r.name + (r.active ? '*' : '')).join(',') + ']' + (t.status ? ' ' + t.status : '') + (t.warn ? ' !' + t.warnText + (t.canCreate ? ' +' + t.createLabel : '') : '')).join(' / ');
  v.groups.forEach((g) => console.log('5 ' + show(g)));
  const G = (p) => v.groups.find((g) => g.title.startsWith(p));
  ok(G('หมวด 1').types[0].rows.length === 2 && G('หมวด 1').types[0].activeNo === 1 && !G('หมวด 1').types[0].warn, '5 cat1 quiz block');
  ok(G('หมวด 2').types[1].warn && G('หมวด 2').types[1].canCreate, '6 cat2 practice missing flagged');
  ok(G('ทุกหมวด').types[1].warn && G('ทุกหมวด').types[1].warnText === 'ยังไม่มีชุด ผู้เรียนจึงยังไม่เห็นข้อสอบจำลอง', '6 mock missing flagged');
  ok(G('หมวด 3').types.every((t) => t.warn && t.canCreate), '6 cat3 both flagged');
  G('หมวด 2').types[1].create(); v = c.renderVals();
  ok(v.isWizard && v.isStep4 && v.nextName === 'ชุดฝึกในหมวด 2 · ชุดที่ 1', '6 create from type -> step 4 preset'); console.log('6 create ->', v.nextName, v.summaryRows.map((r) => r.v).join(' | '));
  [c, v] = V('list'); v.groups[0].types[1].create(); v = c.renderVals(); ok(v.isStep4 && v.nextName === 'ข้อสอบจำลอง · ชุดที่ 1', '6 create mock');
  // new set with no active -> warn without create
  [c, v] = V('step5'); v = c.renderVals(); c.setState({ cat: 3 }); v = c.renderVals(); v.generate(); v = c.renderVals(); v.save(); v = c.renderVals();
  const g3 = v.groups.find((g) => g.title.startsWith('หมวด 3'));
  ok(g3.types[0].rows.length === 1 && g3.types[0].warn && !g3.types[0].canCreate, '6 saved but not active -> warn, no create'); console.log('6 after save cat3:', g3.types[0].warnText);
  // empty board
  c = new Component({ start: 'list', empty: true }); v = c.renderVals(); ok(v.showEmptyAll && v.groups.every((g) => g.types.every((t) => t.warn && t.canCreate)), '6 empty board all flagged');

  // 7) choices: first meaning only, 4 distinct
  let bad = 0, n = 0;
  for (const seed of [1, 7, 42, 999, 31337]) for (const cfg of [{ type: 'quiz', cat: 1 }, { type: 'quiz', cat: 2 }, { type: 'quiz', cat: 3 }, { type: 'quiz', cat: 4 }, { type: 'quiz', cat: 5 }, { type: 'prepost' }]) {
    const items = new Component({ start: 'list' }).genItems(Object.assign({ counts: { listen: 20, dialog: 0, picture: 0 } }, cfg), seed);
    for (const it of items) { n++; const t = it.choices.map((x) => x.text); if (t.length !== 4 || new Set(t).size !== 4 || t.some((x) => /[\/,]/.test(x.replace(/\([^)]*\)/g, '')))) { bad++; if (bad < 4) console.log('7 bad:', t.join(' | ')); } }
  }
  ok(bad === 0, '7 choices first meaning + distinct (' + n + ' items checked)');
  [c, v] = V('result'); console.log('7 sample:', v.items.slice(0, 3).map((i) => i.choices.map((x) => x.text + (x.correct ? '*' : '')).join(' | ')).join('  //  '));

  // 8) level preselected
  [c, v] = V('step1'); v.typeGroups[0].cards[0].pick(); v = c.renderVals(); v.next(); v = c.renderVals();
  ok(v.isStep3 && v.steps.length === 4, '8 level step removed, type goes straight to category');
  [c, v] = V('list'); v.startNew(); v = c.renderVals(); v.typeGroups[0].cards[0].pick(); v = c.renderVals(); v.next(); v = c.renderVals(); ok(v.isStep3 && v.nextDisabled && v.hasNextHint, '8 category step asks for a category');

  // 9) bank tabs with names
  [c, v] = V('bank'); ok(v.bankCats.every((b, i) => b.label.includes(['ทักทาย', 'ตัวเลข', 'กิน', 'เรียน', 'เดินทาง'][i])), '9 tab names'); console.log('9 tabs:', v.bankCats.map((b) => b.label).join(' | '));

  // 10) placement retire
  [c, v] = V('plretire');
  console.log('10 rows:', v.plRows.map((r) => r.title.slice(-8) + ' ' + r.meta + ' [' + (r.active ? 'ใช้งาน' : r.delText) + ']').join(' ; '));
  ok(v.isList && v.plRows.length === 2 && v.plRows[0].confirmRetire && v.plRows[0].delText === 'เลิกใช้', '10 confirm retire open');
  ok(v.plHasRetired && v.plRetiredOpen && v.plRetired.length === 1, '10 retired section'); console.log('10 confirm:', v.plRows[0].retireText); console.log('10 retired:', v.plRetired[0].meta);
  v.plRows[0].doRetire(); v = c.renderVals(); ok(v.plRows.length === 1 && v.plRetired.length === 2, '10 retire moves');
  v.plRetired[0].view(); v = c.renderVals(); console.log('10 retired detail:', v.itemsTitle, '|', v.itemsSub); v.backFromItems(); v = c.renderVals();
  v.plRetired[1].restore(); v = c.renderVals(); ok(v.plRows.length === 2 && v.plRetired.length === 1, '10 restore');
  v.plRows[1].askDelete(); v = c.renderVals(); ok(!v.plRows.some((r) => r.confirmDelete || r.confirmRetire), '10 active row: nothing');
  v.plStart(); v = c.renderVals(); v.plPick(); v = c.renderVals();
  while (v.items.some((i) => i.hasProblem)) { v.items.find((i) => i.hasProblem).remove(); v = c.renderVals(); }
  ok(v.plSaveLabel === 'บันทึกเป็นชุดที่ 4', '10 numbering continues'); v.plSave(); v = c.renderVals();
  const nr = v.plRows.find((r) => r.title.endsWith('ชุดที่ 4')); ok(nr && nr.delText === 'ลบ' && nr.meta.includes('ยังไม่มีผู้เรียนทำ'), '10 new import shows ลบ');
  nr.askDelete(); v = c.renderVals(); ok(v.plRows.find((r) => r.title.endsWith('ชุดที่ 4')).confirmDelete, '10 new import delete confirm');

  // 11) pre/post switch warning
  [c, v] = V('list'); let rp = v.groups[0].types[0].rows.find((r) => r.name === 'ชุดที่ 2');
  ok(rp && rp.delText === 'ลบ' && rp.inactive, '11 sample prepost set 2 inactive with ลบ');
  rp.askActivate(); v = c.renderVals(); rp = v.groups[0].types[0].rows.find((r) => r.name === 'ชุดที่ 2');
  ok(rp.confirmActivate && rp.hasActivateNote && rp.activateNote.includes('จะได้ชุดที่ 1 ตอนหลังเรียน') && rp.activateBoxStyle.includes('#E9EFFA'), '11 prepost warning'); console.log('11 text:', rp.activateText, '||', rp.activateNote, '[' + rp.activateYes + ']');
  rp.doActivate(); v = c.renderVals(); ok(v.groups[0].types[0].activeNo === 2, '11 switched');
  let rq = v.groups[1].types[0].rows.find((r) => r.name === 'ชุดที่ 2'); rq.askActivate(); v = c.renderVals(); rq = v.groups[1].types[0].rows.find((r) => r.name === 'ชุดที่ 2');
  ok(!rq.hasActivateNote && rq.activateBoxStyle.includes('#E9EFFA'), '11 quiz switch unchanged');
};
