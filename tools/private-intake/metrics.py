from pathlib import Path
from collections import defaultdict
from html import escape
from datetime import date,datetime
from math import isfinite
import sys,re
import openpyxl as xl
from openpyxl.styles import Font,PatternFill
from openpyxl.worksheet.datavalidation import DataValidation
from docx import Document
root=Path(__file__).resolve().parent
cols='Learner Assessment Date Type Question Topic Attempt Status Earned Possible'.split()
guide=[
('1. Collect the latest work','Start with one recent exercise and one test from the same class. Include the question papers, memo or rubric, dates, maximum marks and anonymised marked scripts or a markbook. Existing PDFs, clear photos and spreadsheets are welcome. Keep each page linked to its assessment and learner code.'),
('2. Protect identities','Use stable codes such as L001 across both sets. Remove names, IDs, school identifiers, contact details, faces, signatures and identifying filenames or metadata. Keep the code key separately. Share only material you are authorised to use. Never include recovery codes. Use a private local folder outside any repository.'),
('3. Reconcile marks','The workbook is optional. Enter one row per learner, assessment, question and attempt. Use unique assessment codes, ISO dates, and attempt 1 for the original. Marked requires a score including genuine zero. Leave Earned empty for Absent, Pending or Missing. Enter Possible for all rows. Include expected rows for complete coverage. Use Total only if question marks are unavailable and never mix it with breakdowns.'),
('4. Review results','Check transcription against the memo and reconcile question sums to the marked total. Flag illegible or disputed marks for lecturer review. Coverage is marked rows divided by supplied first-attempt rows. Points earned divided by possible points uses marked rows only. Compare retries only on matched questions. Do not infer a misconception or progression from a low score alone.'),
('5. Lecturer discussion','Ask “Which step did you feel unsure about? Show me where you checked it.” Compare the working on two different questions before suggesting targeted practice. Model one example, ask for a fresh independent attempt and revisit it later. Keep reflections private. No automatic ELIM or Level placement.')]
def setup():
 w=xl.Workbook(); s=w.active;s.title='Marks';s.append(cols);s.freeze_panes='B2'
 for c in s[1]:
  c.font=Font(color='FFFFFF',bold=True);c.fill=PatternFill('solid',fgColor='164E63');s.column_dimensions[c.column_letter].width=24 if c.column==6 else 17
 for col,choices in [('D','Exercise,Test,Exam,Other'),('H','Marked,Absent,Pending,Missing')]:
  v=DataValidation(type='list',formula1='"'+choices+'"',showErrorMessage=True);s.add_data_validation(v);v.add(col+'2:'+col+'10000')
 s.auto_filter.ref='A1:J10000'
 w.save(root/'Blank.xlsx')
 for l,a,t,q,n,status,x,m in [('L001','E1','Exercise','Q1',1,'Marked',2,4),('L001','E1','Exercise','Q1',2,'Marked',4,4),('L002','E1','Exercise','Q1',1,'Absent',None,4),('L001','T1','Test','Q2',1,'Marked',6,6),('L002','T1','Test','Q2',1,'Marked',0,6),('L003','T1','Test','Q2',1,'Pending',None,6)]:
  s.append([l,a,'2026-05-0'+str(1 if a=='E1' else 3),t,q,'Factorisation',n,status,x,m])
 w.save(root/'Synthetic.xlsx')
 d=Document();d.add_heading('369 | Assessment intake',0);d.add_heading('Contents',1)
 for h,b in guide:d.add_paragraph(h)
 for h,b in guide:d.add_heading(h,1);d.add_paragraph(b)
 d.save(root/'Guide.docx')
 (root/'Guide.md').write_text('# 369 assessment intake\n\n'+'\n\n'.join('## '+h+'\n\n'+b for h,b in guide)+'\n\nRun locally with Python and openpyxl using `python metrics.py Batch.xlsx`. The aggregate HTML is written beside the workbook. Keep both private.',encoding='utf8')
def check(ok,i):
 if not ok:raise ValueError('Check row '+str(i))
def compute(rows):
 records={};spec={};kinds={};groups=defaultdict(list); formats={}
 for i,row in enumerate(rows,2):
  if all(v is None for v in row):continue
  check(len(row)==10,i)
  l,a,d,t,q,g,n,s,x,m=row
  check(re.fullmatch(r'L[0-9]{3,8}',str(l)) and all(isinstance(v,str) and v.strip()==v and v and not v.startswith('=') for v in [a,q,g]),i)
  if isinstance(d,datetime):d=d.date()
  if isinstance(d,str):d=date.fromisoformat(d)
  check(isinstance(d,date) and t in ['Exercise','Test','Exam','Other'] and type(n)==int and n>=1,i)
  num=lambda v:type(v) in (int,float) and isfinite(v)
  check(num(m) and m>0 and ((s=='Marked' and num(x) and 0<=x<=m) or (s in ['Absent','Missing','Pending'] and x is None)),i)
  k=(l,a,q,n)
  check(k not in records and spec.setdefault((a,q),(g,m))==(g,m) and kinds.setdefault(a,t)==t and formats.setdefault(a,q.lower()=='total')==(q.lower()=='total'),i)
  records[k]=(i,d,t,g,s,x,m)
 check(records,2)
 gains=[]
 for (l,a,q,n),(i,d,t,g,s,x,m) in records.items():
  if n>1:
   base=records.get((l,a,q,1));check(base and base[1]<=d,i)
   if s=='Marked' and base[4]=='Marked' and not any(key[:3]==(l,a,q) and key[3]>n and val[4]=='Marked' for key,val in records.items()):gains.append(100*(x-base[5])/m)
   continue
  for label in ['All first attempts','Assessment · '+a+' · '+t,'Topic · '+g,'Question · '+a+' / '+q]:
   groups[label].append((l,s,x,m))
 result=[]
 for label,items in groups.items():
  scored=[v for v in items if v[1]=='Marked'];earned=sum(v[2] for v in scored);possible=sum(v[3] for v in scored)
  result.append([label,len(set(v[0] for v in items)),str(len(scored))+'/'+str(len(items)),f'{earned:g}/{possible:g}',f'{100*earned/possible:.1f}%' if possible else '—']+[sum(v[1]==s for v in items) for s in ['Absent','Pending','Missing']])
 return result,gains
def read(p):
 s=xl.load_workbook(p,read_only=True)['Marks'];r=s.values
 if list(next(r))!=cols:raise ValueError('Use the original headings')
 return list(r)
def report(p):
 data,gains=compute(read(p))
 title='369 · '+('Synthetic example' if p.name=='Synthetic.xlsx' else 'Private batch review')
 h='<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:5%;font:17px/1.55 system-ui;color:#153449}div{overflow:auto}table{border-collapse:collapse;width:100%}td,th{padding:.7em;text-align:left;border-bottom:1px solid #bed4da}th{background:#164e63;color:white}tr:nth-child(even){background:#edf7f5}</style><h1>'+title+'</h1><p>First attempts only · Unmarked rows excluded from points. Coverage uses supplied rows.</p><div><table><tr>'+''.join('<th>'+v+'</th>' for v in ['Group','Learners','Marked','Points','Score','Absent','Pending','Missing'])+'</tr>'
 for row in data:h+='<tr>'+''.join('<td>'+escape(str(v))+'</td>' for v in row)+'</tr>'
 h+='</table></div><h2>Retry change</h2><p>'+ (f'{sum(gains)/len(gains):+.1f} percentage points on average across {len(gains)} matched learner-question pairs.' if gains else 'No matched retries.')+' First to latest marked attempt on the same question. This does not establish independent mastery.</p>'
 for a,b in guide:h+='<h3>'+a+'</h3><p>'+b+'</p>'
 p.with_suffix('.metrics.html').write_text(h,encoding='utf8')
if __name__=='__main__':
 if sys.argv[1]=='--example':
  setup();p=root/'Synthetic.xlsx';rows=read(p);data,gains=compute(rows)
  assert data[0][1:]==[3,'3/5','8/16','50.0%',1,1,0] and gains==[50]
  for bad in [rows+[rows[0]],rows[1:], [(*rows[0][:8],5,4)], [(*rows[0][:8],None,4)], [(*rows[2][:8],0,4)]]:
   try:compute(bad)
   except ValueError:continue
   raise AssertionError()
  print('Synthetic metrics and five rejection checks passed')
 else:p=Path(sys.argv[1])
 report(p)
