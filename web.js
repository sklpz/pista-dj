/* Pista DJ in a browser (iPhone, iPad, Mac, Android, any PC).
   The desktop app gets window.pista from Electron (folders on disk, native menus, a library file).
   Here the same calls are answered by the browser: music files and the library live in IndexedDB,
   menus are bottom sheets, and a long press stands in for the right click. */
(()=>{
if(window.pista)return;

const ROOT='Pista DJ';
const AUD=/\.(mp3|wav|ogg|oga|flac|m4a|aac|aif|aiff|opus|webm|mp4|m4v|mov)$/i;
const ACCEPT='audio/*,.mp3,.m4a,.aac,.wav,.flac,.ogg,.opus,.aif,.aiff,.mp4,.m4v,.mov';
const isAudio=f=>/^audio\//.test(f.type)||AUD.test(f.name);

/* storage */
let dbp=null;
const db=()=>dbp||(dbp=new Promise((res,rej)=>{
  const r=indexedDB.open('pista-dj',1);
  r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('files');d.createObjectStore('kv')};
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);
}));
const tx=async(store,mode,fn)=>{
  const d=await db();
  return new Promise((res,rej)=>{
    const t=d.transaction(store,mode),r=fn(t.objectStore(store));let out;
    if(r)r.onsuccess=()=>{out=r.result};
    t.oncomplete=()=>res(out);t.onerror=t.onabort=()=>rej(t.error||new Error('storage'));
  });
};
const kvGet=k=>tx('kv','readonly',s=>s.get(k));
const kvSet=(k,v)=>tx('kv','readwrite',s=>{s.put(v,k)});
const fileGet=p=>tx('files','readonly',s=>s.get(p));
const filePut=(p,b)=>tx('files','readwrite',s=>{s.put(b,p)});
const fileDel=p=>tx('files','readwrite',s=>{s.delete(p)});
const fileKeys=()=>tx('files','readonly',s=>s.getAllKeys());
const pending=new Map();
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});

const say=t=>{const m=document.getElementById('msg');if(m)m.textContent=t};
async function store(list){
  const out=[];let i=0;
  for(const [p,f] of list){
    say(`A guardar músicas na app… ${++i} de ${list.length}`);
    try{await filePut(p,f);out.push(p)}
    catch(e){say('Não há espaço para mais músicas neste aparelho.');break}
  }
  return out;
}
async function getRoots(){const r=await kvGet('roots');return Array.isArray(r)&&r.length?r:[ROOT]}

/* file pickers */
function pick(o){
  return new Promise(res=>{
    const i=document.createElement('input');i.type='file';i.multiple=true;
    if(o.dir)i.webkitdirectory=true;else i.accept=ACCEPT;
    i.style.display='none';document.body.appendChild(i);
    let done=false;const fin=v=>{if(done)return;done=true;i.remove();res(v)};
    i.addEventListener('change',()=>fin([...i.files]));
    i.addEventListener('cancel',()=>fin([]));
    i.click();
  });
}
const canDir='webkitdirectory' in document.createElement('input')&&!/iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

/* bottom sheet (menus and questions) */
const css=document.createElement('style');
css.textContent=`
.sheet{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center}
.sheet>div{width:min(460px,100%);background:#1d1d21;border:1px solid #2a2a30;border-radius:14px 14px 0 0;padding:10px 10px calc(10px + env(safe-area-inset-bottom));display:grid;gap:6px;max-height:80vh;overflow:auto}
@media (min-width:821px){.sheet{align-items:center}.sheet>div{border-radius:14px}}
.sheet h3{margin:4px 6px 2px;font-size:13px;color:#a9a9b2;font-weight:600}
.sheet p{margin:0 6px 4px;font-size:13px;color:#d7d7dc}
.sheet button{min-height:44px;font-size:15px;font-weight:500;text-align:left;padding:0 14px}
.sheet button.danger{color:#ff6b5f}
.sheet button.x{text-align:center;color:#a9a9b2}
.sheet input{min-height:44px;border-radius:8px;border:1px solid #2a2a30;background:#0d0d0f;padding:0 12px;font-size:16px}`;
document.head.appendChild(css);
function sheet(title,items,text,field){
  return new Promise(res=>{
    const w=document.createElement('div');w.className='sheet';
    const b=document.createElement('div');w.appendChild(b);
    if(title){const h=document.createElement('h3');h.textContent=title;b.appendChild(h)}
    if(text){const p=document.createElement('p');p.textContent=text;b.appendChild(p)}
    let inp=null;
    if(field){inp=document.createElement('input');inp.placeholder=field;inp.autocapitalize='words';b.appendChild(inp)}
    const close=v=>{w.remove();res(v)};
    for(const it of items){
      if(!it)continue;
      const x=document.createElement('button');x.textContent=it.label;if(it.danger)x.className='danger';
      x.disabled=it.enabled===false;x.onclick=()=>{const tx=inp?inp.value.trim():'';close(it.act?it.act(tx):inp?{v:it.v,text:tx}:it.v)};b.appendChild(x);
    }
    const c=document.createElement('button');c.className='x';c.textContent='Cancelar';c.onclick=()=>close(inp?null:'');b.appendChild(c);
    w.addEventListener('click',e=>{if(e.target===w)close(inp?null:'')});
    document.body.appendChild(w);
    (inp||c).focus();
  });
}

/* long press = right click on touch screens */
let lp=null,eatClick=false;
document.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch')return;
  const x=e.clientX,y=e.clientY,t=e.target;
  clearTimeout(lp&&lp.t);
  lp={x,y,t:setTimeout(()=>{lp=null;eatClick=true;t.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:x,clientY:y}))},550)};
},true);
for(const ev of ['pointerup','pointercancel'])document.addEventListener(ev,()=>{if(lp){clearTimeout(lp.t);lp=null}},true);
document.addEventListener('pointermove',e=>{if(lp&&Math.hypot(e.clientX-lp.x,e.clientY-lp.y)>10){clearTimeout(lp.t);lp=null}},true);
document.addEventListener('click',e=>{if(eatClick){eatClick=false;e.stopPropagation();e.preventDefault()}},true);

/* iPhone: let the music play even with the silent switch on */
try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}

let onCmd=()=>{},onRoots=()=>{};
const nameOf=p=>p.split('/').pop();

window.pista={
  web:true,
  pathOf:f=>{
    if(!f||!isAudio(f))return'';
    const p=ROOT+'/'+f.name;
    if(!pending.has(p))pending.set(p,filePut(p,f).catch(()=>{}).finally(()=>pending.delete(p)));
    return p;
  },
  read:async p=>{
    if(pending.has(p))await pending.get(p);
    const b=await fileGet(p);if(!b)throw new Error('missing');
    return new Uint8Array(await b.arrayBuffer());
  },
  openFiles:async()=>{
    const fs=(await pick({})).filter(isAudio);
    return store(fs.map(f=>[ROOT+'/'+f.name,f]));
  },
  roots:async()=>({roots:await getRoots(),musicDir:ROOT}),
  scan:async()=>{
    const keys=(await fileKeys()).map(String),roots=await getRoots();
    return roots.map(r=>({root:r,files:keys.filter(k=>k.startsWith(r+'/'))}));
  },
  addRoot:async()=>{
    if(canDir){
      const fs=(await pick({dir:true})).filter(isAudio);if(!fs.length)return'';
      const r=fs[0].webkitRelativePath.split('/')[0]||ROOT,roots=await getRoots();
      await store(fs.map(f=>[f.webkitRelativePath||r+'/'+f.name,f]));
      if(!roots.includes(r)){roots.push(r);await kvSet('roots',roots)}
      return r;
    }
    const a=await sheet('Nova pasta',[{label:'Escolher as músicas…',act:t=>pick({}).then(fs=>({name:t,fs}))}],'Dá um nome à pasta, por exemplo o estilo (Afro House, Kizomba…). O automix usa as pastas como estilos.','Nome da pasta');
    if(!a||!a.fs)return'';
    const name=(a.name||'Sem nome').replace(/[\\/]/g,'-'),fs=a.fs.filter(isAudio);if(!fs.length)return'';
    await store(fs.map(f=>[ROOT+'/'+name+'/'+f.name,f]));
    return ROOT;
  },
  rootMenu:r=>sheet(r,[{label:'Adicionar músicas',act:()=>{onCmd('open');return'add'}},{label:'Apagar esta pasta da app…',v:'remove',danger:true,enabled:r!==ROOT}]).then(async c=>{
    if(c==='add')return'';
    if(c==='remove'){const ok=await sheet('Apagar '+r+'?',[{label:'Apagar as músicas desta pasta',v:'y',danger:true}],'As músicas saem da app e deixam de ocupar espaço. Os ficheiros originais não são tocados.');return ok==='y'?'remove':''}
    return'';
  }),
  removeRoot:async r=>{
    let roots=await getRoots();
    if(r!==ROOT){
      for(const k of (await fileKeys()).map(String))if(k.startsWith(r+'/'))await fileDel(k);
      roots=roots.filter(x=>x!==r);await kvSet('roots',roots);
    }
    return roots;
  },
  openPath:()=>onCmd('open'),
  show:()=>{},
  loadLib:async()=>(await kvGet('lib'))||[],
  saveLib:l=>kvSet('lib',l).then(()=>true).catch(()=>false),
  saveSet:async(data,name,ext)=>{
    const fn=(name||'set')+'.'+ext,f=new File([data],fn,{type:ext==='m4a'?'audio/mp4':'audio/'+ext});
    if(navigator.canShare&&navigator.canShare({files:[f]})&&/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)){
      try{await navigator.share({files:[f],title:fn});return fn}catch(e){return''}
    }
    const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=fn;document.body.appendChild(a);a.click();
    setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);
    return 'Transferências › '+fn;
  },
  rowMenu:o=>sheet(o&&o.path?nameOf(o.path):'',[
    {label:'Carregar no deck A',v:'A'},{label:'Carregar no deck B',v:'B'},
    o&&o.hidden?{label:'Voltar a mostrar na biblioteca',v:'unhide'}:{label:'Tirar da biblioteca',v:'rm',enabled:!(o&&o.demo)},
    {label:'Apagar da app…',v:'trash',danger:true,enabled:!!(o&&o.path)}
  ]),
  waveMenu:o=>sheet('Automix',[
    {label:'Esta música entra aqui ('+o.at+')',v:'in'},{label:'Esta música sai aqui ('+o.at+')',v:'out'},
    {label:'Apagar ponto de entrada',v:'clrIn',enabled:!!o.hasIn},{label:'Apagar ponto de saída',v:'clrOut',enabled:!!o.hasOut}
  ]),
  trash:async p=>{
    const ok=await sheet('Apagar '+nameOf(p)+'?',[{label:'Apagar da app',v:'y',danger:true}],'A música sai da app e deixa de ocupar espaço neste aparelho.');
    if(ok!=='y')return false;
    await fileDel(p);return true;
  },
  state:()=>{},
  onCmd:f=>{onCmd=f},
  onRootsChanged:f=>{onRoots=f}
};

/* app menu (the desktop app has a menu bar) */
window.addEventListener('DOMContentLoaded',()=>{
  const bar=document.querySelector('header.bar');if(!bar)return;
  const m=document.createElement('button');m.id='webMenu';m.textContent='Menu';m.title='Adicionar músicas, som, ajuda';
  const amb=bar.querySelector('.amb');if(amb)amb.insertBefore(m,amb.firstChild);else bar.insertBefore(m,bar.firstChild);
  m.onclick=async()=>{
    const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
    const c=await sheet('Pista DJ',[
      {label:'Adicionar músicas…',act:()=>{onCmd('open');return''}},
      {label:canDir?'Adicionar uma pasta…':'Nova pasta (estilo)…',act:()=>{onCmd('folder');return''}},
      {label:'Som e fones…',v:'audio',enabled:'setSinkId' in AudioContext.prototype||'setSinkId' in HTMLMediaElement.prototype},
      {label:'Ajuda e atalhos',v:'help'},
      standalone?null:{label:'Instalar no ecrã principal',v:'install'}
    ]);
    if(c==='install'){
      const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
      await sheet('Instalar a Pista DJ',[],ios?'No Safari, toca em Partilhar (o quadrado com a seta) e depois em "Adicionar ao ecrã principal". A app fica com ícone e abre em ecrã inteiro.':'No menu do browser, escolhe "Instalar app" ou "Adicionar ao ecrã principal".');
    }else if(c)onCmd(c);
  };
  const t=document.getElementById('emOpen'),a=document.getElementById('emAdd');
  if(t)t.textContent='Adicionar músicas';
  if(a)a.textContent=canDir?'Adicionar uma pasta…':'Nova pasta (estilo)…';
});
if('serviceWorker' in navigator&&location.protocol!=='file:')window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
})();
