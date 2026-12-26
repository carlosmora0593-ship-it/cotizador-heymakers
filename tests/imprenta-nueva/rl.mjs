// La app real en su modo de ejemplo, con la vista nueva encima.
import chromium from '@sparticuz/chromium';import puppeteer from 'puppeteer-core';
export const zz=ms=>new Promise(r=>setTimeout(r,ms));
export async function abre(W=390,H=844,PTO=process.env.PTO||8765,o={}){
const b=await puppeteer.launch({args:chromium.args,executablePath:await chromium.executablePath(),headless:true});
const p=await b.newPage();await p.setViewport({width:W,height:H,deviceScaleFactor:W<700?2:1,hasTouch:W<1100,isMobile:W<700});await p.emulateTimezone('America/Mexico_City');const er=[];p.on('pageerror',e=>er.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))er.push('c: '+m.text().slice(0,200))});
await p.setRequestInterception(true);p.on('request',r=>r.url().includes('127.0.0.1')||r.url().startsWith('data:')||r.url().startsWith('blob:')?r.continue():r.abort());
const U='http://127.0.0.1:'+PTO;
await p.goto(U+'/demo.html',{waitUntil:'domcontentloaded'});await p.evaluate(()=>{sessionStorage.setItem('nuvoor_demo_ok',String(Date.now()));localStorage.setItem('cotizador_tour','1')});
await p.goto(U+'/demo.html?giro=taller',{waitUntil:'domcontentloaded'});await zz(700);await p.evaluate(()=>{const g=document.querySelector('.giro[data-g=taller]');if(g)g.click()});await zz(400);await p.evaluate(()=>document.querySelector('#crea').click());await zz(o.t||6000);
const marco=async()=>{for(let i=0;i<40;i++){const f=p.frames().find(f=>/imprenta\/index/.test(f.url()));if(f){try{if(await f.evaluate(()=>!!window.IM))return f}catch(e){}}await zz(150)}throw Error('sin marco')};
return {b,p,er,marco,U}}
