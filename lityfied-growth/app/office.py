"""Bounded editable office deliverables. No macros, external links or executable formulas."""
import io,re
from xml.sax.saxutils import escape
from pydantic import BaseModel,Field
from typing import Literal

Format=Literal['docx','xlsx','pptx','pdf']
class Section(BaseModel):
    heading:str=Field(min_length=1,max_length=100)
    body:str=Field(min_length=1,max_length=2000)
class Content(BaseModel):
    title:str=Field(min_length=1,max_length=120)
    sections:list[Section]=Field(max_length=16)
    columns:list[str]=Field(max_length=12)
    rows:list[list[str]]=Field(max_length=150)
def clean(s):
    return ''.join(c for c in s if c in '\n\t\r' or 32<=ord(c)<=0xD7FF or 0xE000<=ord(c)<=0xFFFD or 0x10000<=ord(c)<=0x10FFFF)
def validate(data,fmt):
    d=Content.model_validate(data)
    d.title=clean(d.title)
    for s in d.sections:
        s.heading=clean(s.heading);s.body=clean(s.body)
    if fmt=='xlsx':
        if not d.columns or not d.rows or any(len(c)>100 for c in d.columns) or any(len(r)!=len(d.columns) or any(len(v)>500 for v in r) for r in d.rows):
            raise ValueError('Invalid table dimensions')
        d.columns=[clean(c) for c in d.columns];d.rows=[[clean(v) for v in r] for r in d.rows]
    elif not d.sections:raise ValueError('Missing document sections')
    if fmt=='pptx' and any(len(s.body)>420 for s in d.sections):raise ValueError('Slide text too long')
    return d

def export(data,fmt):
    d=validate(data,fmt);b=io.BytesIO()
    if fmt=='docx':
        from docx import Document
        x=Document();x.add_heading(d.title,0)
        for s in d.sections:
            x.add_heading(s.heading,1)
            for p in s.body.split('\n'):x.add_paragraph(p)
        x.save(b)
    elif fmt=='xlsx':
        from openpyxl import Workbook
        from openpyxl.styles import Font,PatternFill,Alignment
        from openpyxl.utils import get_column_letter
        x=Workbook();w=x.active;w.title='Data';w.freeze_panes='A2'
        for i,row in enumerate([d.columns]+d.rows,1):
            for j,v in enumerate(row,1):
                c=w.cell(i,j)
                if i>1 and re.fullmatch(r'-?(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?',v):
                    c.value=float(v) if '.' in v else int(v)
                else:
                    c.value=v;c.data_type='s' # neutralize formula-like text, including leading '='
                if i==1:c.font=Font(bold=True,color='FFFFFF');c.fill=PatternFill('solid',fgColor='25354B')
                c.alignment=Alignment(vertical='top',wrap_text=True)
        for j in range(1,len(d.columns)+1):w.column_dimensions[get_column_letter(j)].width=24
        w.auto_filter.ref=w.dimensions;x.save(b)
    elif fmt=='pptx':
        from pptx import Presentation
        from pptx.util import Inches,Pt
        x=Presentation();x.slide_width=Inches(13.333);x.slide_height=Inches(7.5)
        slide=x.slides.add_slide(x.slide_layouts[0]);slide.shapes.title.text=d.title;slide.placeholders[1].text='Created with Lityfied'
        for s in d.sections:
            slide=x.slides.add_slide(x.slide_layouts[1]);slide.shapes.title.text=s.heading
            tf=slide.placeholders[1].text_frame;tf.clear();tf.word_wrap=True
            for i,line in enumerate(s.body.split('\n')[:12]):
                p=tf.paragraphs[0] if i==0 else tf.add_paragraph();p.text=line;p.font.size=Pt(22)
        x.save(b)
    elif fmt=='pdf':
        from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont
        pdfmetrics.registerFont(TTFont('LityfiedSans','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
        styles=getSampleStyleSheet()
        for k in ('Title','Heading1','BodyText'):styles[k].fontName='LityfiedSans'
        story=[Paragraph(escape(d.title),styles['Title'])]
        for s in d.sections:
            story.append(Paragraph(escape(s.heading),styles['Heading1']))
            for line in s.body.split('\n'):
                if line.strip():story.append(Paragraph(escape(line),styles['BodyText']))
            story.append(Spacer(1,10))
        SimpleDocTemplate(b).build(story)
    else:raise ValueError('Unsupported output format')
    return b.getvalue()
