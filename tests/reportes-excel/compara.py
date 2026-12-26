"""Compara celda por celda el reporte de hoy contra el nuevo y recalcula fórmulas en Python."""
import openpyxl,sys,datetime as D,re
a,b,tipos=sys.argv[1],sys.argv[2],sys.argv[3].split(',')
def n(v,h=''):
    if v is None or v=='' : return ''
    if isinstance(v,D.datetime):
        return v.strftime('%Y-%m-%d %H:%M') if (v.hour or v.minute) else v.strftime('%Y-%m-%d')
    if isinstance(v,D.time): return v.strftime('%H:%M')
    if isinstance(v,(int,float)): return round(float(v),6)
    return str(v).replace('\r\n','\n')
mal=0
for t in tipos:
    va=openpyxl.load_workbook(f'{a}/{t}.xlsx'); nb=openpyxl.load_workbook(f'{b}/{t}.xlsx',data_only=True); nf=openpyxl.load_workbook(f'{b}/{t}.xlsx')
    assert va.sheetnames==nb.sheetnames,(t,va.sheetnames,nb.sheetnames)
    tot=0
    for h in va.sheetnames:
        A=[list(r) for r in va[h].iter_rows(values_only=True)]; W=nb[h]
        he=0
        if len(A)>3 and A[1] and all(x in(None,'') for x in A[1][1:]) and h==va.sheetnames[0] or h=='Horas por día': he=4
        head=[x for x in A[he] if x not in(None,'')]; filas=[r for r in A[he+1:]]
        total=None
        if filas and str(filas[-1][0]).startswith('TOTAL'): total=filas.pop(); 
        while filas and all(x in (None,'') for x in filas[-1]): filas.pop()
        nh=[c.value for c in W[5]]; 
        assert len(nh)==len(head),(t,h,head,nh)
        for i,r in enumerate(filas):
            for j in range(len(head)):
                x=n(r[j]); c=W.cell(6+i,j+1); y=n(c.value); H=str(head[j])
                if nf[h].cell(6+i,j+1).data_type=='f': print('FÓRMULA EN DATO',t,h,c.coordinate); mal+=1
                if H=='Margen %': y=round(y*100,6)
                elif H=='Avance': x=float(x.rstrip('%')); y=round(y*100,6)
                elif H=='Mes': y=y[:7]
                elif H=='¿Resurtir?': x='Resurtir' if x else ''
                elif isinstance(x,str) and isinstance(y,str): 
                    if x.lower()==y.lower() and H in('Estado','OC del cliente','Factura'): y=x
                    if H in('Hora','Apertura','Cierre','Entrada','Salida') and re.match(r'\d:',x): x='0'+x
                tot+=1
                if x!=y: print('DISTINTO',t,h,c.coordinate,H,repr(x),repr(y)); mal+=1
        fin=6+len(filas)
        if filas:
            tr=[c.value for c in W[fin]]
            if total:
                for j,x in enumerate(total):
                    if isinstance(x,(int,float)) and abs(x-(tr[j] or 0))>1e-6: print('TOTAL',t,h,head[j],x,tr[j]); mal+=1
        # nada más después de los datos que el total y el pie
        assert W.max_row<=fin+3,(t,h,W.max_row,fin)
    print(t,tot,"celdas")
print('diferencias',mal)
