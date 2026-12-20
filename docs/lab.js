'use strict';
const el = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
let zh = query.has('lang') ? query.get('lang') === 'zh' : navigator.language.startsWith('zh');
let near = query.get('view') === 'detail';
let mobile = innerWidth < 600;
const t = (en, cn) => zh ? cn : en;
const blue = '#007abb', sky = '#2faee2', wine = '#9f2951', gold = '#dc9115';
const ink = '#172f43', muted = '#476177', fine = '#d8e8f2';
const align = v => Math.round(v * 100) / 100;
const signed = (v,d=2) => (v > 0 ? '+' : '') + v.toFixed(d).replace('-', '−');
const clamp = (v,lo,hi) => Math.max(lo, Math.min(v,hi));
const line = (x1,y1,x2,y2,stroke=fine,w=1,dash='') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${w}" stroke-dasharray="${dash || 'none'}"/>`;
const txt = (x,y,s,color=muted,anchor='middle',size=14,weight=500) =>
  `<text x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}">${s}</text>`;
const path = (points,stroke,w=1.5,fill='none',extra='') =>
  `<path d="M${points.map(p=>p.map(align).join(',')).join(' L')}" stroke="${stroke}" stroke-width="${w}" fill="${fill}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
const circle = (x,y,r,color,stroke='none',w=1) =>
  `<circle cx="${align(x)}" cy="${align(y)}" r="${r}" fill="${color}" stroke="${stroke}" stroke-width="${w}"/>`;
const wrap = (w,h,art,alt) =>
  `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${alt}" viewBox="0 0 ${w} ${h}">${art}</svg>`;
function plot(id,w,h,art){
  el(id).innerHTML = wrap(w,h,art,el(id==='bench'?'traceTitle':id==='detail'?'chart2':'chart1').textContent);
}
function metric(title,value,unit='',cls=''){
  return `<div><dt>${title}</dt><dd class="${cls}">${value}<small>${unit}</small></dd></div>`;
}
function legend(...items) {
  return items.map(([color,name,style=''])=>`<span><i style="--c:${color}" class="${style}"></i>${name}</span>`).join('');
}
function icon(name){
  const d={save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',share:'M9 15l6-6M10 6l2-2a5 5 0 1 1 7 7l-2 2M14 18l-2 2a5 5 0 1 1-7-7l2-2',
    reset:'M4 4v6h6M4 10a8.5 8.5 0 1 1 1.6 7',play:'M6 3v18l14-9Z',pause:'M6 4h3v16H6zM15 4h3v16h-3z',
    focus:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0'}[name];
  return `<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" fill="${['play','pause'].includes(name)?'currentColor':'none'}"><path d="${d}"/></svg>`;
}
function control(place, id, label, min, max, step, presets=[]) {
  const choices=presets.map(([value,text,c])=>`<button data-value="${value}">${c?'<i class="dot" style="--c:'+c+'"></i>':''}${text}</button>`).join('');
  el(place).innerHTML=`<div class="input-title"><label for="${id}">${label}</label><output for="${id}" id="${id}Out"></output></div>
   <input type="range" id="${id}" min="${min}" max="${max}" step="${step}">
   ${choices?'<div class="presets">'+choices+'</div>':'<div class="ticks"><span>'+min+'</span><span>'+max+'</span></div>'}`;
  el(id).oninput=e=>change(id,Number(e.target.value));
  el(place).querySelectorAll('button').forEach(b=>b.onclick=()=>change(id,Number(b.dataset.value)));
}
function read(id,value,text) {
  const node=el(id);
  node.value=value;
  node.style.setProperty('--progress', (value-node.min)/(node.max-node.min)*100+'%');
  el(id+'Out').value=text;
  node.setAttribute('aria-valuetext',text);
  node.parentNode.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',Math.abs(Number(b.dataset.value)-value)<1e-7));
}
function param(key,fallback,min,max){
  const v=query.get(key);
  return v!==null && v.trim() && Number.isFinite(Number(v)) ? clamp(Number(v),min,max) : fallback;
}
function download(name,head,rows){
  const csv=[head,...rows.map(r=>r.join(','))].join('\n')+'\n';
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  const a=document.createElement('a');
  a.href=url; a.download=name+'.csv'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function chartInput(map) {
  const box=el('interactive');
  const set=e=>{
    const area=box.firstElementChild.getBoundingClientRect();
    map(clamp((e.clientX-area.left)/area.width,0,1));
  };
  box.onpointerdown=e=>{box.setPointerCapture(e.pointerId); set(e);};
  box.onpointermove=e=>{if(box.hasPointerCapture(e.pointerId))set(e);};
}
function startLab(isCurve) {
  document.documentElement.lang=zh?'zh-CN':'en';
  el('sibling').href='https://richard-2718.github.io/'+(isCurve?'ofdr-range-demo':'curve-reconstruction-demo')+'/?lang='+(zh?'zh':'en');
  el('sibling').textContent=isCurve?t('OFDR lab ↗','光纤测距 ↗'):t('3D curves ↗','曲线重建 ↗');
  el('lang').textContent=zh?'English':'中文';
  el('lang').onclick=()=>{zh=!zh;init();};
  el('csv').innerHTML=icon('save')+t('Export CSV','导出 CSV');
  el('share').innerHTML=icon('share')+t('Copy link','复制链接');
  el('share').onclick=async()=>{
    const url=new URL(location.href);
    const data=Object.fromEntries(Object.entries(state).map(([k,v])=>[k,v]));
    url.search=new URLSearchParams({...data,lang:zh?'zh':'en',view:near?'detail':'full'});
    try {await navigator.clipboard.writeText(url.href);
      el('share').textContent=t('Link copied','已复制');
      setTimeout(()=>el('share').innerHTML=icon('share')+t('Copy link','复制链接'),1800);
    } catch {window.prompt(t('Copy these settings','复制当前参数链接'),url.href);}
  };
  el('adjust').textContent=t('Parameters','参数调节');
  document.title=el('title').textContent+' · Optics Lab';
  el('reset').innerHTML=icon('reset')+t('Reset','重置');
  el('reset').onclick=()=>{state={...defaults};near=false;init();};
  el('wide').onclick=()=>{near=false;render();};
  el('near').onclick=()=>{near=true;render();};
  el('about').textContent=t('Model and assumptions','模型与适用范围');
}
function viewSwitch(){
  el('wide').setAttribute('aria-pressed',!near);
  el('near').setAttribute('aria-pressed',near);
}
window.addEventListener('resize',()=>{const m=innerWidth<600;if(m!==mobile){mobile=m;render();}});
function axes(xmin,xmax,ymin,ymax,xTicks,yTicks,xlabel,ylabel) {
  const w=mobile?400:560, h=mobile?236:246, left=52, right=w-24, top=32, bottom=h-46;
  const x=v=>left+(v-xmin)/(xmax-xmin)*(right-left);
  const y=v=>bottom-(v-ymin)/(ymax-ymin)*(bottom-top);
  let art=txt(5,15,ylabel,muted,'start',13)+txt((left+right)/2,h-3,xlabel,muted,'middle',13);
  for (const v of xTicks) art+=line(x(v),top,x(v),bottom)+txt(x(v),bottom+20,v,muted,'middle',13);
  for (const v of yTicks) art+=line(left,y(v),right,y(v))+txt(left-8,y(v)+4,v,muted,'end',13);
  art+=line(left,top,left,bottom,'#9fbace')+line(left,bottom,right,bottom,'#9fbace');
  const pick=ratio=>xmin+(xmax-xmin)*clamp((w*ratio-left)/(right-left),0,1);
  return {w,h,left,right,top,bottom,x,y,art,pick};
}
