import intake, tempfile, pathlib, shutil, docx
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
 r=Path(tmp)
 for d in ['Drop','Reports','Review','Drop/Memos']:(r/d).mkdir()
 f=r/'Drop'/'Secret_Name.csv'
 h='Student ID,Name,Assessment,Question,Topic,Score,Possible,Attempt,Date\n'
 f.write_text(h+'ID100,Secret Name,April,Q1,Algebra,2,4,1,2026-04-01\nID100,Secret Name,April,Q1,Algebra,4,4,2,2026-04-02\nID200,Someone,April,Q1,Algebra,0,4,1,2026-04-01\n')
 shutil.copy(f,r/'Drop'/'copy.csv')
 (r/'Drop'/'scan.png').write_bytes(b'no marks')
 (r/'Drop'/'Memos'/'key.csv').write_text(h)
 queue,s,g=intake.scan(r)
 assert s[0][4]=='25.0%' and g==[50] and len(queue)==4
 assert {x[1] for x in queue}=={'Reference only','Review required','Parsed · 3','Duplicate excluded'}
 def evidence():return (r/'Reports'/'Evidence.json').read_text()
 original=evidence()
 for p in (r/'Reports').iterdir():
  assert not any(x in p.read_text(encoding='utf8') for x in ['ID100','Secret','Someone','April','Algebra','copy.csv'])
 intake.scan(r);assert evidence()==original
 (r/'Drop'/'conflict.csv').write_text(h+'ID100,Secret Name,April,Q1,Algebra,1,4,1,2026-04-01\n')
 assert not intake.scan(r)[1] and evidence()=='[]'
 assert len(intake.parse(Path(__file__).with_name('Synthetic.xlsx').read_bytes(),'.xlsx',lambda k,v:k+v))==6
 d=docx.Document();t=d.add_table(rows=2,cols=3)
 for c,v in zip(t._cells,['Name','Test','Score','Private','A','5/8']):c.text=v
 d.save(r/'fake.docx')
 assert intake.parse((r/'fake.docx').read_bytes(),'.docx',lambda k,v:k+v)[0][-2:]==(5,8)
 print('PASS: CSV, XLSX, DOCX, stable aliases, no original labels, zero, retries, review, memo, duplicate, conflict')

import pymupdf
pdf=pymupdf.open()
page=pdf.new_page()
for i in range(4):page.draw_line((50+100*i,50),(50+100*i,110))
for j in range(3):page.draw_line((50,50+30*j),(350,50+30*j))
for i,text in enumerate(['Name','Test','Score','Example','A','4/5']):
 page.insert_text((55+100*(i%3),70+30*(i//3)),text)
assert intake.parse(pdf.tobytes(),'.pdf',lambda k,v:k+v)[0][-2:]==(4,5)
print('PDF table passed')
