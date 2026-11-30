const h = require('fs').readFileSync(require('path').join(__dirname, '..', 'project', process.argv[2] || 'Main.dc.html'), 'utf8');
const m = h.slice(0, h.indexOf('<script type="text/x-dc"'));
let bad = 0;
for (const t of ['sc-if', 'sc-for', 'div', 'section', 'button', 'label', 'span', 'article', 'h1', 'h2', 'h3', 'p', 'ol', 'li', 'table', 'tr', 'td', 'th']) {
  const o = (m.match(new RegExp('<' + t + String.raw`[\s>]`, 'g')) || []).length;
  const c = (m.match(new RegExp('</' + t + '>', 'g')) || []).length;
  if (o !== c) bad++;
  console.log(t.padEnd(8), o, c, o === c ? '' : '  <<< MISMATCH');
}
const re = /<(\/?)(sc-if|sc-for|div|section|button|label|span|article|h[1-3]|p|ol|li|table|thead|tbody|tr|td|th|header|main|nav|strong)(?=[\s>])[^>]*>/g;
const st = [];
let mm, err = 0;
while ((mm = re.exec(m))) {
  if (!mm[1]) st.push(mm[2]);
  else { const top = st.pop(); if (top !== mm[2]) { err++; if (err < 5) console.log('nest error at', mm.index, 'expected', top, 'got', mm[2]); } }
}
console.log(bad || err || st.length ? 'TAG PROBLEMS' : 'tags balanced and nested', '| left on stack:', st.join(','));
