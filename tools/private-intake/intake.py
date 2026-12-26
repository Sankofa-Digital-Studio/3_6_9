"""Local-only 369 intake. Original files never leave Drop."""
from pathlib import Path
import csv, io, hashlib, json, os, re, sys, time, secrets, hmac, html, zipfile
from datetime import date,datetime
import openpyxl
import metrics

aliases = {
 'id':'studentid studentnumber learnerid studentno learnernumber studentcode admissionnumber',
 'name':'learner student studentname learnername name fullname',
 'assessment':'assessment test exercise assessmentid assessmentname paper task',
 'question':'question questionnumber item questionid',
 'topic':'topic skill section',
 'earned':'earned score marks mark points marksobtained obtained',
 'possible':'possible maximum max totalmarks outof maxmarks markpossible',
 'status':'status attendance','type':'type assessmenttype',
 'attempt':'attempt try attemptnumber','date':'date assessmentdate'}
labels={word:key for key,words in aliases.items() for word in words.split()}
def norm(v):return re.sub('[^a-z0-9]','',str(v).casefold())
def clean(v):return '' if v is None else ' '.join(str(v).split())
def ensure(ok):
 if not ok:raise ValueError()
def atomic(p,text):
 tmp=p.with_suffix(p.suffix+'.new')
 tmp.write_text(text,encoding='utf8')
 os.replace(tmp,p)
def tables(data,ext):
 if ext in ('.xlsx','.docx'):
  with zipfile.ZipFile(io.BytesIO(data)) as z:ensure(sum(f.file_size for f in z.infolist())<80000000)
 if ext=='.xlsx':
  book=openpyxl.load_workbook(io.BytesIO(data),read_only=True,keep_links=False)
  for sheet in book:
   ensure((sheet.max_row or 0)<50000 and (sheet.max_column or 0)<300)
   yield sheet.values
 elif ext in ('.csv','.tsv'):
  s=data.decode('utf-8-sig')
  yield csv.reader(io.StringIO(s),delimiter=max(',;\t',key=s.splitlines()[0].count))
 elif ext=='.docx':
  import docx
  for t in docx.Document(io.BytesIO(data)).tables:
   yield ([c.text for c in row.cells] for row in t.rows)
 elif ext=='.pdf':
  import pymupdf
  with pymupdf.open(stream=data,filetype='pdf') as doc:
   ensure(not doc.needs_pass and len(doc)<=100)
   for page in doc:
    for t in page.find_tables().tables:yield t.extract()
def parse(data,ext,code):
 out=[]
 for table in tables(data,ext):
  rows=iter(table)
  header=next(rows,[])
  keys=[labels.get(norm(v)) for v in header]
  known=[k for k in keys if k]
  ensure(len(set(known))==len(known) and ('id' in keys or 'name' in keys) and 'earned' in keys and 'assessment' in keys)
  for row in rows:
   if not any(clean(v) for v in row):continue
   d={k:clean(v) for k,v in zip(keys,row) if k}
   ensure(all(not v.startswith(('=','@')) for v in d.values()))
   identity=d.get('id',d.get('name',''))
   ensure(identity and d['assessment'] and norm(identity) not in ('total','average','classaverage'))
   learner=code('L',('id:' if 'id' in d else 'name:')+identity)
   a=code('A',d['assessment'])
   q=d.get('question') or 'Total'
   q='Total' if norm(q)=='total' else code('Q',q)
   g=code('T',d.get('topic') or 'Unspecified')
   day=d.get('date') or '1900-01-01' # sentinel excluded from export; retries require actual dates
   day=datetime.fromisoformat(day).date()
   typ=(d.get('type') or 'Other').title()
   score=d.get('earned','')
   status=(d.get('status') or ('Marked' if score else 'Pending')).title()
   maximum=d.get('possible','')
   if '/' in score:
    score,den=score.split('/')
    ensure(not maximum or float(maximum)==float(den))
    maximum=den
   out.append((learner,a,day,typ,q,g,int(d.get('attempt') or 1),status,float(score) if score else None,float(maximum)))
 ensure(out)
 return out
def scan(root):
 drop=root/'Drop'; reports=root/'Reports'; review=root/'Review'
 key=review/'local.key'
 if not key.exists():
  with key.open('xb') as f:f.write(secrets.token_bytes(32))
 secret=key.read_bytes()
 ensure(len(secret)==32)
 mapping={};queue=[];seen=set();rows=[]
 def code(kind,value):
  msg=kind+value.strip().casefold()
  num=int(hmac.digest(secret,msg.encode(),'sha256').hex(),16)
  tag=kind+(str(num%100000000).zfill(8) if kind=='L' else format(num,'064x')[:10])
  ensure(tag not in mapping or mapping[tag].casefold()==value.casefold())
  mapping[tag]=value
  return tag
 for p in sorted(drop.rglob('*')):
  if p.is_symlink() or p.is_junction() or not p.is_file() or p.name.startswith('~$'):continue
  ensure(p.resolve().is_relative_to(drop.resolve()))
  relative=p.relative_to(drop)
  status='Review required'
  try:
   ensure(0<p.stat().st_size<=30000000)
   data=p.read_bytes()
   digest=hashlib.sha256(data).digest()
   if relative.parts[0] in ('Memos','Exercises','Tests'):status='Reference only'
   elif digest in seen:status='Duplicate excluded'
   else:
    seen.add(digest)
    batch=parse(data,p.suffix.lower(),code)
    rows.extend(batch);status='Parsed · '+str(len(batch))
  except Exception:pass
  queue.append((str(relative),status))
 summary=[];gains=[];conflict=False
 if rows:
  try:
   summary,gains=metrics.compute(rows)
   for row in rows:
    if row[6]>1:ensure(all(x[2]!=date(1900,1,1) for x in rows if (x[0],x[1],x[4])==(row[0],row[1],row[4])))
  except Exception:
   conflict=True;summary=[];gains=[];rows=[]
 def table(head,body):
  return '<div><table><tr>'+''.join('<th>'+html.escape(x)+'</th>' for x in head)+'</tr>'+''.join('<tr>'+''.join('<td>'+html.escape(str(v))+'</td>' for v in row)+'</tr>' for row in body)+'</table></div>'
 style='<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{max-width:70rem;margin:auto;padding:4%;font:16px/1.55 system-ui;color:#19324b}div{overflow:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:.7em;border-bottom:1px solid #bdcedb}th{background:#124e55;color:white}tr:nth-child(even){background:#eef6f7}</style>'
 msg='Batch blocked. Check duplicate attempts, dates, maximum marks and inconsistent breakdowns.' if conflict else 'Only parsed rows are included. Reconcile the register, codes and totals before using results.'
 stamp=datetime.now().isoformat(timespec='seconds')
 private=style+'<h1>Private review · do not share</h1>'+stamp+'<p>'+msg+'</p>'+table(['Source','Result'],queue)+table(['Code','Local label'],sorted(mapping.items()))
 atomic(review/'Register.html',private)
 result=style+'<h1>369 · Provisional performance</h1>'+stamp+'<p>'+msg+'</p><p>Files received '+str(len(queue))+' · Need review '+str(sum(s=='Review required' for _,s in queue))+'</p>'
 if summary:
  head=['Group','Learners','Marked rows','Points','Score','Absent','Pending','Missing']
  result+='<h2>First attempts</h2>'+table(head,summary)
  learners=[]
  from collections import defaultdict
  groups=defaultdict(list)
  for row in rows:groups[row[0]].append(row)
  for learner,subset in sorted(groups.items()):
   learners.append([learner]+metrics.compute(subset)[0][0][1:])
  result+='<h2>Learner codes</h2>'+table(head,learners)
  result+='<p>'+('Mean change %+.1f percentage points across %d matched first and latest marked attempts.'%(sum(gains)/len(gains),len(gains)) if gains else 'No matched retries.')+'</p>'
 else:result+='<p>No verified numeric summary available.</p>'
 result+='<p>Private, pseudonymised results. Marks are weighted by available points. Unmarked rows are excluded from the score. No inference of mastery.</p>'
 atomic(reports/'Performance.html',result)
 records=[dict(zip(['learner','assessment','question','topic','attempt','status','earned','possible'],[r[0],r[1],r[4],r[5],*r[6:]])) for r in rows]
 atomic(reports/'Evidence.json',json.dumps(records,indent=2))
 return queue,summary,gains
def signature(folder):
 return [(str(p),p.stat().st_size,p.stat().st_mtime_ns) for p in sorted(folder.rglob('*')) if p.is_file() and not p.is_symlink()]
if __name__=='__main__':
 root=Path(__file__).resolve().parents[1]
 ensure(root.name=='Sankofa369-Private' and (root/'Drop').is_dir())
 import msvcrt
 with (root/'Engine'/'run.lock').open('a+b') as lock:
  try:msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
  except OSError:sys.exit()
  last=None
  while True:
   try:
    sig=signature(root/'Drop')
    if sig!=last:
     time.sleep(3)
     if sig==signature(root/'Drop'):
      scan(root);last=sig
      atomic(root/'Status.txt','Updated '+datetime.now().isoformat(timespec='seconds'))
   except Exception:
    atomic(root/'Status.txt','Refresh failed. Do not rely on earlier results.')
    if '--watch' not in sys.argv:raise
   if '--watch' not in sys.argv or (root/'Stop.txt').exists():break
   time.sleep(8)

