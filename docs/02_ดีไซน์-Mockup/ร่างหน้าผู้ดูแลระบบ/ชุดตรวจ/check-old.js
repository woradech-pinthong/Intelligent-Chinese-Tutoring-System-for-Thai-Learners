const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'project', 'Main.dc.html'), 'utf8');
const m = html.match(/<script type="text\/x-dc" data-dc-script data-props='([^']*)'>([\s\S]*?)<\/script>/);
const props = JSON.parse(m[1]);
class DCLogic { constructor(p) { this.props = p || {}; this.state = null; } setState(p) { this.state = Object.assign({}, this.state || {}, p); } }
const Component = new Function('DCLogic', m[2] + '\nreturn Component;')(DCLogic);
global.setTimeout = (f) => f();
global.window = {};
global.window = {};
// flow: placement import -> fix -> save -> activate
let c = new Component({ start: 'placement' });
let v = c.renderVals(); v.plStart(); v = c.renderVals(); v.plPick(); v = c.renderVals();
console.log('after pick', v.isItemsView, v.items.length, v.problemsTitle, v.plSaveDisabled);
let bad = v.items.filter(i => i.hasProblem);
bad[0].startEdit(); v = c.renderVals();
let e = v.items.find(i => i.isEditing); console.log('editing', e.no, e.draftMsg);
e.draftChoices[3].onEdit({ target: { value: '学校' } }); v = c.renderVals(); e = v.items.find(i => i.isEditing); console.log('after type', e.draftMsg || 'ok'); e.saveEdit(); v = c.renderVals();
bad = v.items.filter(i => i.hasProblem); console.log('left', bad.length);
bad[0].startEdit(); v = c.renderVals(); e = v.items.find(i => i.isEditing); e.draftChoices[1].mark(); v = c.renderVals(); e = v.items.find(i => i.isEditing); e.saveEdit(); v = c.renderVals();
while (v.items.some(i => i.hasProblem)) { v.items.find(i => i.hasProblem).remove(); v = c.renderVals(); }
console.log('problems', v.hasProblems, 'saveDisabled', v.plSaveDisabled, v.plSaveLabel); v.plSave(); v = c.renderVals();
console.log('list', v.isPlList, v.plBanner, v.plRows.length); v.plActivateNew(); v = c.renderVals(); v.plRows[0].doActivate(); v = c.renderVals(); console.log('active', v.plRows[0].active);
v.plRows[0].view(); v = c.renderVals(); console.log('detail', v.itemsTitle, v.items.length, v.items.some(i=>i.showActions));
// bank flow
c = new Component({ start: 'bank' }); v = c.renderVals(); console.log('bank words', v.bankWords.length, v.bankHeadSub);
v.bankStart(); v = c.renderVals(); v.bankFormCats[2].pick(); v = c.renderVals(); v.bankGenerate(); v = c.renderVals();
console.log(v.bankResTitle, '|', v.genRows.map(r => r.h + ':' + r.status).join(' '));
let nr = v.genRows.find(r => r.showActions); nr.startEdit(); v = c.renderVals(); let ed = v.genRows.find(r => r.isEditing); ed.setM({ target: { value: 'กาแฟ (เครื่องดื่ม)' } }); v = c.renderVals(); ed = v.genRows.find(r => r.isEditing); ed.saveEdit(); v = c.renderVals();
v.genRows.find(r => r.showActions && r.h === '鱼').remove(); v = c.renderVals();
console.log(v.bankResTitle, v.bankSaveLabel); v.bankSave(); v = c.renderVals(); console.log(v.bankBanner, v.bankCatSub, v.bankWords.slice(0,4).map(w=>w.h+(w.isNew?'*':'')).join(' '));
v.navItems[0].pick(); v = c.renderVals(); v.startNew(); v = c.renderVals(); console.log('levelCard', v.levelCards[0].desc);
// result edit flow
c = new Component({ start: 'resultedit' }); v = c.renderVals(); e = v.items.find(i => i.isEditing); console.log('re note', e.editNote, e.draftChoices.map(d=>d.val).join('/'), e.draftMsg || 'ok');
e.draftChoices[0].onEdit({ target: { value: 'คำใหม่ทดสอบ' } }); v = c.renderVals(); e = v.items.find(i => i.isEditing); e.saveEdit(); v = c.renderVals();
console.log(v.itemsTitle, v.items[0].edited, v.items[0].choices.map(x=>x.text).join('/'));
v.items[0].regen(); v = c.renderVals(); console.log('after regen edited', v.items[0].edited);
v.items[1].startEdit(); v = c.renderVals(); e = v.items.find(i=>i.isEditing); e.saveEdit(); v = c.renderVals(); console.log('unchanged edit marks edited?', v.items[1].edited); v.save(); v = c.renderVals(); console.log(v.banner);
