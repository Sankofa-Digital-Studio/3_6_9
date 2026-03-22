from pathlib import Path
from docx import Document
from docx.shared import Pt, Inches
from docx.enum.text import WD_PARAGRAPH_ALIGNMENT

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / 'output' / 'doc'
OUT_DIR.mkdir(parents=True, exist_ok=True)
OUT = OUT_DIR / 'Pass_C_Planning_Pack.docx'
SOURCES = [
    ROOT / 'PASS_C_BUILD_SPEC.md',
    ROOT / 'V1_PILOT_PLAN.md',
]

def main():
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.7)
    section.bottom_margin = Inches(0.7)
    section.left_margin = Inches(0.8)
    section.right_margin = Inches(0.8)

    styles = doc.styles
    styles['Normal'].font.name = 'Aptos'
    styles['Normal'].font.size = Pt(10.5)
    for name in ['Heading 1', 'Heading 2', 'Heading 3']:
        styles[name].font.name = 'Aptos'

    p = doc.add_paragraph()
    p.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
    r = p.add_run('Pass C Planning Pack')
    r.bold = True
    r.font.size = Pt(20)

    p = doc.add_paragraph()
    p.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
    r = p.add_run('NSC Maths Sankofa Portal')
    r.italic = True
    r.font.size = Pt(11)

    for src in SOURCES:
        text = src.read_text(encoding='utf-8').splitlines()
        doc.add_page_break()
        for line in text:
            raw = line.rstrip()
            if not raw:
                doc.add_paragraph('')
                continue
            if raw.startswith('### '):
                doc.add_paragraph(raw[4:], style='Heading 3')
                continue
            if raw.startswith('## '):
                doc.add_paragraph(raw[3:], style='Heading 2')
                continue
            if raw.startswith('# '):
                doc.add_paragraph(raw[2:], style='Heading 1')
                continue
            stripped = raw.lstrip()
            if stripped.startswith('- '):
                doc.add_paragraph(stripped[2:], style='List Bullet')
                continue
            parts = stripped.split('. ', 1)
            if len(parts) == 2 and parts[0].isdigit():
                doc.add_paragraph(parts[1], style='List Number')
                continue
            doc.add_paragraph(raw)

    doc.save(OUT)
    print(OUT)

if __name__ == '__main__':
    main()
