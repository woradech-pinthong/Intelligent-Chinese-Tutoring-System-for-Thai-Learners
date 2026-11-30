import json, os
here = os.path.dirname(os.path.abspath(__file__))
d = json.load(open(os.path.join(here, 'words.json'), encoding='utf-8'))
words = json.dumps({k: d[k] for k in ['1', '2', '3', '4', '5']}, ensure_ascii=False, separators=(',', ':'))
src = open(os.path.join(here, 'main-template.html'), encoding='utf-8').read()
assert src.count('__WORDS__') == 1
out = src.replace('__WORDS__', words)
open(os.path.join(here, 'project', 'Main.dc.html'), 'w', encoding='utf-8', newline='\n').write(out)
print('built', len(out.encode('utf-8')), 'bytes')
