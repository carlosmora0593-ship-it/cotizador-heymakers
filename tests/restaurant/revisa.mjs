/* Corre dentro de la página: desbordes, contraste, letra chica, sombras, degradados y movimientos de adorno. La usan etapa-2 y etapa-5. */
export function revisa(){
  const r=[],W=innerWidth,ve=e=>{const b=e.getBoundingClientRect();return e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&b.width>1&&b.height>1;};
  if(document.documentElement.scrollWidth>W+1)r.push('se desborda '+(document.documentElement.scrollWidth-W)+' px');
  const cv=revisa.cv||(revisa.cv=document.createElement('canvas').getContext('2d',{willReadFrequently:true})),rgb=c=>{cv.clearRect(0,0,1,1);cv.fillStyle='#000';cv.fillStyle=c;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255];};
  const L=c=>{const f=c.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});return .2126*f[0]+.7152*f[1]+.0722*f[2];},sobre=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1);
  const vistos=new Set(),raiz=[...document.querySelectorAll('.modal:not([hidden])')].filter(ve).pop()||document.body;
  for(const e of raiz.querySelectorAll('*')){
    if(!ve(e)||e.closest('svg,.nvAdImage,.lpAnunPieza,.npk,canvas,#red47,.decor'))continue;const c=getComputedStyle(e),b=e.getBoundingClientRect(),de=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(/\s+/).slice(0,3).join('.'):''),q=(e.id||e.className?'':de(e.parentElement)+'>')+de(e);
    const flota=e.closest('.modal,.lpPop,#toast,#barra,.lpSheet');
    if(!flota&&/\d{2,}px/.test(c.boxShadow.replace(/rgba?\([^)]*\)/g,''))&&!/inset/.test(c.boxShadow)&&!/, 0\)$/.test(c.boxShadow))r.push('sombra en '+q);
    if(/gradient/.test(c.backgroundImage)&&b.width>60&&b.height>30&&!/croquis|nvEsq/.test(q))r.push('degradado en '+q);
    if(c.animationName!=='none'&&!/r27|nvp|npk/.test(c.animationName))r.push('animación '+c.animationName+' en '+q);
    const txt=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());if(!txt||e.disabled||e.closest(':disabled,[aria-disabled=true],[inert]'))continue;
    if(b.right>W+2&&!e.closest('.tbl-wrap,.personalHubTabs,.lpSubnav,.pfDias,[style*=overflow],.lpCatsFila'))  {let s=e.parentElement,corre=false;while(s&&s!==document.body){if(/auto|scroll|hidden/.test(getComputedStyle(s).overflowX)){corre=true;break;}s=s.parentElement;}if(!corre)r.push('se sale '+q);}
    let fondo=null,capas=[],s=e,op=1;while(s){const k=getComputedStyle(s);op*=+k.opacity;if(/gradient|url/.test(k.backgroundImage)&&s!==document.body&&s!==document.documentElement){fondo='img';break;}const g=rgb(k.backgroundColor);if(g[3]>0){capas.push(g);if(g[3]>=.99)break;}s=s.parentElement;}
    if(fondo==='img')continue;let f=[255,255,255,1];for(const g of capas.reverse())f=sobre(g,f);let col=rgb(c.color);col[3]*=op;col=sobre(col,f);const l1=L(col),l2=L(f),ra=(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05),px=parseFloat(c.fontSize),min=px>=24||(px>=18.6&&+c.fontWeight>=700)?3:4.5;
    if(!e.matches('option')&&/[\p{L}\d]/u.test(e.textContent)&&ra<min-.05){const id=q+e.textContent.trim().slice(0,20);if(!vistos.has(id)){vistos.add(id);r.push('contraste '+ra.toFixed(1)+' en '+q+' «'+e.textContent.trim().slice(0,24)+'»');}}
    if(px<11.5&&!e.closest('.croquis,.menuPhotoPick'))r.push('letra de '+px+' px en '+q);
  }
  return [...new Set(r)].slice(0,60);
}
