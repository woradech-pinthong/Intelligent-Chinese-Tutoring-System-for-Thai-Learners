const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'project', 'Main.dc.html'), 'utf8');
const m = html.match(/<script type="text\/x-dc" data-dc-script data-props='([^']*)'>([\s\S]*?)<\/script>/);
const props = JSON.parse(m[1]);
class DCLogic { constructor(p) { this.props = p || {}; this.state = null; } setState(p) { this.state = Object.assign({}, this.state || {}, p); } }
const Component = new Function('DCLogic', m[2] + '\nreturn Component;')(DCLogic);
global.setTimeout = (f) => f();
global.window = {};

// holes used in markup must exist in renderVals for each start
const holes = new Set();
const markup = html.slice(0, html.indexOf('<script type="text/x-dc"'));
for (const h of markup.matchAll(/\{\{\s*([A-Za-z_][\w]*)(?:\.[\w.]+)?\s*\}\}/g)) holes.add(h[1]);
const loopVars = new Set();
for (const f of markup.matchAll(/as="(\w+)"/g)) loopVars.add(f[1]);

let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL', msg); } };
const starts = props.start.options;
for (const st of starts) {
  const c = new Component({ start: st });
  const v = c.renderVals();
  const missing = [...holes].filter((h) => !loopVars.has(h) && !(h in v) && h !== 'true' && h !== 'false');
  ok(missing.length === 0, st + ' missing holes: ' + missing.join(','));
  const flags = ['isList', 'isWizard', 'isGenerating', 'isGenFail', 'isItemsView', 'isPlUpload', 'isBankList', 'isBankForm', 'isBankResult'].filter((k) => v[k]);
  ok(flags.length === 1, st + ' screen flags: ' + flags.join(','));
  console.log(st.padEnd(12), flags.join(','));
}

// 1) retire instead of delete
let c = new Component({ start: 'list' });
let v = c.renderVals();
let g1 = v.groups.find((g) => g.title.startsWith('หมวด 1'));
let r2 = g1.rows.find((r) => r.title.includes('ชุดที่ 2'));
console.log('row meta:', r2.meta, '| button:', r2.delText);
ok(r2.delText === 'เลิกใช้', 'set with takers shows เลิกใช้');
let g2 = v.groups.find((g) => g.title.startsWith('หมวด 2'));
ok(g2.hasRetired && !g2.retiredOpen && g2.retiredLabel === 'ชุดที่เลิกใช้แล้ว 1 ชุด', 'group 2 has collapsed retired section');
r2.askDelete(); v = c.renderVals(); g1 = v.groups.find((g) => g.title.startsWith('หมวด 1')); r2 = g1.rows.find((r) => r.title.includes('ชุดที่ 2'));
ok(r2.confirmRetire && !r2.confirmDelete, 'retire confirm shown'); console.log('confirm:', r2.retireText);
r2.doRetire(); v = c.renderVals(); g1 = v.groups.find((g) => g.title.startsWith('หมวด 1'));
ok(!g1.rows.some((r) => r.title.includes('ชุดที่ 2')) && g1.hasRetired && g1.retiredOpen, 'retired moved + section opened');
console.log('retired:', g1.retired.map((x) => x.title + ' | ' + x.meta).join(' ; '));
g1.retired[0].view(); v = c.renderVals(); console.log('retired detail:', v.itemsTitle, '|', v.itemsSub); ok(v.items.every((i) => !i.showActions), 'retired detail read-only');
v.backFromItems(); v = c.renderVals(); g1 = v.groups.find((g) => g.title.startsWith('หมวด 1'));
g1.retired[0].restore(); v = c.renderVals(); g1 = v.groups.find((g) => g.title.startsWith('หมวด 1'));
ok(g1.rows.some((r) => r.title.includes('ชุดที่ 2') && r.inactive) && !g1.hasRetired, 'restore brings set back inactive');
let r1 = g1.rows.find((r) => r.title.includes('ควิซท้ายหมวด · ชุดที่ 1'));
r1.askDelete(); v = c.renderVals(); g1 = v.groups.find((g) => g.title.startsWith('หมวด 1')); r1 = g1.rows.find((r) => r.title.includes('ควิซท้ายหมวด · ชุดที่ 1'));
ok(r1.active && !r1.confirmRetire && !r1.confirmDelete, 'active set: delete/retire does nothing');
// new set (0 takers) -> delete
c = new Component({ start: 'result' }); v = c.renderVals(); v.save(); v = c.renderVals();
g1 = v.groups.find((g) => g.title.startsWith('หมวด 1')); let rn = g1.rows.find((r) => r.title.includes('ชุดที่ 3'));
ok(rn && rn.delText === 'ลบ' && rn.meta.includes('ยังไม่มีผู้เรียนทำ'), 'new set shows ลบ'); console.log('new row:', rn.meta, '|', rn.delText);
rn.askDelete(); v = c.renderVals(); g1 = v.groups.find((g) => g.title.startsWith('หมวด 1')); rn = g1.rows.find((r) => r.title.includes('ชุดที่ 3'));
ok(rn.confirmDelete, 'delete confirm for new set'); rn.doDelete(); v = c.renderVals();
ok(!v.groups.find((g) => g.title.startsWith('หมวด 1')).rows.some((r) => r.title.includes('ชุดที่ 3')), 'deleted');
// numbering after retire: group 2 quiz has retired no1 + active no2 -> next is 3
c = new Component({ start: 'list' }); v = c.renderVals(); v.startNew(); v = c.renderVals();
v.typeGroups[0].cards[0].pick(); v = c.renderVals(); v.next(); v = c.renderVals(); v.next(); v = c.renderVals(); v.catCards[1].pick(); v = c.renderVals(); v.next(); v = c.renderVals(); v.next(); v = c.renderVals();
console.log('next name in group 2:', v.nextName); ok(v.nextName.endsWith('ชุดที่ 3'), 'numbering skips retired');

// 2) gen fail screens
c = new Component({ start: 'genfail' }); v = c.renderVals();
console.log('genfail:', v.failTitle, '|', v.failReason, '|', v.failKeep, '|', v.failBackLabel);
v.failRetry(); v = c.renderVals(); ok(v.isItemsView && v.isResult && v.items.length === 10, 'retry -> result');
c = new Component({ start: 'genfail' }); v = c.renderVals(); v.failBack(); v = c.renderVals(); ok(v.isWizard && v.isStep5, 'back -> step 5');
c = new Component({ start: 'bankgenfail' }); v = c.renderVals();
console.log('bankgenfail:', v.failTitle, '|', v.failReason, '|', v.failKeep, '|', v.failBackLabel);
v.failRetry(); v = c.renderVals(); ok(v.isBankResult && v.genRows.length === 10, 'bank retry -> result');
c = new Component({ start: 'bankgenfail' }); v = c.renderVals(); v.failBack(); v = c.renderVals(); ok(v.isBankForm, 'bank back -> form');

// 3) wrong file
c = new Component({ start: 'plupload' }); v = c.renderVals(); ok(!v.hasPlFileError, 'no error at start');
v.plPickBad(); v = c.renderVals(); ok(v.isPlUpload && v.hasPlFileError, 'bad file -> error on upload'); console.log('bad file:', v.plFileName);
v.plPick(); v = c.renderVals(); ok(v.isPlCheck && !v.hasPlFileError, 'good file clears error');
c = new Component({ start: 'plfileerror' }); v = c.renderVals(); v.plToList(); v = c.renderVals(); v.plStart(); v = c.renderVals(); ok(!v.hasPlFileError, 'error cleared after leaving');

// 4) AI label on placement
c = new Component({ start: 'placement' }); v = c.renderVals(); v.plStart(); v = c.renderVals(); v.plPick(); v = c.renderVals();
ok(v.plAi === true, 'ai checked by default');
while (v.items.some((i) => i.hasProblem)) { v.items.find((i) => i.hasProblem).remove(); v = c.renderVals(); }
let vv = c.renderVals(); ok(!vv.plSaveDisabled, 'save enabled after removing bad items');
vv.plSave(); vv = c.renderVals(); ok(vv.plRows[0].isAi, 'saved placement set has AI chip'); vv.plRows[0].view(); vv = c.renderVals(); console.log('pl detail:', vv.itemsSub);
c = new Component({ start: 'plcheck' }); v = c.renderVals(); v.plToggleAi({ target: { checked: false } }); v = c.renderVals(); ok(v.plAi === false, 'uncheck ai');
while (v.items.some((i) => i.hasProblem)) { v.items.find((i) => i.hasProblem).remove(); v = c.renderVals(); }
v.plSave(); v = c.renderVals(); ok(!v.plRows[0].isAi, 'unchecked -> no AI chip');

// 5) bank search + AI chip
c = new Component({ start: 'banksearch' }); v = c.renderVals();
console.log('search:', v.searchTitle, '|', v.searchSub, '|', v.searchWords.map((w) => w.h + '(' + w.catLabel.slice(0, 6) + (w.isAi ? ',เอไอ' : '') + ')').join(' '));
ok(v.searchWords.length === 3 && v.searchWords.some((w) => w.h === '咖啡' && w.isAi), 'fei finds 3 incl. AI word');
v.setBankQuery({ target: { value: 'ร้าน' } }); v = c.renderVals(); console.log('ร้าน:', v.searchSub, v.searchWords.map((w) => w.h).join(' '));
v.setBankQuery({ target: { value: 'Kā Fēi' } }); v = c.renderVals(); ok(v.searchWords.length === 1 && v.searchWords[0].h === '咖啡', 'pinyin with tones + caps');
v.setBankQuery({ target: { value: '瓜' } }); v = c.renderVals(); ok(v.searchWords.length === 1, 'hanzi search');
v.setBankQuery({ target: { value: 'ช้างน้ำ' } }); v = c.renderVals(); ok(v.searchNone && !v.searchHas, 'no result state'); console.log('none:', v.searchSub);
v.setBankQuery({ target: { value: '   ' } }); v = c.renderVals(); ok(!v.hasBankQuery && v.noBankQuery, 'blank query = no search');
v.clearBankQuery(); v = c.renderVals(); ok(v.noBankQuery, 'clear');
v.bankCats[2].pick(); v = c.renderVals(); console.log('cat 3 sub:', v.bankCatSub); ok(v.bankWords.filter((w) => w.isAi).length === 3, 'AI chips in cat 3');
// bank gen -> save -> AI + new chips
c = new Component({ start: 'bank' }); v = c.renderVals(); v.bankStart(); v = c.renderVals(); v.bankFormCats[2].pick(); v = c.renderVals(); v.bankGenerate(); v = c.renderVals();
console.log('bankres sub:', v.bankResSub); v.bankSave(); v = c.renderVals();
console.log('banner:', v.bankBanner, '|', v.bankCatSub, '|', v.bankWords.slice(0, 4).map((w) => w.h + (w.isNew ? '*' : '') + (w.isAi ? '^' : '')).join(' '));
ok(v.bankWords.slice(0, 4).every((w) => w.isNew && w.isAi && w.hasChips), 'new AI words first with chips');

require('./check3-extra.js')(Component, ok, html);
require('./check4-extra.js')(Component, ok, html);
require('./check5-extra.js')(Component, ok, html);
require('./check6-extra.js')(Component, ok, html);
require('./check7-extra.js')(Component, ok, html);
console.log(fail ? ('\n' + fail + ' FAILED') : '\nALL PASSED');
