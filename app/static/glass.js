const $=id=>document.getElementById(id), work=$('optics'),stage=work||$('stage'), lens=$('lens'), wall=$('wall'), fx=$('fx');
const presets={'水晶清透':[96,0,72,39,85,14],'液态玻璃':[85,9,67,37,48,22],'柔和玻璃':[71,38,23,35,45,4],'传统毛玻璃':[66,86,0,0,0,0]};
const labels=['通透度','背景模糊','折射强度','边缘厚度','反射高光','色散'];
const fields=labels.map((name,i)=>{
  const label=document.createElement('label'),input=document.createElement('input');
  input.type='range';input.id='param'+i;label.htmlFor=input.id;
  label.innerHTML=name+'<output></output>';
  $('controls').append(label,input);
  input.oninput=()=>{input.previousSibling.lastChild.value=input.value+'%';mark();draw()};
  return input;
});
const values=()=>fields.map(el=>+el.value);
function mark(){
  document.querySelectorAll('.presets button').forEach(b=>b.classList.toggle('on',String(presets[b.textContent])===String(values())));
  if(!work) $('notice').textContent='';
}
function apply(v){
  fields.forEach((el,i)=>{el.value=v[i];el.previousSibling.lastChild.value=el.value+'%'});
  mark();draw();
}
for(const [name,v] of Object.entries(presets)){
  const b=document.createElement('button');b.textContent=name;b.onclick=()=>apply(v);
  document.querySelector('.presets').append(b);
}
const gl=fx.getContext('webgl',{alpha:true,premultipliedAlpha:false});
let program,frame,compare=false,light=[.23,.18],ratio;
function init(){
  if(!gl)throw Error('WebGL');
  program=gl.createProgram();
  function shader(type,src){
    const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
  }
  shader(gl.VERTEX_SHADER,'attribute vec2 pos;void main(){gl_Position=vec4(pos,0.,1.);}');
  shader(gl.FRAGMENT_SHADER,`
  precision highp float;
  uniform sampler2D scene;
  uniform vec2 size,light;
  uniform vec4 box,params;
  uniform float radius,shine,disp;
  void main(){
    vec2 xy=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
    vec2 p=xy-box.xy;
    vec2 q=abs(p)-box.zw+radius;
    float d=radius-length(max(q,0.))-min(max(q.x,q.y),0.);
    if(d<0.) discard;
    vec2 n=normalize(max(q,.0001)*mix(vec2(-1.),vec2(1.),step(vec2(0.),p)));
    float edge=1.-smoothstep(0.,1.+params.w*min(box.w*.68,radius*2.),d);
    float angle=pow(edge,1.45);
    vec2 bend=n*angle*params.z*min(52.,box.w*.53);
    vec2 uv=(xy-bend)/size;
    vec2 split=bend*disp*.22/size;
    vec3 col=vec3(texture2D(scene,uv-split).r,texture2D(scene,uv).g,texture2D(scene,uv+split).b);
    if(params.y>.001){
      for(int i=1;i<=20;i++){
        float k=float(i);
        vec2 v=vec2(cos(k*2.4),sin(k*2.4))*sqrt(k)*params.y*4./size;
        col+=texture2D(scene,uv+v).rgb;
      }
      col/=21.;
    }
    vec2 L=normalize(light*size-xy+vec2(.01));
    float spec=pow(abs(dot(n,L)),5.);
    float rim=exp(-d*.65);
    float glow=exp(-length(xy-light*size)/145.);
    vec3 reflected=texture2D(scene,clamp((xy+n*box.w*.7)/size,.0,1.)).rgb;
    col=mix(col,vec3(.83,.91,1.),1.-params.x);
    col=mix(col,reflected,shine*angle*.34);
    col*=1.-.23*params.z*sin(edge*3.14);
    col+=shine*(spec*(.55*angle+.74*rim)+.28*rim+.29*glow+.075*edge);
    gl_FragColor=vec4(col,smoothstep(0.,1.,d));
  }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(program,'pos');
  gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
}
function resize(){
  if(!work && lens.style.left && (lens.offsetLeft+ lens.offsetWidth/2>stage.clientWidth || lens.offsetLeft<lens.offsetWidth/2 || lens.offsetTop+lens.offsetHeight>stage.clientHeight-60)){
    lens.style.left=lens.style.top='';
  }
  ratio=Math.min(devicePixelRatio,work?1.25:2);
  const w=fx.width=wall.width=Math.round(stage.clientWidth*ratio);
  const h=fx.height=wall.height=Math.round(stage.clientHeight*ratio);
  const c=wall.getContext('2d'),theme=work?Number(document.documentElement.dataset.theme!=='dark'):$('theme').selectedIndex;
  c.fillStyle=['#061439','#c6c9fa','#123152'][theme];c.fillRect(0,0,w,h);
  if(theme===2){
    c.strokeStyle='#74d7ff';c.lineWidth=ratio;
    for(let i=0;i<Math.max(w,h);i+=26*ratio){c.strokeRect(i,0,1,h);c.strokeRect(0,i,w,1)}
  }else{
    c.save();c.scale(w,h);
    for(const [x,y,color] of [[.13,.1,'#366cff'],[.96,.7,'#9633ff'],[.3,1,'#088df1']]){
      const g=c.createRadialGradient(x,y,0,x,y,.77);g.addColorStop(0,color);g.addColorStop(1,color+'00');c.fillStyle=g;c.fillRect(0,0,1,1);
    }
    for(let j=0;j<3;j++){
      c.save();c.translate(0,j*.17);c.beginPath();c.moveTo(-.1,.8);
      c.bezierCurveTo(.35,-.3,.52,1.03,1.1,-.3);
      c.lineTo(1.1,1.1);c.lineTo(-.1,1.1);c.closePath();
      const g=c.createLinearGradient(.1,.2,.8,.85);
      [theme?'#fff1e7':'#3dfeff','#314edf','#100e5c',theme?'#ffabd8':'#783bff'].forEach((v,i)=>g.addColorStop(i/3,v));
      c.fillStyle=g;c.fill();c.lineWidth=.003;c.strokeStyle='#ffffff96';c.stroke();c.restore();
    }
    c.restore();
  }
  if(work){
    c.fillStyle=theme?'rgba(245,248,255,.66)':'rgba(3,10,30,.69)';
    c.fillRect(0,0,w,h);
  }
  if(program){gl.viewport(0,0,w,h);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,wall)}
  draw();
}
function draw(){
  if(frame||(!work&&!program))return;
  frame=requestAnimationFrame(()=>{
    frame=0;
    const [a,b,c,d,e,f]=(compare?presets['传统毛玻璃']:values()).map(n=>n/100);
    if(work){
      work.hidden=!$('use-glass').checked;
      document.body.classList.toggle('liquid',!work.hidden);
      if(work.hidden)return;
      const style=document.body.style;
      style.setProperty('--coat',.28+(1-a)*.55);
      style.setProperty('--frost',b*14+'px');
      style.setProperty('--shine',e);
      style.setProperty('--pointer',($('follow').checked?light[0]*100:22)+'%');
      if(!program)return;
    }
    const loc=k=>gl.getUniformLocation(program,k);
    gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform2f(loc('size'),fx.width,fx.height);
    gl.uniform2fv(loc('light'),$('follow').checked?light:[.2,.1]);
    gl.uniform4f(loc('params'),a,b,c,d);gl.uniform1f(loc('shine'),e);gl.uniform1f(loc('disp'),f);
    const origin=stage.getBoundingClientRect();
    const surfaces=work?document.querySelectorAll('.topbar,.glass:not(.topbar):not(.glass .glass),#main-nav a.active'):[$('nav'),lens];
    for(const el of surfaces){
      const r=el.getBoundingClientRect();
      if(!r.width||r.bottom<0||r.top>origin.height)continue;
      const radius=work?parseFloat(getComputedStyle(el).borderTopLeftRadius)||16:44;
      gl.uniform4f(loc('box'),(r.x-origin.x+r.width/2)*ratio,(r.y-origin.y+r.height/2)*ratio,r.width*ratio/2,r.height*ratio/2);
      gl.uniform1f(loc('radius'),Math.min(radius,r.height/2,r.width/2)*ratio);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(Math.floor(r.left*ratio-origin.left*ratio),Math.floor((origin.bottom-r.bottom)*ratio),Math.ceil(r.width*ratio),Math.ceil(r.height*ratio));
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disable(gl.SCISSOR_TEST);
    }
  });
}
if(work){
  const button=document.createElement('button');
  button.className='icon-button';
  button.title='玻璃外观';
  button.setAttribute('aria-label',button.title);
  button.textContent='◈';
  $('theme-toggle').after(button);
  button.onclick=()=>$('material').showModal();
  $('close-material').onclick=()=>$('material').close();
  try{init()}catch{program=null}
  $('glass-info').textContent=program?'本机自动保存':'基础玻璃 · WebGL 不可用';
  function save(){
    draw();
    try{localStorage.bmcMaterial=JSON.stringify({v:values(),follow:$('follow').checked,enabled:$('use-glass').checked})}
    catch{$('glass-info').textContent='仅本次有效'}
  }
  $('material').oninput=save;
  $('material').querySelector('.presets').onclick=save;
  $('glass-reset').onclick=()=>{
    $('follow').checked=$('use-glass').checked=true;
    apply(presets['液态玻璃']);save();
  };
  apply(presets['液态玻璃']);
  try{
    const saved=JSON.parse(localStorage.bmcMaterial);
    if(saved?.v?.length===6){
      $('follow').checked=saved.follow;
      $('use-glass').checked=saved.enabled;
      apply(saved.v);
    }
  }catch{}
  window.addEventListener('pointermove',ev=>{
    if(!$('follow').checked||work.hidden)return;
    light=[ev.clientX/innerWidth,ev.clientY/innerHeight];draw();
  });
  window.addEventListener('scroll',draw,{passive:true});
  new ResizeObserver(resize).observe(stage);
  new ResizeObserver(draw).observe(document.querySelector('main'));
  new MutationObserver(resize).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  resize();
}else{
let drag;
lens.onpointerdown=e=>{lens.setPointerCapture(e.pointerId);drag=[e.clientX-lens.offsetLeft,e.clientY-lens.offsetTop]};
lens.onlostpointercapture=()=>drag=null;
stage.onpointermove=e=>{
  const r=stage.getBoundingClientRect();
  light=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];
  if(drag){
    const half=lens.offsetWidth/2;
    lens.style.left=Math.max(half,Math.min(r.width-half,e.clientX-drag[0]))+'px';
    lens.style.top=Math.max(r.height*.06+72,Math.min(r.height-lens.offsetHeight-68,e.clientY-drag[1]))+'px';
  }
  draw();
};
document.querySelectorAll('#nav button').forEach((b,i)=>b.onclick=()=>{
  $('pill').style.transform='translateX('+i*100+'%)';
  lens.querySelector('b').textContent=['运维看板','日志分析','维护案例','工具中心'][i];
  lens.querySelector('span').textContent='OPERATIONS　/　0'+(i+1);
});
$('compare').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);compare=true;draw()};
$('compare').onlostpointercapture=()=>{compare=false;draw()};
$('follow').onchange=draw;$('theme').onchange=resize;
$('reset').onclick=()=>{lens.style.left=lens.style.top='';$('theme').selectedIndex=1;$('follow').checked=true;apply(presets['液态玻璃']);resize()};
const config=()=>({values:values(),theme:$('theme').selectedIndex,follow:$('follow').checked});
$('save').onclick=()=>{localStorage.glassLab=JSON.stringify(config());$('notice').textContent='已保存，下次打开自动恢复'};
$('copy').onclick=async()=>{
  const text=JSON.stringify({...config(),values:Object.fromEntries(labels.map((l,i)=>[l,values()[i]]))});
  try{await navigator.clipboard.writeText(text);$('notice').textContent='已复制参数'}catch{prompt('请复制参数',text)}
};
try{init();$('status').textContent='WebGL · 实时折射'}catch(err){
  program=null;stage.classList.add('fallback');$('status').textContent='WebGL 不可用，仅显示静态毛玻璃';console.warn(err);
}
$('reset').click();
try{
  const saved=JSON.parse(localStorage.glassLab);
  if(saved){apply(saved.values);$('theme').selectedIndex=saved.theme;$('follow').checked=saved.follow}
}catch{}
new ResizeObserver(resize).observe(stage);
}
