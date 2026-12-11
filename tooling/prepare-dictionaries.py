"""Convert licensed TEI distributions into UTF-8 COPY input. Requires wordfreq for English frequency estimates."""
import argparse, csv, hashlib, json, pathlib, re, tarfile, unicodedata
from xml.etree import ElementTree as ET
from wordfreq import zipf_frequency

parser=argparse.ArgumentParser();parser.add_argument('english');parser.add_argument('russian');parser.add_argument('output');args=parser.parse_args();out=pathlib.Path(args.output);out.mkdir(parents=True,exist_ok=True)
ns={'t':'http://www.tei-c.org/ns/1.0'}
def text(el):return ' '.join(''.join(el.itertext()).split()) if el is not None else ''
def label(value):return unicodedata.normalize('NFC',value.replace('\u0301',''))
def norm(value):return label(value).casefold().replace('ё','е').replace('’',"'").strip()
def entries(path,language):
 with tarfile.open(path) as a:
  root=ET.parse(a.extractfile(language+'/'+language+'.tei'))
  return root.findall('.//t:body/t:entry',ns)
def translations(sense):return list(dict.fromkeys(label(text(q)) for q in sense.findall('t:cit[@type="trans"]/t:quote',ns) if text(q)))
entries_en={}
for e in entries(args.english,'eng-rus'):
 term=text(e.find('t:form/t:orth',ns));
 if not term: continue
 d=entries_en.setdefault(term,{'pron':[],'senses':[]});pos=text(e.find('t:gramGrp/t:pos',ns));d['pron'] += [text(p) for p in e.findall('t:form/t:pron',ns)]
 for sense in e.findall('t:sense',ns):
  trans=translations(sense)
  if trans:
   gloss=' · '.join(dict.fromkeys(text(v) for v in sense.findall('.//t:def',ns) if text(v)))
   d['senses'].append({'pos':pos,'gloss':gloss,'translations':trans})
blocked=re.compile(r'\b(?:vulgar|racial slur|derogatory|offensive|obscene|sexual|genitals?|pornograph\w*|intercourse|prostitute|penis|vagina|orgasm|masturbat\w*|rape|ejaculat\w*|suicide|slang for|weapon|ammunition|torture|illicit|narcotic|anatomical term)\b',re.I)
with (out/'forward.csv').open('w',newline='') as f:
 w=csv.writer(f)
 for term,d in entries_en.items():
  senses=d['senses'];
  if not senses:continue
  unique=list(dict.fromkeys(t for s in senses for t in s['translations']));meaning=', '.join(unique[:5]);freq=zipf_frequency(term,'en');band=next((i+1 for i,t in enumerate([5,4.4,3.8,3.3,2.7,0]) if freq>=t),6);pron=[p for p in d['pron'] if p.startswith('/') and p.endswith('/') and '-' not in p and len(p)>2];
  pron.sort(key=lambda p: (0 if ('əʊ' in p or 'ɒ' in p or 'ɜː' in p) else 1, abs(len(p)-len(term)-3)))
  practice=bool(re.fullmatch('[a-z][a-z-]{2,17}',term) and freq>=1.9 and senses[0]['pos'] in ('n','v','adj','adv') and any(8<=len(s['gloss'])<=185 and len(s['translations'][0])<=45 for s in senses) and not blocked.search(' '.join(s['gloss'] for s in senses)))
  w.writerow(['lex-'+hashlib.sha256(term.encode()).hexdigest()[:20],term,norm(term),pron[0] if pron else '',meaning,norm(' '.join(unique)),json.dumps(senses,ensure_ascii=False),senses[0]['pos'],freq,band,'t' if practice else 'f'])
reverse={}
for e in entries(args.russian,'rus-eng'):
 term=norm(text(e.find('t:form/t:orth',ns)));targets=reverse.setdefault(term,[])
 for s in e.findall('t:sense',ns):targets.extend(norm(t) for t in translations(s))
with (out/'reverse.csv').open('w',newline='') as f:
 w=csv.writer(f)
 for k,v in reverse.items():
  if k and v:w.writerow([k,json.dumps(list(dict.fromkeys(v)),ensure_ascii=False)])
print('Prepared both lexical indexes')
