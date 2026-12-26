"""LibreOffice recalcula todo; se compara con el resultado que ya traía cada fórmula."""
import openpyxl,sys,subprocess,os,glob
d=sys.argv[1]; o=d+'/recalc'; os.makedirs(o,exist_ok=True)
fs=sorted(glob.glob(d+'/*.xlsx'))
import zipfile,re,shutil
sv=o+'/sinvalor'; shutil.os.makedirs(sv,exist_ok=True); fz=[]
for f in fs:   # se quitan los resultados guardados para obligar el recálculo
    z=zipfile.ZipFile(f); g=sv+'/'+os.path.basename(f); w=zipfile.ZipFile(g,'w',zipfile.ZIP_DEFLATED); fz.append(g)
    for i in z.namelist():
        x=z.read(i)
        if i.startswith('xl/worksheets/sheet'): x=re.sub(rb'(</f>)<v>[^<]*</v>',rb'\1',x)
        w.writestr(i,x)
    w.close()
subprocess.run(['soffice','-env:UserInstallation=file:///tmp/lo_rc','--headless','--convert-to','xlsx:Calc MS Excel 2007 XML','--outdir',o]+fz,capture_output=True,timeout=100)
n=m=0
for f in fs:
    F=openpyxl.load_workbook(f);V=openpyxl.load_workbook(f,data_only=True);R=openpyxl.load_workbook(o+'/'+os.path.basename(f),data_only=True)
    for s in F.sheetnames:
        for row in F[s].iter_rows():
            for c in row:
                if c.data_type=='f':
                    n+=1;a=V[s][c.coordinate].value;b=R[s][c.coordinate].value
                    if a is None or b is None or abs(float(a)-float(b))>1e-6: m+=1;print(f,s,c.coordinate,c.value,a,b)
print(n,'fórmulas,',m,'distintas')
