// ฉบับที่ 26 (1 ธ.ค. 2569): ข้อที่ทีมมอบให้ตัดสิน — ดู README หัวข้อ "ตัดสินแล้วในฉบับที่ 26"
module.exports = function (Component, ok, html) {
  const V = (st, extra) => { const c = new Component(Object.assign({ start: st }, extra || {})); return [c, c.renderVals()]; };
  const markup = html.slice(0, html.indexOf('<script type="text/x-dc"'));
  let c, v;
  console.log('\n--- v26 decisions ---');

  // ข้อ 2 · ชุดจากคลังคำไม่ต้องรอทีมอนุมัติ ชุดที่นำเข้ายังต้องรอ
  ok(markup.includes('ชุดที่สร้างจากคลังคำตรวจดูแล้วเปิดได้เลย') && markup.includes('ชุดที่นำเข้าจากไฟล์ต้องให้ทีมอนุมัติก่อนเปิด') && !markup.includes('ข้อสอบทุกชุดสร้างโดย AI'), 'd2 list header states who needs approval');
  [c, v] = V('list'); ok(v.overview[0].desc.includes('ทีมอนุมัติก่อนเปิด'), 'd2 placement card says the team approves first');

  // ข้อ 3 · ควิซ: ครั้งแรกได้ชุดที่เปิด ทำซ้ำได้ข้อสุ่มใหม่ (QZ-05)
  [c, v] = V('step1'); const quizCard = v.typeGroups[0].cards[0];
  ok(quizCard.label === 'ควิซท้ายหมวด' && quizCard.desc.includes('ครั้งแรกได้ชุดนี้') && quizCard.desc.includes('ข้อสุ่มใหม่'), 'd3 quiz card explains first try vs retakes: ' + quizCard.desc);
  [c, v] = V('list'); ok(v.overview[1].desc === quizCard.desc, 'd3 same wording in the overview');

  // ข้อ 4 · ป้าย AI เฉพาะไฟล์ที่ AI ร่าง
  ok(!html.includes('สร้างโดย AI') && !html.includes('ให้ AI สร้างข้อสอบ') && !html.includes('AI กำลัง') && !html.includes('AI ไม่ตอบ'), 'd4 no claim that AI built the word-bank sets');
  ok((markup.match(/>AI ร่าง</g) || []).length === 2 && markup.includes('ข้อสอบในไฟล์นี้ AI ร่าง'), 'd4 AI chip on imported sets + checkbox wording');
  ok(markup.includes('>สร้างชุดจากคลังคำ</button>') && markup.includes('ตรวจสรุป แล้วสร้างชุดจากคลังคำ'), 'd4 create button says word bank (same as the real page)');
  [c, v] = V('genfail'); ok(v.failReason.startsWith('เซิร์ฟเวอร์ไม่ตอบกลับ'), 'd4 failure reason names the server');

  // ข้อ 6 · จำนวนข้อขั้นต่ำ
  [c, v] = V('step4'); console.log('d6 cap:', v.capText); ok(v.capText.startsWith('อย่างน้อย 10 ข้อ · '), 'd6 quiz minimum shown');
  v.fmtRows[3].dec(); v = c.renderVals(); ok(v.total === 9 && v.nextDisabled && v.nextHint === 'ควิซท้ายหมวดต้องมีอย่างน้อย 10 ข้อ', 'd6 quiz with 9 items is stopped');
  [c, v] = V('step1'); v.typeGroups[1].cards[1].pick(); v = c.renderVals(); v.next(); v = c.renderVals(); v.next(); v = c.renderVals(); console.log('d6 mock cap:', v.capText);
  ok(v.capText.startsWith('ต้องมี 40 ข้อพอดี ฟัง 20 อ่าน 20') && !v.nextDisabled, 'd6 mock exam is exactly 40 (MK-01)');
  // วัดระดับ: อย่างน้อย 10 ข้อ
  [c, v] = V('plcheck'); while (v.items.some((i) => i.hasProblem)) { v.items.find((i) => i.hasProblem).remove(); v = c.renderVals(); }
  ok(v.items.length === 10 && !v.plSaveDisabled && !v.plTooFew, 'd6 placement with 10 items can be saved');
  v.items[0].remove(); v = c.renderVals(); ok(v.items.length === 9 && v.plSaveDisabled && v.plTooFew && v.plTooFewText.includes('อย่างน้อย 10 ข้อ'), 'd6 placement with 9 items cannot be saved: ' + v.plTooFewText);
  v.undoDo(); v = c.renderVals(); v.plSave(); v = c.renderVals(); v.plViewNew(); v = c.renderVals(); ok(v.canApprove, 'd6 10 items can be approved');
  v.items[0].remove(); v = c.renderVals(); ok(!v.canApprove && v.lockNote.includes('ต้องมีอย่างน้อย 10 ข้อจึงอนุมัติได้'), 'd6 below 10 items the approve button goes away: ' + v.lockNote);
  ok(markup.includes('อย่างน้อย 10 ข้อ แนะนำ 25 ข้อ') && markup.includes('เวลาทำ 35 นาที') && markup.includes('ตอบถูกตั้งแต่ 60% (เทียบ 120 จาก 200) แนะนำ HSK 2'), 'd6 placement rules on the import page');
  // ไฟล์ JSON เท่านั้น
  ok(markup.includes('รับเฉพาะไฟล์ .json') && markup.includes('items › answer_index') && markup.includes('ดาวน์โหลดแบบฟอร์ม (JSON)') && !html.includes('หัวตาราง') && !markup.includes('[ใส่จำนวน]'), 'd6 import takes JSON only');
  [c, v] = V('plfileerror'); ok(v.hasPlFileError && v.plFileName.endsWith('.json') && markup.includes('ช่องในไฟล์ไม่ตรงกับแบบฟอร์ม'), 'd6 file error talks about fields, not table headers');

  // ข้อ 7 · ไม่มีโน้ตของชุด จึงไม่ต้องเพิ่มช่องในผังฐานข้อมูล
  ok(!html.includes('โน้ต') && !html.includes('noteDraft') && !html.includes('r.hasNote') && !html.includes('r.note'), 'd7 no set note');

  // ข้อ 1 (เทียบกับหน้าจริง) · ข้อจากคลังคำสุ่มใหม่หรือตัดออกได้ แก้ข้อความไม่ได้ ใช้ได้จนกว่าจะเปิดครั้งแรก
  [c, v] = V('resultedit'); ok(v.undoOpen && v.undoText === 'สุ่มข้อ 1 ใหม่แล้ว' && !v.items.some((i) => i.isEditing || i.canEditText), 'd1 the re-draw board shows undo, no retyping');
  [c, v] = V('list'); v.groups[0].rows.find((r) => r.name === 'ชุดที่ 2').view(); v = c.renderVals(); ok(v.items.every((i) => i.showActions && i.canRegen) && v.itemsSub.includes('ยังไม่เคยเปิด'), 'd1 a never-opened sample set can still be re-drawn');
  v.backFromItems(); v = c.renderVals(); v.groups[0].rows.find((r) => r.name === 'ชุดที่ 2').askActivate(); v = c.renderVals(); v.groups[0].rows.find((r) => r.name === 'ชุดที่ 2').doActivate(); v = c.renderVals();
  v.groups[0].rows.find((r) => r.name === 'ชุดที่ 2').view(); v = c.renderVals(); ok(v.items.every((i) => !i.showActions), 'd1 once opened it is locked');

  // ฉบับที่ 27 · หน้าที่เคยยังไม่ได้ออกแบบ: เข้าสู่ระบบ · โหลดไม่สำเร็จ · บันทึกไม่สำเร็จ · กันกดบันทึกซ้ำ
  [c, v] = V('login'); ok(v.isLogin && !v.showNav && v.loginErr && !v.loginDisabled && v.loginBtnLabel === 'เข้าสู่ระบบ', 'e1 login page with the wrong-code message, no menu');
  v.setLoginCode({ target: { value: '' } }); v = c.renderVals(); ok(v.loginDisabled && !v.loginErr, 'e1 an empty code cannot be sent, the message clears when typing');
  v.setLoginCode({ target: { value: 'abc' } }); v = c.renderVals(); v.doLogin(); v = c.renderVals(); ok(v.isList && v.showNav && !v.isLogin, 'e1 a code lands on the set list');
  v.logoutPick(); v = c.renderVals(); ok(v.isLogin && v.loginCode === '', 'e1 log out goes back to the login page');
  [c, v] = V('step4'); v.logoutPick(); v = c.renderVals(); ok(v.isWizard && v.navAskOpen && v.navAskText.startsWith('ออกจากระบบใช่ไหม') && v.navAskYesLabel === 'ออกจากระบบ', 'e1 log out asks first when work is unsaved'); v.navAskYes(); v = c.renderVals(); ok(v.isLogin, 'e1 confirmed log out');
  [c, v] = V('loadfail'); ok(v.isLoadFail && !v.isList && v.showNav, 'e2 load failure page keeps the menu'); v.loadRetry(); v = c.renderVals(); ok(v.isList && !v.isLoadFail, 'e2 retry shows the list');
  [c, v] = V('savefail'); ok(v.isResult && v.saveFailOpen && !v.saveDisabled && v.items.length === 10, 'e3 a failed save keeps every item on the page'); v.save(); v = c.renderVals(); ok(v.isList && !v.saveFailOpen && v.banner.startsWith('บันทึก ควิซท้ายหมวด 1 · ชุดที่ 3 แล้ว'), 'e3 saving again works');
  const realST = global.setTimeout; const q = []; global.setTimeout = (f) => { q.push(f); };
  [c, v] = V('result'); v.save(); v = c.renderVals(); ok(v.saveDisabled && v.saveLabel === 'กำลังบันทึก…', 'e4 the save button is held while saving'); v.save(); v = c.renderVals(); ok(q.length === 1, 'e4 a second press sends nothing');
  q.shift()(); v = c.renderVals(); ok(v.isList && v.groups[1].rows.filter((r) => r.name === 'ชุดที่ 3').length === 1, 'e4 then exactly one set is saved');
  global.setTimeout = realST;
};
