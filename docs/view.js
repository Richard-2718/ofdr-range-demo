'use strict';
const defaults={target:5,ripple:8,bandwidth:40,samples:16384,previous:8};
const validCounts=[8192,16384,32768];
const count=Number(query.get('samples'));
let state={target:param('target',5,.25,15),ripple:param('ripple',8,0,15),
  bandwidth:param('bandwidth',40,10,80),samples:validCounts.includes(count)?count:16384,
  previous:param('previous',8,.1,15)};
let data,cache='',cursor=null,timeRatio=1/12,focusX=null,geometry,adjusted=false;
const fdb=v=>20*Math.log10(Math.max(v,1e-8));
const human=v=>v.toLocaleString('en-US');
function init(){
  el('title').textContent=t('OFDR fiber ranging','OFDR 光纤测距');
  startLab(false);
  el('summary').textContent=t('Locate one reflector and compare the range estimates before and after frequency resampling.','模拟光纤中的单个反射点，对比光频重采样前后的测距结果。');
  el('traceTitle').textContent=t('Range profile','距离谱');
  el('wide').textContent=t('Overview','全景');
  el('near').textContent=t('Peak detail','峰值细节');
  el('bench').setAttribute('aria-label',t('Select a range bin by dragging or using arrow keys.','拖动或使用方向键选择距离采样点。'));
  el('key').innerHTML=legend([wine,t('Raw','原始')],[blue,t('Resampled','重采样')],[ink,t('Ideal','理想'),'dash'],[gold,t('Target','反射点'),'circle']);
  el('note').textContent=t('Drag to inspect a bin','拖动查看谱线数值');
  el('chart1').textContent=t('Sweep nonlinearity','扫频非线性');
  el('chart2').textContent=t('Power near the target','目标附近的谱功率');
  el('key1').innerHTML=legend([blue,t('Frequency error','光频偏差')]);
  el('model').innerHTML='<p>'+t('A point reflector at distance z gives a round-trip delay of 2n<sub>g</sub>z/c, with a group index of 1.4682. The sweep rate varies sinusoidally for three cycles. We linearly interpolate the simulated fringe onto an evenly spaced optical frequency grid, remove its mean, apply a Hann window and compute the FFT.','群折射率取 1.4682，反射点距离为 z，往返延时为 2n<sub>g</sub>z/c。扫频速率在一次扫描中发生三个周期的正弦波动。对模拟干涉信号按等光频间隔线性插值，再去均值、加 Hann 窗并进行快速傅里叶变换。')+'</p><p>'+
    t('All magnitudes share the ideal peak as the 0 dB reference. Markers show sampled bins without peak interpolation. The bin spacing is distinct from optical resolution. The model assumes a known sweep and omits noise, dispersion and distributed scattering. CSV contains all nonnegative FFT bins in linear amplitude.','三条谱线共用理想峰值作为 0 dB 参考。峰值取实际采样点，不做峰间插值。距离采样间隔与光学分辨率是不同的量。模型假设已知扫频曲线，未加入噪声、色散与分布式散射。CSV 导出单边频谱各点的线性幅值。')+'</p>';
  control('first','target',t('Reflector distance','反射点距离'),.25,15,.01,[[1,'1 m'],[3,'3 m'],[5,'5 m'],[10,'10 m']]);
  control('second','ripple',t('Sweep-rate ripple','扫频速率波动'),0,15,.1);
  control('third','bandwidth',t('Sweep bandwidth','扫频带宽'),10,80,1);
  el('fourth').innerHTML='<div class="input-title"><label for="samples">'+t('Samples','采样点数')+'</label><select id="samples">'+
    validCounts.map(v=>'<option value="'+v+'">'+human(v)+'</option>').join('')+'</select></div><div id="limit"></div>';
  el('samples').value=state.samples;
  el('samples').onchange=e=>change('samples',+e.target.value);
  el('run').onclick=()=>{
    if(state.ripple>0){state.previous=state.ripple;change('ripple',0);}
    else change('ripple',state.previous);
  };
  el('csv').onclick=()=>{
    const rows=Array.from(data.distance,(z,i)=>[z,data.raw[i],data.corrected[i],data.reference[i]].map(v=>v.toPrecision(13)));
    download('ofdr-range','distance_m,raw_amplitude,resampled_amplitude,ideal_amplitude',rows);
  };
  el('reset').onclick=()=>{state={...defaults};near=false;cursor=null;timeRatio=1/12;adjusted=false;init();};
  chartInput(r=>{timeRatio=focusX(r)/100;sweep();});
  render();
}
function change(id,value){
  state[id]=value;cursor=null;adjusted=false;render();
}
function profile(){
  const w=mobile?490:840,h=mobile?335:346;
  const fs=mobile?16:14,left=mobile?49:56,right=w-25,top=43,bottom=h-55;
  const {target,ripple}=state;
  const {distance,bin,raw,corrected,reference,peaks}=data;
  const step=near?bin*2:Math.max(.0125,bin*5,target*ripple*.00325);
  const radius=4*step;
  const lo=target-radius,hi=target+radius;
  const x=z=>left+(z-lo)/(hi-lo)*(right-left);
  const y=d=>bottom-(clamp(d,-65,4)+65)/69*(bottom-top);
  const a=Math.max(0,Math.floor(lo/bin)),b=Math.min(distance.length-1,Math.ceil(hi/bin));
  geometry={w,left,right,lo,hi,a:Math.ceil(lo/bin),b:Math.min(distance.length-1,Math.floor(hi/bin))};
  const zero=reference[Math.round(peaks.reference/bin)];
  let art=txt(6,21,'dB',muted,'start',fs,620);
  for(const db of [-60,-50,-40,-30,-20,-10,0])
    art+=line(left,y(db),right,y(db))+txt(left-9,y(db)+5,db,muted,'end',fs);
  for(let i=-4;i<=4;i+=mobile?2:1){
    const z=target+i*step,xx=x(z);
    const label=near?Number((i*step*1000).toFixed(2)):z.toFixed(radius<.5?3:2);
    art+=line(xx,top,xx,bottom)+txt(xx,bottom+22,label,muted,'middle',fs);
  }
  art+=line(left,bottom,right,bottom,'#a4bdcc')+txt((left+right)/2,h-5,near?
    t('Offset from reflector (mm)','相对反射点的距离 (mm)'):t('Distance (m)','距离 (m)'),muted,'middle',fs);
  art+='<defs><clipPath id="area"><rect x="'+left+'" y="'+top+'" width="'+(right-left)+'" height="'+(bottom-top)+'"/></clipPath></defs><g clip-path="url(#area)">';
  const trace=v=>{
    const points=[];
    for(let i=a;i<=b;i++)points.push([x(distance[i]),y(fdb(v[i]/zero))]);
    return points;
  };
  const rawLine=trace(raw),resampled=trace(corrected),ref=trace(reference);
  art+=path([[rawLine[0][0],bottom],...rawLine,[rawLine.at(-1)[0],bottom]],'none',0,wine,'opacity=".065"');
  art+=line(x(target),top,x(target),bottom,gold,2,'5 4');
  art+=path(rawLine,wine,1.3)+path(resampled,blue,2.8)+path(ref,ink,1.2,'none','stroke-dasharray="4 5"');
  if(near){
    for(const p of resampled)art+=circle(...p,3.4,blue,'white',1);
  }
  for(const [z,values,col] of [[peaks.raw,raw,wine],[peaks.corrected,corrected,blue]]){
    const i=Math.round(z/bin);
    art+=circle(x(z),y(fdb(values[i]/zero)),5,col,'white',1.6);
  }
  art+='</g>';
  if(cursor!==null&&distance[cursor]>=lo&&distance[cursor]<=hi){
    const cx=x(distance[cursor]),db1=fdb(raw[cursor]/zero),db2=fdb(corrected[cursor]/zero);
    art+=line(cx,top,cx,bottom,ink,1.2,'4 4')+circle(cx,y(db1),4,wine,'white',1)+circle(cx,y(db2),4,blue,'white',1);
    art+=txt(left+3,21,distance[cursor].toFixed(5)+' m',ink,'start',fs,650)+
      txt((right+left)/2,21,db1.toFixed(1)+' dB',wine,'middle',fs,650)+txt(right,21,db2.toFixed(1)+' dB',blue,'end',fs,650);
  }else{
    art+=circle(x(target),top-5,3.8,gold)+txt(x(target),20,t('Target ','反射点 ')+target.toFixed(2)+' m',ink,'middle',fs,610);
  }
  plot('bench',w,h,art);
}
function sweep(){
  const peak=state.bandwidth*1000*(state.ripple/100)/(6*Math.PI);
  const span=Math.max(10,Math.ceil(peak/10)*10);
  const g=axes(0,100,-span,span,[0,25,50,75,100],[-span,-span/2,0,span/2,span],
    t('Sweep progress (%)','扫描进度 (%)'),t('Frequency error (MHz)','光频偏差 (MHz)'));
  const v=u=>peak*Math.sin(6*Math.PI*u);
  const points=Array.from({length:401},(_,i)=>[g.x(i/4),g.y(v(i/400))]);
  const xx=g.x(timeRatio*100),yy=g.y(v(timeRatio));
  let art=g.art+path(points,blue,2.5)+line(xx,g.top,xx,g.bottom,muted,1,'3 3')+
    circle(xx,yy,5,blue,'white',1.5);
  focusX=g.pick;
  plot('interactive',g.w,g.h,art);
  el('caption1').textContent=t('At ','扫描至 ')+(timeRatio*100).toFixed(1)+t('% of the sweep, the optical frequency differs from the uniform grid by ','% 时，实际光频与理想光频相差 ')+
    signed(v(timeRatio),1)+t(' MHz. Drag to inspect another instant.',' MHz。拖动查看其他时刻。');
}
function energy(){
  const w=mobile?400:500,h=222,start=10,end=w-10;
  let art='';
  for(const [i,key,label,col] of [[0,'raw',t('Raw sweep','原始扫频'),wine],[1,'corrected',t('Resampled','重采样'),blue],[2,'reference',t('Ideal sweep','理想扫频'),ink]]){
    const value=data.fractions[key],y=25+i*73;
    art+=txt(start,y,label,ink,'start',15,560)+txt(end,y,(value*100).toFixed(2)+'%',col,'end',18,650);
    art+='<rect x="'+start+'" y="'+(y+13)+'" width="'+(end-start)+'" height="12" rx="5" fill="#e5f1f7"/>'+
      '<rect x="'+start+'" y="'+(y+13)+'" width="'+((end-start)*value)+'" height="12" rx="'+Math.min(5,(end-start)*value/2)+'" fill="'+col+'"/>';
  }
  plot('detail',w,h,art);
  el('key2').textContent='±'+(data.bin*2000).toFixed(2)+' mm';
  el('caption2').textContent=t('Fraction of total spectral power within two bins on either side of the true distance. Each trace uses its own total.','统计真实距离左右各两个采样间隔内的谱功率，分别除以各自单边频谱的总功率。');
}
function render(){
  viewSwitch();
  const {ripple,bandwidth,samples}=state;
  const limit=Math.min(15, (Math.ceil(100*OFDR.limit(.15,bandwidth,samples))-1)/100);
  if(state.target>limit){state.target=limit;adjusted=true;}
  const target=state.target;
  el('target').max=limit;
  el('first').querySelectorAll('button').forEach(b=>b.disabled=Number(b.dataset.value)>limit);
  el('limit').textContent=(adjusted?t('Distance reduced to fit sampling limit · ','已按采样上限调整距离 · '):t('Available range · ','可选距离 · '))+'0.25–'+limit.toFixed(2)+' m';
  el('run').innerHTML=icon('reset')+(ripple?t('Try a uniform sweep','切换到匀速扫频'):t('Restore ripple','恢复扫频波动'));
  read('target',target,target.toFixed(2)+' m');
  read('ripple',ripple,ripple.toFixed(1)+'%');
  read('bandwidth',bandwidth,bandwidth.toFixed(0)+' GHz');
  const id=[target,ripple,bandwidth,samples].join('/');
  if(cache!==id){data=OFDR.simulate(target,ripple/100,bandwidth,samples);cache=id;cursor=null;}
  const {bin,peaks}=data;
  el('readings').innerHTML=metric(t('Raw peak','原始峰值'),peaks.raw.toFixed(5),'m','wine')+
    metric(t('Resampled peak','重采样峰值'),peaks.corrected.toFixed(5),'m','blue')+
    metric(t('Corrected error','校正后误差'),signed((peaks.corrected-target)*1000,3),'mm')+
    metric(t('Bin spacing','采样间隔'),(bin*1000).toFixed(4),'mm');
  profile();sweep();energy();
}
const box=el('bench');
function locate(e){
  const {left,right,w,lo,hi,a,b}=geometry;
  const rect=box.firstElementChild.getBoundingClientRect();
  const fraction=clamp(((e.clientX-rect.left)*w/rect.width-left)/(right-left),0,1);
  cursor=clamp(Math.round((lo+fraction*(hi-lo))/data.bin),a,b);
  profile();
}
box.onpointerdown=e=>{box.setPointerCapture(e.pointerId);locate(e);};
box.onpointermove=e=>{if(box.hasPointerCapture(e.pointerId))locate(e);};
box.ondblclick=()=>{cursor=null;profile();};
box.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Escape'].includes(e.key))return;
  e.preventDefault();
  cursor=e.key==='Escape'?null:clamp((cursor??Math.round(state.target/data.bin))+(e.key==='ArrowRight'?1:-1),geometry.a,geometry.b);
  profile();
};
init();
