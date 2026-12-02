import {run,digestDocument,DOC_DIRECT,detectOllama,ollamaModels,ollamaChoice,setOllamaChoice} from './engine.js?v=14';
let adj=null;
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let epoch=0,ctrl=null,sources=[],lastMd='',lastReport='',trail=[],nRounds=0;

const strip=t=>String(t||'').replace(/\s*\[\d{1,3}(?:\s*[,;–-]\s*\d{1,3})*\]/g,'').replace(/ +([.,;:!?])/g,'$1');
function cite(text){ // escapa y quita las marcas [n] (la IA las usa internamente para saber qué fuentes se usaron)
  return esc(strip(text));
}

let AC=null,mute=localStorage.getItem('agapornisMute')==='1';
function chirp(win){
  if(mute)return;
  try{
    AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();
    const t0=AC.currentTime+0.02;
    const notes=win==='v1'?[[0,.09,2600,3900],[.12,.09,2800,4200],[.24,.14,3000,4600]]:[[0,.16,1900,2700],[.2,.16,2300,1700],[.4,.2,1800,2900]];
    for(const [s,d,f0,f1] of notes){
      const o=AC.createOscillator(),g=AC.createGain(),l=AC.createOscillator(),lg=AC.createGain();
      o.type=win==='v1'?'sine':'triangle';
      o.frequency.setValueAtTime(f0,t0+s);o.frequency.exponentialRampToValueAtTime(f1,t0+s+d);
      l.frequency.value=38;lg.gain.value=win==='v1'?60:90;l.connect(lg);lg.connect(o.frequency);
      g.gain.setValueAtTime(0.0001,t0+s);g.gain.exponentialRampToValueAtTime(0.12,t0+s+0.015);g.gain.exponentialRampToValueAtTime(0.0001,t0+s+d);
      o.connect(g);g.connect(AC.destination);o.start(t0+s);l.start(t0+s);o.stop(t0+s+d+0.02);l.stop(t0+s+d+0.02);
    }
  }catch(e){}
}
function msg(box,label,html,cls=''){
  chirp(box.id);
  const d=document.createElement('div');d.className='msg '+cls;d.innerHTML=`<small>${esc(label)}</small>${html}`;
  box.appendChild(d);box.scrollTop=box.scrollHeight;
}
function reset(){$('v1').innerHTML='';$('v2').innerHTML='';$('res').innerHTML='<p class="vacio">Trabajando…</p>';sources=[];lastMd='';lastReport='';trail=[];nRounds=0;$('btnCopiar').disabled=$('btnDescargar').disabled=true;}
$('btnAdjuntar').addEventListener('click',()=>$('archivo').click());
$('btnQuitar').addEventListener('click',()=>{adj=null;$('archivo').value='';$('adjunto').hidden=true;});
const PDFJS='https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.149/build/';
const MAXPDF=60*1024*1024;
async function pdfText(file,onProgress){
  const lib=await import(PDFJS+'pdf.min.mjs');
  const wsrc=await (await fetch(PDFJS+'pdf.worker.min.mjs')).text();
  lib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([wsrc],{type:'text/javascript'}));
  const doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
  let out='',read=0;
  for(let p=1;p<=doc.numPages;p++){
    const pg=await doc.getPage(p);const c=await pg.getTextContent();
    out+=c.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join('')+'\n';read=p;
    if(onProgress)onProgress(p,doc.numPages);
  }
  const t=out.replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();
  doc.destroy();
  return {text:t,pages:doc.numPages,read};
}
$('archivo').addEventListener('change',async()=>{
  const f=$('archivo').files[0];if(!f)return;
  const bad=m=>{$('estado').textContent=m;$('archivo').value='';};
  const isPdf=/\.pdf$/i.test(f.name)||f.type==='application/pdf';
  if(!isPdf&&!/\.(txt|md)$/i.test(f.name))return bad('Solo se admiten .txt, .md o .pdf');
  let t,note='';
  if(isPdf){
    if(f.size>MAXPDF)return bad('El PDF pesa más de 60 MB; es demasiado para leerlo en el navegador.');
    $('estado').textContent='Leyendo el PDF…';
    try{
      const r=await pdfText(f,(p,n)=>{$('estado').textContent=`Leyendo el PDF… página ${p} de ${n}`;});
      t=r.text;
      if(t.replace(/\s/g,'').length<20)return bad('No se encontró texto en el PDF (parece escaneado, solo imágenes). Prueba con otro PDF o un .txt.');
      note=` (${r.pages} ${r.pages===1?'página':'páginas'})`;
    }catch(e){return bad('No se pudo leer el PDF ('+(e&&e.message||'error')+').');}
    $('estado').textContent='';
  }else t=(await f.text()).trim();
  adj={name:f.name,text:t,notes:null};$('adjuntoNombre').textContent='📎 '+f.name+note;$('adjunto').hidden=false;
});
function setBusy(b){$('btnIniciar').disabled=b;$('btnParar').disabled=!b;$('pregunta').disabled=b;$('btnAdjuntar').disabled=b;$('btnQuitar').disabled=b;$('rondas').disabled=b;}

$('btnGuia').addEventListener('click',()=>{const g=$('guia');g.hidden=!g.hidden;$('btnGuia').setAttribute('aria-expanded',String(!g.hidden));});
$('btnParar').addEventListener('click',()=>ctrl&&ctrl.abort());
$('btnNuevo').addEventListener('click',()=>{
  epoch++;if(ctrl){ctrl.abort();ctrl=null;}
  $('v1').innerHTML='';$('v2').innerHTML='';
  $('res').innerHTML='<p class="vacio">Aquí aparecerá la respuesta depurada, con sus fuentes.</p>';
  sources=[];lastMd='';lastReport='';trail=[];nRounds=0;adj=null;
  $('archivo').value='';$('adjunto').hidden=true;$('adjuntoNombre').textContent='';
  $('pregunta').value='';$('estado').textContent='';
  $('btnCopiar').disabled=$('btnDescargar').disabled=true;
  setBusy(false);$('pregunta').focus();
});

$('form').addEventListener('submit',async e=>{
  e.preventDefault();
  const typed=$('pregunta').value.trim();if(!typed&&!adj){$('estado').textContent='Escribe una pregunta o adjunta un archivo .txt, .md o .pdf';return;}
  const base=typed||'Resume y analiza el archivo adjunto y busca información para completarlo.';
  const doc=adj;let q=base;
  reset();setBusy(true);ctrl=new AbortController();const my=++epoch;const live=()=>my===epoch;
  const max=$('rondas').value==='0'?Infinity:(parseInt($('rondas').value,10)||Infinity);
  const hooks={
    status:t=>{if(!live())return;$('estado').textContent=t;},
    ask:(t,r)=>{if(!live())return;if(r>1)trail.push(`Ronda ${r}: ${strip(t)}`);return msg($('v1'),r===1?'Pregunta inicial':`Repregunta · ronda ${r}`,`<p>${esc(r>1?strip(t):base)}${r===1&&doc?`<br><span class="vacio">📎 ${esc(doc.name)}</span>`:''}</p>`);},
    answer:(t,r,found,queries,reg)=>{if(!live())return;nRounds=Math.max(nRounds,r);sources=reg;msg($('v2'),`Respuesta · ronda ${r} · ${found.length} fuentes`,`<p>${cite(t).replace(/\n+/g,'</p><p>')}</p>`);},
    verdict:(j,r)=>live()&&msg($('v1'),`Valoración · ronda ${r}`,`<p>${j.satisfied?'✔ Satisfecha. ':'✘ No satisfecha. '}${esc(strip(j.reason))}</p>`,j.satisfied?'ok':''),
    final:(out,reg,sat)=>{if(!live())return;sources=reg;render(q,out,reg,sat);buildReport(typed,out,reg,sat);}
  };
  try{
    if(doc){
      let body=doc.text;
      if(body.length>DOC_DIRECT){
        if(!doc.notes){
          const d=await digestDocument(doc.name,doc.text,{signal:ctrl.signal},p=>{if(live())$('estado').textContent=`Leyendo el documento entero por partes: ${p.i} de ${p.n}${p.level>1?' (condensando)':''}…`;});
          doc.notes=d;
        }
        body=doc.notes.notes;
        if(!live())return;
        if(doc.notes.tooLong)hooks.status('El documento es muy largo: lo he condensado en varios pasos y puede perder detalle.');
      }
      q=base+`\n\n[Archivo adjunto: ${doc.name}${doc.text.length>DOC_DIRECT?` (documento completo, resumido fielmente por partes: ${doc.notes.parts} partes)`:''}]\n${body}`;
    }
    if(!live())return;
    await run(q,max,hooks,{signal:ctrl.signal});
    if(!live())return;
    $('estado').textContent='Terminado';
  }catch(err){
    if(!live())return;
    $('estado').textContent='';
    const m=err.name==='AbortError'?'Detenido por ti.':err.message;
    $('res').innerHTML=`<p class="error">${esc(m)}</p>`+($('v2').children.length?'<p class="vacio">Las rondas ya hechas siguen visibles arriba.</p>':'');
  }finally{if(live()){setBusy(false);ctrl=null;}}
});

function render(q,out,reg,sat){
  const used=new Set([...(out.resumen+out.puntos.join(' ')).matchAll(/\[(\d+)\]/g)].map(m=>+m[1]));
  const list=reg.filter(s=>used.has(s.n));
  out={...out,resumen:strip(out.resumen),puntos:out.puntos.map(strip),limites:strip(out.limites)};
  let html=`<div class="res"><p>${cite(out.resumen)}</p>`;
  if(out.puntos.length)html+='<h3>Puntos</h3><ul>'+out.puntos.map(p=>`<li>${cite(p)}</li>`).join('')+'</ul>';
  if(out.limites)html+=`<h3>Límites</h3><p>${cite(out.limites)}</p>`;
  html+=`<h3>Fuentes</h3>`+(list.length?'<ol style="list-style:none;padding-left:0">'+list.map(s=>`<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a> · <span class="vacio">${esc(s.url)}</span></li>`).join('')+'</ol>':'<p class="vacio">Ninguna fuente citada.</p>');
  html+=`<p class="vacio">${sat?'La ventana 1 quedó satisfecha.':'La ventana 1 no quedó satisfecha del todo.'}</p></div>`;
  $('res').innerHTML=html;
  lastMd=`# ${q}\n\n${out.resumen}\n\n`+(out.puntos.length?'## Puntos\n'+out.puntos.map(p=>'- '+p).join('\n')+'\n\n':'')+(out.limites?`## Límites\n${out.limites}\n\n`:'')+'## Fuentes\n'+list.map(s=>`- ${s.title}: ${s.url}`).join('\n')+'\n';
  $('btnCopiar').disabled=$('btnDescargar').disabled=false;
}
function buildReport(typed,out,reg,sat){
  const used=new Set([...(out.resumen+out.puntos.join(' ')).matchAll(/\[(\d+)\]/g)].map(m=>+m[1]));
  const list=reg.filter(s=>used.has(s.n));
  out={...out,resumen:strip(out.resumen),puntos:out.puntos.map(strip),limites:strip(out.limites)};
  const fecha=new Date().toLocaleString('es-ES');
  const q=(typed||'(sin texto: solo archivo adjunto)')+(adj?`\n\nArchivo adjunto: ${adj.name}${adj.notes?` (documento completo, analizado por partes: ${adj.notes.parts} partes, ${adj.notes.calls} llamadas a la IA)`:''}`:'');
  const firstSentences=(out.resumen.match(/[^.!?]+[.!?]+(\s*\[\d+\])*/g)||[out.resumen]).slice(0,2).join(' ').trim();
  lastReport=`# Informe de Agapornis\n\n_${fecha}_\n\n## Pregunta inicial\n${q}\n\n## Resumen de lo conseguido\n${firstSentences}\n\n**Rondas:** ${nRounds||1}. **Resultado:** ${sat?'la ventana 1 quedó satisfecha.':'la ventana 1 no quedó satisfecha del todo.'}\n\n## Respuesta depurada\n${out.resumen}\n\n`+(out.puntos.length?'### Puntos\n'+out.puntos.map(p=>'- '+p).join('\n')+'\n\n':'')+(out.limites?`## Límites\n${out.limites}\n\n`:'')+(trail.length?'## Recorrido (repreguntas de la ventana 1)\n'+trail.map(t=>'- '+t).join('\n')+'\n\n':'')+'## Fuentes\n'+(list.length?list.map(s=>`- ${s.title}: ${s.url}`).join('\n'):'Ninguna fuente citada.')+'\n\n---\nGenerado con Agapornis (IA gratuita; contrasta siempre con las fuentes).\n';
  lastMd=lastReport;
}
$('btnCopiar').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(lastMd);$('estado').textContent='Copiado';}catch{$('estado').textContent='No se pudo copiar';}});
$('btnDescargar').addEventListener('click',()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lastMd],{type:'text/markdown'}));a.download='agapornis-informe.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});

const bs=$('btnSonido');
function pintaSonido(){bs.textContent=mute?'🔇':'🔊';bs.setAttribute('aria-pressed',String(!mute));bs.title=mute?'Activar el canto del agapornis':'Silenciar el canto del agapornis';}
bs.addEventListener('click',()=>{mute=!mute;localStorage.setItem('agapornisMute',mute?'1':'0');pintaSonido();if(!mute)chirp('v1');});
pintaSonido();
$('form').addEventListener('submit',()=>{try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();AC.resume();}catch(e){}},true);

async function initOllama(){
  const m=await detectOllama({force:true});
  const box=$('ollamaBox'),sel=$('ollamaSel');
  if(!m){box.hidden=true;return;}
  sel.innerHTML=ollamaModels().map(o=>`<option value="${esc(o.name)}">${esc(o.name)} (${(o.size/1e9).toFixed(1)} GB)</option>`).join('');
  sel.value=ollamaChoice();box.hidden=false;
}
$('ollamaSel').addEventListener('change',e=>setOllamaChoice(e.target.value));
initOllama();
