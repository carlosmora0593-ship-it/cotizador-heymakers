# Archivos de ejemplo como los que manda un cliente. Uso: python3 ejemplos.py carpeta
from reportlab.pdfgen import canvas
from reportlab.lib.units import mm,cm
from reportlab.lib.utils import ImageReader
import numpy as np, io
from PIL import Image
import pypdf
from pypdf.generic import RectangleObject
import sys,os
O=sys.argv[1].rstrip('/')+'/'; os.makedirs(O,exist_ok=True)
def foto(w,h,f='JPEG'):
    y,x=np.mgrid[0:h,0:w]; a=np.stack([(x/w*200+30),(y/h*160+60),200-(x/w*90)],-1)+np.random.randint(-9,9,(h,w,3)); im=Image.fromarray(a.clip(0,255).astype('uint8')); b=io.BytesIO(); im.save(b,f,quality=88); b.seek(0); return b
# 1 tarjeta: 9x5, sangrado 3 mm, marcas afuera, 2 caras, CMYK
W,H=(90+20)*mm,(50+20)*mm
c=canvas.Canvas(O+'tarjeta.pdf',pagesize=(W,H))
for k in (0,1):
    m=10*mm; c.setFillColorCMYK(*((.95,.8,.2,.1) if k==0 else (0,.05,.1,0))); c.rect(m-3*mm,m-3*mm,96*mm,56*mm,stroke=0,fill=1)
    c.setFillColorCMYK(0,0,0,0 if k==0 else .9); c.setFont('Helvetica-Bold',18); c.drawCentredString(W/2,H/2,'Taller Ejemplo' if k==0 else 'Vuelta 555 000 0000')
    c.setStrokeColorCMYK(0,0,0,1); c.line(m,0,m,5*mm); c.line(0,m,5*mm,m)
    c.showPage()
c.save()
r=pypdf.PdfReader(O+'tarjeta.pdf'); w=pypdf.PdfWriter()
for p in r.pages:
    m=float(10*mm); p.trimbox=RectangleObject([m,m,m+90*mm,m+50*mm]); p.bleedbox=RectangleObject([m-3*mm,m-3*mm,m+93*mm,m+53*mm]); w.add_page(p)
w.write(O+'tarjeta.pdf')
# 2 lona con foto pobre 100x50cm foto 1000 px
c=canvas.Canvas(O+'lona-foto.pdf',pagesize=(100*cm,50*cm)); c.drawImage(ImageReader(foto(1000,500)),0,0,100*cm,50*cm); c.setFont('Helvetica-Bold',150); c.setFillColorRGB(1,1,1); c.drawCentredString(50*cm,22*cm,'GRAN APERTURA'); c.save()
c=canvas.Canvas(O+'lona-buena.pdf',pagesize=(100*cm,50*cm)); c.drawImage(ImageReader(foto(5000,2500)),0,0,100*cm,50*cm); c.save()
# 3 girado
c=canvas.Canvas(O+'g.pdf',pagesize=(20*cm,30*cm)); c.setFillColorCMYK(.9,.2,0,0); c.rect(0,0,20*cm,30*cm,stroke=0,fill=1); c.setFillColorRGB(1,1,1); c.saveState(); c.translate(10*cm,15*cm); c.rotate(90); c.setFont('Helvetica-Bold',60); c.drawCentredString(0,0,'ARRIBA'); c.restoreState(); c.save()
w=pypdf.PdfWriter(); p=pypdf.PdfReader(O+'g.pdf').pages[0]; p.rotate(90); w.add_page(p); w.write(O+'girado.pdf')
# 4 candados
for n,u in (('protegido.pdf',''),('contrasena.pdf','abc')):
    w=pypdf.PdfWriter(clone_from=O+'lona-buena.pdf' if n[0]=='c' else O+'tarjeta.pdf'); w.encrypt(u,'due'); w.write(O+n)
# 5 .ai con fondo transparente
c=canvas.Canvas(O+'logo.ai',pagesize=(12*cm,8*cm)); c.setFillColorCMYK(.9,.1,.3,0); c.circle(6*cm,4*cm,3.4*cm,stroke=0,fill=1); c.setFillColorRGB(1,1,1); c.setFont('Helvetica-Bold',40); c.drawCentredString(6*cm,3.5*cm,'LOGO'); c.save()
c=canvas.Canvas(O+'sin-pdf.ai'); c.drawString(50,700,'This is an Adobe® Illustrator® File that was'); c.drawString(50,680,'saved without PDF Content.'); c.save()
open(O+'logo.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><rect width="120" height="80" rx="10" fill="#1b9aaa"/><circle cx="60" cy="40" r="25" fill="#fff"/></svg>')
import os
open(O+'cliente.cdr','wb').write(b'RIFF1234CDRDvrsn'+os.urandom(300000)); open(O+'gorra.dst','wb').write(b'LA:gorra'+os.urandom(9000)); open(O+'folleto.psd','wb').write(b'8BPS'+os.urandom(3000000))
open(O+'pesado.pdf','wb').write(b'%PDF-1.4\n'+os.urandom(21*1048576)); open(O+'roto.pdf','wb').write(b'%PDF-1.4\n'+os.urandom(4000)); open(O+'virus.exe','wb').write(b'MZ'+os.urandom(500)); open(O+'vacio.pdf','wb').write(b'')
im=Image.new('RGBA',(4000,3000),(0,0,0,0)); 
from PIL import ImageDraw
d=ImageDraw.Draw(im); d.ellipse((300,300,3700,2700),fill=(240,90,40,255)); 
a=np.array(im); n=np.random.randint(-20,20,a.shape[:2]); a[...,0]=np.where(a[...,3]>0,(a[...,0]+n).clip(0,255),0); Image.fromarray(a).save(O+'playera.png')
c=canvas.Canvas(O+'cuatro.pdf',pagesize=(21.6*cm,27.9*cm))
for k in range(4): c.setFont('Helvetica-Bold',200); c.drawCentredString(10.8*cm,12*cm,str(k+1)); c.showPage()
c.save(); os.remove(O+'g.pdf')
