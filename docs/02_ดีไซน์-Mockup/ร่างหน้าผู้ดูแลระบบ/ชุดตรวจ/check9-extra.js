module.exports = function (Component, ok, html) {
  const V = (st, extra) => { const c = new Component(Object.assign({ start: st }, extra || {})); return [c, c.renderVals()]; };
  const markup = html.slice(0, html.indexOf('<script type="text/x-dc"'));
  let c, v;
  console.log('\n--- tester and dev-team round (version 24) ---');
  // make one quiz set in a category through the wizard, stop on the result page
  const newQuiz = (comp, catIdx) => { let x = comp.renderVals(); x.startNew(); x = comp.renderVals(); x.typeGroups[0].cards[0].pick(); x = comp.renderVals(); x.next(); x = comp.renderVals(); x.catCards[catIdx].pick(); x = comp.renderVals(); x.next(); x = comp.renderVals(); x.next(); x = comp.renderVals(); x.startGen(); return comp.renderVals(); };
  const quizNames = (x) => x.groups[1].rows.filter((r) => r.title.startsWith('ควิซ')).map((r) => r.name).join(',');

  // T1 a deleted number never comes back as a duplicate
  [c, v] = V('result'); v.save(); v = c.renderVals(); v = newQuiz(c, 0); ok(v.itemsTitle === 'ควิซท้ายหมวด 1 · ชุดที่ 4', 't1 fourth set'); v.save(); v = c.renderVals();
  let r = v.groups[1].rows.find((x) => x.name === 'ชุดที่ 3'); r.askDelete(); v = c.renderVals(); v.groups[1].rows.find((x) => x.confirmDelete).doDelete(); v = c.renderVals();
  v = newQuiz(c, 0); ok(v.itemsTitle === 'ควิซท้ายหมวด 1 · ชุดที่ 5', 't1 next number is above the highest in use: ' + v.itemsTitle); v.save(); v = c.renderVals();
  ok(quizNames(v) === 'ชุดที่ 1,ชุดที่ 2,ชุดที่ 4,ชุดที่ 5', 't1 no duplicate names: ' + quizNames(v));

  // T3 a format the bank cannot supply cannot be chosen
  [c, v] = V('step4'); const off = v.fmtRows[4]; ok(off.off && off.n === 0 && off.rowStyle.includes('dashed') && off.note === 'คลังยังไม่มีรูป จึงยังเลือกไม่ได้', 't3 picture format is shown as unavailable');
  off.setN({ target: { value: '5' } }); v = c.renderVals(); v.fmtRows[4].inc(); v = c.renderVals(); ok(v.fmtRows[4].n === 0 && v.total === 10, 't3 typing or pressing plus does nothing');
  ok((markup.match(/disabled="\{\{ f\.off \}\}"/g) || []).length === 3, 't3 the three controls are disabled in the markup');
  const comp = new Component({ start: 'list' });
  const mixed = comp.genItems({ type: 'quiz', cat: 2, counts: { listen: 3, readm: 3, mhanzi: 3, tf: 6, picture: 9 } }, 11);
  ok(mixed.length === 15 && mixed.every((i) => i.fmt !== 'picture'), 't3 unavailable formats never produce items');

  // formats follow the admin API catalogue
  ok(comp.data().formats.map((f) => f.api).join(',') === 'listen_word,read_meaning,meaning_hanzi,true_false,listen_image', 'f1 five formats, same ids as the API');
  const zh = (t) => /^[㐀-鿿]+$/.test(t);
  let badFmt = 0, tfTrue = 0, tfFalse = 0;
  for (const seed of [3, 11, 29, 71, 505]) for (const cat of [1, 2, 3, 4, 5]) {
    for (const it of comp.genItems({ type: 'quiz', cat: cat, counts: { listen: 4, readm: 4, mhanzi: 4, tf: 6 } }, seed)) {
      const t = it.choices.map((x) => x.text); const right = it.choices.filter((x) => x.correct);
      let good = right.length === 1 && new Set(t).size === t.length;
      if (it.fmt === 'listen') good = good && t.length === 4 && t.every(zh) && right[0].text === it.hanzi && it.isListen && it.skill === 'ฟัง';
      if (it.fmt === 'readm') good = good && t.length === 4 && !t.some(zh) && right[0].text === it.stemMeaning && it.isRead && it.skill === 'อ่าน';
      if (it.fmt === 'mhanzi') good = good && t.length === 4 && t.every(zh) && right[0].text === it.hanzi && it.isMeaning && it.skill === 'อ่าน';
      if (it.fmt === 'tf') { const truth = it.stmt === it.stemMeaning; good = good && t.join('/') === 'จริง/เท็จ' && it.choices[0].correct === truth && it.isTf && !!it.stmt; if (truth) tfTrue++; else tfFalse++; }
      if ([it.isListen, it.isRead, it.isMeaning, it.isTf].filter((x) => x).length !== 1) good = false;
      if (!good) { badFmt++; if (badFmt < 4) console.log('f2 bad:', it.fmt, it.hanzi, t.join(' | ')); }
    }
  }
  ok(badFmt === 0 && tfTrue > 10 && tfFalse > 10, 'f2 each format has the right question, choices and answer (true ' + tfTrue + ', false ' + tfFalse + ')');
  [c, v] = V('result'); const tf = v.items.find((i) => i.isTf); const rd = v.items.find((i) => i.isRead);
  ok(!tf.canEditText && tf.showActions && tf.canRegen && !rd.canEditText && rd.canRegen, 'f3 word-bank items of every format are re-drawn or removed, not retyped (v26)'); tf.startEdit(); v = c.renderVals(); ok(!v.items.some((i) => i.isEditing), 'f3 edit does not open on a true/false item');
  for (const hole of ['it.isRead', 'it.isMeaning', 'it.isTf', 'it.canEditText']) ok(markup.split('{{ ' + hole + ' }}').length === 2, 'f3 markup has ' + hole);
  ok(!markup.includes('บทสนทนา') && !markup.includes('ดูรูป') && markup.includes('กดฟังเสียง แล้วเลือกคำที่ได้ยิน'), 'f3 old format texts gone');

  // defaults per kind, even spread, exam time
  const pickKind = (gi, ci) => { const [cc, vv] = V('step1'); vv.typeGroups[gi].cards[ci].pick(); return [cc, cc.renderVals()]; };
  ok(pickKind(0, 0)[1].total === 10 && pickKind(0, 1)[1].total === 10 && pickKind(1, 0)[1].total === 20 && pickKind(1, 1)[1].total === 40, 'k1 default number of items per kind: 10, 10, 20, 40');
  [c, v] = pickKind(1, 1); ok(v.listenN === 20 && v.readN === 20, 'k1 mock exam starts at 20 listening + 20 reading');
  v.next(); v = c.renderVals(); v.next(); v = c.renderVals(); v.fmtRows[1].dec(); v = c.renderVals(); ok(v.total === 39 && v.nextDisabled && v.hasNextHint && v.nextHint.includes('40 ข้อพอดี'), 'k2 mock exam must be exactly 40 items (v26): ' + v.nextHint);
  v.fmtRows[1].inc(); v = c.renderVals(); v.fmtRows[0].dec(); v = c.renderVals(); v.fmtRows[1].inc(); v = c.renderVals(); ok(v.total === 40 && v.listenN === 19 && v.nextDisabled, 'k2 mock exam with 19 listening items is stopped');
  [c, v] = pickKind(1, 0); v.next(); v = c.renderVals(); v.next(); v = c.renderVals(); for (let i = 0; i < 5; i++) { v.fmtRows[1].dec(); v = c.renderVals(); } ok(v.total === 15 && v.nextDisabled && v.nextHint === 'แบบทดสอบก่อน-หลังเรียนต้องมีอย่างน้อย 20 ข้อ', 'k2 pre/post below 20 items is stopped (v26)');
  for (let i = 0; i < 20; i++) { v.fmtRows[1].inc(); v = c.renderVals(); } ok(v.total === 35 && !v.nextDisabled && v.splitLine.endsWith('หมวดละ 7 ข้อ'), 'k2 35 items is fine: 7 per category');
  v.fmtRows[1].inc(); v = c.renderVals(); ok(v.total === 36 && v.nextDisabled && v.nextHint === 'จำนวนข้อรวมต้องหารด้วย 5 ลงตัว', 'k2 36 items cannot be split evenly, so it is stopped'); v.fmtRows[1].dec(); v = c.renderVals();
  v.next(); v = c.renderVals(); v.startGen(); v = c.renderVals(); ok([1, 2, 3, 4, 5].every((k) => v.items.filter((i) => i.cat === k).length === 7), 'k2 generated set has 7 items from every category');
  ok(comp.timeText('quiz') === '15 นาที' && comp.timeText('practice') === '30 นาที ไม่แสดงนาฬิกา' && comp.timeText('prepost') === '35 นาที' && comp.timeText('mock') === '35 นาที', 'k3 exam time per kind as the team decided');
  [c, v] = V('step5'); ok(v.summaryRows.length === 6 && v.summaryRows[5].v === '15 นาที · กำหนดตามชนิดชุด' && v.summaryRows[2].k === 'หมวด', 'k3 summary shows the time');
  [c, v] = V('list'); v.groups[1].rows.find((x) => x.title.startsWith('ชุดฝึก')).view(); v = c.renderVals(); ok(v.itemsSub.endsWith('เวลาทำ 30 นาที ไม่แสดงนาฬิกา'), 'k3 saved-set page shows the time: ' + v.itemsSub);
  ok(!markup.includes('{{ m.pct }}') && !markup.includes('{{ mixTotalText }}'), 'k2 percentage controls removed');

  // T8 typed values
  [c, v] = V('step4'); v.fmtRows[0].setN({ target: { value: '9999' } }); v = c.renderVals(); ok(v.fmtRows[0].n === 64 && v.total === 70 && v.capText.includes('จึงปรับเป็น 64 ข้อให้แล้ว'), 't8 a too-large number says it was adjusted: ' + v.capText);
  v.fmtRows[0].setN({ target: { value: '๑๒' } }); v = c.renderVals(); ok(v.fmtRows[0].n === 12 && !v.capText.includes('จึงปรับ'), 't8 Thai digits are read, note cleared');
  [c, v] = V('plcheck'); v.items[0].startEdit(); v = c.renderVals(); let e = v.items.find((i) => i.isEditing); e.draftChoices[1].onEdit({ target: { value: '好'.repeat(61) } }); v = c.renderVals(); e = v.items.find((i) => i.isEditing);
  ok(e.draftInvalid && e.draftMsg === 'ตัวเลือกยาวเกิน 60 ตัวอักษร', 't8 a choice longer than 60 characters is refused (imported items are the ones retyped)');
  ok(comp.plProblem({ q: 'ก'.repeat(201), choices: ['a', 'b', 'c', 'd'], correct: 0 }).includes('โจทย์ยาวเกิน 200 ตัวอักษร') && comp.plProblem({ q: 'x', choices: ['a'.repeat(61), 'b', 'c', 'd'], correct: 0 }).includes('ตัวเลือกยาวเกิน 60 ตัวอักษร'), 't8 the same limits apply to an imported file');

  // T6 skipping every category says so
  [c, v] = V('step3'); v.catCards[2].pick(); v = c.renderVals(); v.catCards[3].pick(); v = c.renderVals(); v.next(); v = c.renderVals(); v.next(); v = c.renderVals(); v.startGen(); v = c.renderVals(); v.batchSkip(); v = c.renderVals(); v.batchSkip(); v = c.renderVals();
  ok(v.isList && v.hasBanner && v.banner === 'ข้ามครบทุกหมวด ยังไม่ได้บันทึกชุดไหน', 't6 skip-all banner');

  // T7 an open set can be closed
  [c, v] = V('list'); r = v.groups[1].rows[0]; ok(r.active && markup.split('{{ r.confirmClose }}').length === 3 && markup.split('{{ r.askClose }}').length === 3, 't7 close button in both lists');
  r.askClose(); v = c.renderVals(); r = v.groups[1].rows[0]; console.log('t7:', r.closeText); ok(r.confirmClose && r.closeText === 'ปิด ควิซท้ายหมวด · ชุดที่ 1 ใช่ไหม ผู้เรียนในหมวดนี้จะไม่เห็นควิซท้ายหมวดจนกว่าจะเปิดชุดใดชุดหนึ่ง', 't7 close asks first');
  r.cancel(); v = c.renderVals(); ok(v.groups[1].rows[0].active, 't7 cancel keeps it open'); v.groups[1].rows[0].askClose(); v = c.renderVals(); v.groups[1].rows[0].doClose(); v = c.renderVals();
  ok(!v.groups[1].rows[0].active && v.groups[1].types[0].warn && v.overview[1].value === 'เปิดแล้ว 1 จาก 5 หมวด' && v.groups[1].rows[0].canOpen, 't7 closed: warning shown, overview updated, can be opened again');
  v.groups[1].rows[1].askClose(); v = c.renderVals(); ok(!v.groups[1].rows.some((x) => x.confirmClose), 't7 a closed set has nothing to close');
  [c, v] = V('plretire'); const po = v.plRows.find((x) => x.active); po.askClose(); v = c.renderVals(); v.plRows.find((x) => x.confirmClose).doClose(); v = c.renderVals(); ok(!v.plRows.some((x) => x.active) && v.plWarn, 't7 placement set can be closed too');

  // T5 a before/after set that learners still need for the post-test cannot be retired
  [c, v] = V('list'); v.groups[0].rows[1].askActivate(); v = c.renderVals(); console.log('t2:', v.groups[0].rows[1].activateText); ok(v.groups[0].rows[1].activateText.includes('ชุดที่ 2 (20 ข้อ)'), 't2 the question on opening shows the number of items');
  v.groups[0].rows[1].doActivate(); v = c.renderVals(); const old = v.groups[0].rows[0];
  ok(!old.active && !old.showDel && old.meta.endsWith('จึงเลิกใช้ไม่ได้'), 't5 no retire button on the old before/after set'); old.askDelete(); v = c.renderVals(); ok(!v.groups[0].rows.some((x) => x.confirmRetire || x.confirmDelete), 't5 retire cannot be started');
  v.groups[0].rows[1].askClose(); v = c.renderVals(); ok(!v.groups[0].rows[1].closeText.includes('ยังได้ชุดนี้ตอนหลังเรียน'), 't5 closing a set nobody took has no post-test note');
  [c, v] = V('list'); v.groups[0].rows[0].askClose(); v = c.renderVals(); ok(v.groups[0].rows[0].closeText.endsWith('ผู้เรียน 20 คนที่ทำชุดนี้ตอนก่อนเรียนยังได้ชุดนี้ตอนหลังเรียน'), 't5 closing the set in use says the 20 learners keep it');
  ok(v.groups[1].rows[1].showDel && v.groups[1].rows[1].delText === 'เลิกใช้', 't5 other kinds can still be retired');

  // v26: team approval applies to imported files (CG-09); sets built from the reviewed word bank are opened after the admin looks (CG-01 covers AI-made content)
  [c, v] = V('result'); v.save(); v = c.renderVals(); r = v.groups[1].rows.find((x) => x.name === 'ชุดที่ 3'); console.log('a1:', v.banner);
  ok(!r.needReview && r.canOpen && r.showDel && r.delText === 'ลบ' && v.banner === 'บันทึก ควิซท้ายหมวด 1 · ชุดที่ 3 แล้ว ชุดนี้ยังไม่เปิด ผู้เรียนจะเห็นเมื่อกดเปิดให้ผู้เรียน', 'a1 a new word-bank set is ready to open, no approval step');
  r.askActivate(); v = c.renderVals(); r = v.groups[1].rows.find((x) => x.name === 'ชุดที่ 3'); ok(r.confirmActivate && r.activateText.includes('เปลี่ยนควิซท้ายหมวด 1 จากชุดที่ 1 เป็นชุดที่ 3'), 'a1 opening asks first and names the set it replaces: ' + r.activateText);
  r.doActivate(); v = c.renderVals(); ok(v.groups[1].rows.find((x) => x.name === 'ชุดที่ 3').active && !v.groups[1].rows[0].active, 'a1 opened, the old one closes');
  v.groups[1].rows.find((x) => x.name === 'ชุดที่ 3').view(); v = c.renderVals(); ok(!v.canApprove && v.items.every((i) => !i.showActions) && v.lockNote.startsWith('ชุดนี้เปิดให้ผู้เรียนอยู่'), 'a1 open set is locked');
  [c, v] = V('plcheck'); while (v.items.some((i) => i.hasProblem)) { v.items.find((i) => i.hasProblem).remove(); v = c.renderVals(); } v.plSave(); v = c.renderVals(); r = v.plRows[0];
  ok(r.needReview && !r.canOpen && r.isAi && v.plBanner.includes('รอทีมอนุมัติ'), 'a1 an imported set waits for review');
  r.doActivate(); v = c.renderVals(); ok(!v.plRows[0].active, 'a1 a waiting import cannot be opened even if the handler is called');
  v.plViewNew(); v = c.renderVals(); v.askApprove(); v = c.renderVals(); v.askNo(); v = c.renderVals(); ok(v.isItemsView && v.canApprove && !v.askOpen, 'a1 declining keeps it waiting');
  v.askApprove(); v = c.renderVals(); ok(v.askText === 'อนุมัติ แบบทดสอบวัดระดับ · ชุดที่ 1 (10 ข้อ) ใช่ไหม อนุมัติแล้วจะแก้ข้อไม่ได้ และเปิดให้ผู้เรียนได้', 'a1 the question shows what is being approved: ' + v.askText);
  v.askYes(); v = c.renderVals(); ok(v.plRows[0].canOpen && !v.plRows[0].needReview, 'a1 approved import can be opened');
  [c, v] = V('list'); ok(v.groups.every((g) => g.rows.every((x) => !x.needReview)) && v.groups[1].rows[1].canOpen, 'a1 sample sets are ready');
  ok(markup.split('>รอตรวจ</span>').length === 3 && markup.includes('{{ canApprove }}') && markup.includes('ต้องให้ทีมอนุมัติก่อนเปิด'), 'a1 waiting chips and the approve button are in the markup');

};
