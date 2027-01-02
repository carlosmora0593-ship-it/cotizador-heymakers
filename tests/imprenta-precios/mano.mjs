// Cuenta a mano: sólo lee los precios del catálogo. No usa ninguna función de la app.
export const r2=v=>Math.round((v+Number.EPSILON*Math.sign(v)*100)*100)/100;
const $=v=>'$'+v.toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2}), f=(v,d=4)=>String(+v.toFixed(d));
/* acomodo: se colocan una por una en renglones del ancho útil */
export function rollo(w,h,q,R,or,sep,arr){ let mejor=null; for(const [a0,l] of [[w,h],[h,w]]){ let util=R-2*or,a=a0,tr=1; if(a0>util+1e-9){tr=Math.ceil(a0/util);a=a0/tr}
  let por=0,x=0; if(tr>1)por=1; else {while(x+a<=util+1e-9){por++;x+=a+sep}} const pz=Math.ceil(q)*tr; let filas=0,pon=0; if(por===1)filas=pz; else while(pon<pz){pon+=por;filas++}
  const largo=filas*l+(filas-1)*sep+arr, m2=largo*R; if(!mejor||m2<mejor.m2-1e-9)mejor={R,largo,m2,por,filas,tr} } return mejor }
export function hoja(w,h,W,H,or,sep){ let m=0; for(const [a,l] of [[w,h],[h,w]]){ let c=0,x=or; while(x+a<=W-or+1e-9){c++;x+=a+sep} let r=0,y=or; while(y+l<=H-or+1e-9){r++;y+=l+sep} m=Math.max(m,c*r)} return m }
const ANCHO={a30:.3,a60:.6,p61:.61,p111:1.11,p162:1.62},HOJA={carta:[21.6,27.9],oficio:[21.6,35.6],doble:[27.9,43.2],t1117:[27.9,43.2],t1218:[30.5,45.7],t1319:[33,48.3],f170:[21.6,27.9],sg500:[21.6,27.9],sg1000:[27.9,43.2]};
const UN={m2:'m²',ml:'m',hoja:'hojas',pieza:'pzas'};
/* pr: el producto del catálogo; st: lo que se escogió; rig: láminas del inventario */
export function mano(pr,st,arch,rig){
  const T=[]; let tot=0; const suma=(t,m)=>{T.push(t+' = '+$(m));tot+=m};
  const G=pr.grupos.concat([arch]), ve=g=>!g.si||(G.some(x=>x.id===g.si.g)&&ve(G.find(x=>x.id===g.si.g))&&(g.si.es?st.sel[g.si.g]===g.si.es:st.sel[g.si.g]!==g.si.no)), op=g=>(g.ops||[]).find(o=>String(o.id)===String(st.sel[g.id]));
  const vis=G.filter(ve), k=pr.medida==='cm'?.01:1, w=(+st.w||0)*k,h=(+st.h||0)*k,A=w*h; let q=+st.q||0;
  const bg=vis.filter(g=>g.modo==='base').map(op).filter(Boolean).pop()||{p:0}; const cobro=bg.cobro||pr.cobro; let pb=+bg.p; let mult='';
  for(const g of vis){ if(g.modo==='x'){const o=op(g);if(o&&+o.p!==1){pb*=+o.p;mult+=' × '+o.p}} if(g.tipo==='num'&&g.por==='base'){const v=+st.num[g.id]||0;pb*=v;mult+=' × '+v+' '+g.uni} }
  if(pr.rigido){ suma(bg.nom+': '+f(A)+' m² × '+q+' × '+$(+bg.p),A*q*bg.p);
    const L=rig.find(r=>r.rig.mat===st.rmat.mat&&+r.rig.esp===+st.rmat.esp); const por=hoja(w,h,(+L.rig.w||122)/100,(+L.rig.h||244)/100,.005,.004), lam=Math.ceil(q/por-1e-9), m2=st.rcobra==='completo'?lam*(+L.rig.w||122)*(+L.rig.h||244)/1e4:A*q;
    suma(L.nombre+': '+f(m2)+' m² × '+$(+L.rig.pm2),m2*L.rig.pm2);
    for(const g of vis){ if(g.tipo==='capa'){const c=st.capas[g.id];if(!c||!c.on)continue;let a=(+c.w>0?c.w*k:w)*(+c.h>0?c.h*k:h);if(a>A)a=A;suma(g.nom+': '+f(a)+' m² × '+(c.n||1)+' × '+q+' × '+$(+g.p),a*(c.n||1)*q*g.p)}
      const o=op(g); if(!o||!+o.p)continue; if(g.modo==='perim')suma(o.nom+': '+f(2*(w+h))+' m × '+q+' × '+$(+o.p),2*(w+h)*q*o.p); if(g.modo==='pedido')suma(o.nom,+o.p); if(g.modo==='porUnidad')suma(o.nom+': '+q+' × '+$(+o.p),q*o.p); if(g.modo==='porM2')suma(o.nom+': '+f(A*q)+' m² × '+$(+o.p),A*q*o.p) }
    return {tot,T,q} }
  let m2=0,roll=null;
  if(cobro==='m2'){ if(st.cobroM2==='rollo'){ let R=(pr.rollos||[]).slice(); if(st.rolloFijo)R=[+st.sel.rollo]; for(const r of R){const a=rollo(w,h,q,r,pr.orilla,pr.sep,.1);if(!roll||a.m2<roll.m2-1e-9)roll=a} m2=roll.m2 } else m2=A*q;
    const c=Math.max(m2,+pr.minPieza||0); suma(bg.nom+mult+': '+(roll?roll.R+' × '+f(roll.largo)+' m = ':f(w)+' × '+f(h)+' × '+q+' = ')+f(m2)+' m²'+(c>m2?', mínimo '+c+' m²':'')+' × '+$(pb),c*pb) }
  else { let n=q,nota=''; const so=cobro==='ml'?ANCHO[bg.id]||bg.r:null, ho=cobro==='hoja'?bg.hw||HOJA[bg.id]||pr.hojaCm:null;
    if(st.arm&&st.arm.on&&(so||ho)){ const a=st.arm,pw=a.w/100,ph=a.h/100; let us; if(so){us=rollo(pw,ph,a.n,so,pr.orilla??.01,pr.sep??.005,.02).largo}else us=a.n/hoja(pw,ph,ho[0]/100,ho[1]/100,.005,.003);
      const min=cobro==='ml'?(pr.armMin??.5):(pr.armMinHoja??1); n=a.cobra==='completo'?Math.max(Math.ceil(us-1e-9),min):Math.max(Math.ceil(us*100-1e-6)/100,min); nota=' ('+a.n+' piezas de '+a.w+' × '+a.h+' cm usan '+f(us)+')' } q=n;
    suma(bg.nom+mult+': '+f(n)+' '+UN[cobro]+nota+' × '+$(pb),n*pb) }
  for(const g of vis){ if(g.modo==='base'||g.modo==='x'||g.modo==='rollo')continue;
    if(g.tipo==='num'){ if(g.por==='base')continue; const v=+st.num[g.id]||0; if(!v)continue; if(g.por==='unidad')suma(g.nom+': '+v+' × '+f(q)+' × '+$(+g.p),v*q*g.p); else suma(g.nom+': '+v+' × '+$(+g.p),v*g.p); continue }
    if(g.tipo==='capa'){const c=(st.capas||{})[g.id];if(!c||!c.on)continue;let a=(+c.w>0?c.w*k:w)*(+c.h>0?c.h*k:h);if(a>A)a=A;suma(g.nom+': '+f(a)+' m² × '+(c.n||1)+' × '+q+' × '+$(+g.p),a*(c.n||1)*q*g.p);continue}
    const o=op(g); if(!o||!+o.p)continue; const m=o.m||g.modo; let n=1; if(g.porN){const gg=vis.find(x=>x.id===g.porN),oo=gg&&op(gg);n=oo&&oo.n||1}
    if(m==='porM2'){const mm=(g.id==='inst'||g.id==='retiro')?A*q:m2;suma(g.nom+' '+o.nom+': '+f(mm)+' m² × '+$(+o.p),mm*n*o.p)}
    else if(m==='perim'){const L=o.lados==='ab'?2*w:2*(w+h);suma(g.nom+' '+o.nom+': '+f(L)+' m × '+q+' × '+$(+o.p),L*q*o.p)}
    else if(m==='porUnidad')suma(g.nom+' '+o.nom+': '+f(q)+(n>1?' × '+n:'')+' × '+$(+o.p),q*n*o.p);
    else if(m==='pedido')suma(g.nom+' '+o.nom+(n>1?' × '+n:''),n*o.p) }
  if(pr.minPedido&&q>0&&tot>0&&tot<pr.minPedido){T.push('mínimo por pedido '+$(+pr.minPedido));tot=+pr.minPedido}
  return {tot,T,q,roll,m2};
}
