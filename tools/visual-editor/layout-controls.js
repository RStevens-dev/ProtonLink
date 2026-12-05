/* Editor UI for geometry. Loaded before the editor's main script; state is
 * initialized here while editor functions are resolved when users interact. */
const layoutMath=globalThis.ProtonLinkLayout;
const layoutEdges=['nw','n','ne','e','se','s','sw','w'];
const layoutEdgeLabels={nw:'top left',n:'top',ne:'top right',e:'right',se:'bottom right',s:'bottom',sw:'bottom left',w:'left'};
let layoutSelection=new Set(), layoutAspect=false, layoutGuides=true, layoutGuideX=null, layoutGuideY=null;
let layoutTouchOverlay=false, layoutLastZoom=1;

function layoutSelected(e) {return e.id===selected||Boolean(selected&&layoutSelection.has(selected)&&layoutSelection.has(e.id));}
function layoutSelect(id,extend=false) {
  if(!extend||!selected){
    layoutSelection=new Set(id?[id]:[]);selected=id;
  }else{
    if(!layoutSelection.has(selected))layoutSelection=new Set([selected]);
    if(layoutSelection.has(id)){layoutSelection.delete(id);if(selected===id)selected=[...layoutSelection].at(-1)||null;}
    else {layoutSelection.add(id);selected=id;}
  }
}
function layoutSelectedLayers(){
  if(!selected)return [];
  return current().els.filter(layoutSelected);
}
function layoutEditableSelection(){
  const list=layoutSelectedLayers();
  return list.length&&list.every(e=>!geometryProtected(e))?list:[];
}
const layoutName=e=>(e.text||e.type).replace(/\s+/g,' ').trim().slice(0,40)||e.type;
const layoutControl=e=>e.type==='button'&&Boolean(e.target||e.action||e.sliderLink||mappedEquipmentAction(e));
const layoutInteractive=e=>e.type==='slider'||layoutControl(e);
const layoutCanBleed=e=>['image','panel','hazard'].includes(e.type)&&!layoutControl(e);
const layoutTouch=e=>e.touchBounds||layoutMath.rect(e);
const layoutAuthored=e=>Boolean(e.layoutOrigin||e.touchBounds||e.customLayer);
function layoutSetPosition(node,r) {
  Object.assign(node.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'});
}
function layoutAssign(e,next,origin) {
  if(!e.layoutOrigin)e.layoutOrigin={art:layoutMath.rect(origin),touch:origin.touchBounds?{...origin.touchBounds}:null};
  Object.assign(e,next);
  if(origin.touchBounds)e.touchBounds=layoutMath.transform(origin.touchBounds,origin,next);
}
function layoutOwnPosition(e,r) {
  // Approved stock art may already straddle the inset. It is never moved
  // implicitly; edited foreground and controls need to fit the rounded area.
  return layoutMath.valid(r)&&((layoutCanBleed(e)&&e.layoutBleed)||layoutMath.safe(r));
}
function layoutValidatePage(page=current()){
  const warnings=[];
  const active=page.els.filter(e=>e.visible&&layoutInteractive(e));
  const candidates=page.els.filter(e=>e.visible&&(layoutAuthored(e)||page.pageId));
  const textMeasure=document.createElement('canvas').getContext('2d');
  for(const e of candidates){
    const name=layoutName(e),r=layoutMath.rect(e);
    const add=(text,touch=false)=>warnings.push({id:e.id,text:name+': '+text,touch});
    if(!layoutOwnPosition(e,r))add('outside the rounded usable area.');
    if(layoutInteractive(e)){
      const touch=layoutTouch(e),min=layoutMath.targetSize;
      if(touch.w<min||touch.h<min)add('touch target is smaller than '+min+' × '+min+' px.',true);
      if(!layoutMath.safe(touch))add('touch target crosses the rounded usable area.',true);
      if(!layoutMath.overlap(touch,r))add('touch target does not cover any visible art.',true);
      const conflicting=active.find(other=>other!==e&&layoutMath.overlap(touch,layoutTouch(other)));
      if(conflicting)add('touch target overlaps '+layoutName(conflicting)+'.',true);
    }
    if(['label','crt','button','panel'].includes(e.type)&&e.text&&!e.buttonPicture&&!e.artwork){
      textMeasure.font='700 '+e.font+'px '+(e.type==='crt'?'monospace':'system-ui');
      let lines=0,unbroken=false;
      for(const line of e.text.split('\n')){
        let count=1, previous=0;
        for(const word of line.split(/\s+/)){
          const size=textMeasure.measureText(word).width;
          if(size>r.w-2)unbroken=true;
          const gap=previous?textMeasure.measureText(' ').width:0;
          if(previous+gap+size>r.w-2&&previous){count++;previous=size;}
          else previous+=gap+size;
        }
        lines+=count;
      }
      if(unbroken||lines*e.font*1.15>r.h-2)add('label may be clipped.');
    }
  }
  return warnings;
}
function layoutUpdateFeedback(){
  const panel=$('layoutWarnings'), status=$('layoutDimensions');
  if(!panel||!status)return;
  const active=layoutSelectedLayers();
  status.textContent=active.length?(()=>{
    const r=layoutMath.group(active);
    return (active.length>1?active.length+' layers · ':'')+'X '+r.x+' Y '+r.y+' · '+r.w+' × '+r.h+' px';
  })():'410 × 502 logical px';
  const warnings=layoutValidatePage();
  panel.replaceChildren(...warnings.map(({text})=>{const li=document.createElement('li');li.textContent=text;return li;}));
  panel.hidden=!warnings.length;
}
function layoutMarker(cls,rect){
  const node=document.createElement('div');
  node.className='layout-marker '+cls;
  layoutSetPosition(node,rect);
  $('watch').append(node);
  return node;
}
function layoutOverlay(){
  const watch=$('watch');
  watch.querySelectorAll('.layout-marker').forEach(n=>n.remove());
  const invalidTouch=layoutTouchOverlay?new Set(layoutValidatePage().filter(w=>w.touch).map(w=>w.id)):new Set();
  if(layoutTouchOverlay)for(const item of current().els.filter(e=>e.visible&&layoutInteractive(e))){
    const marker=layoutMarker('layout-touch',layoutTouch(item));
    marker.classList.toggle('layout-invalid',invalidTouch.has(item.id));
  }
  if(preview)return;
  if(layoutGuideX!==null)layoutMarker('layout-guide',{x:layoutGuideX,y:0,w:1,h:H});
  if(layoutGuideY!==null)layoutMarker('layout-guide',{x:0,y:layoutGuideY,w:W,h:1});
  const editable=layoutEditableSelection();
  if(!editable.length)return;
  const box=layoutMarker('layout-selection',layoutMath.group(editable));
  for(const edge of layoutEdges){
    const handle=document.createElement('button');
    handle.type='button';
    handle.title='Resize '+layoutEdgeLabels[edge]+' (Shift keeps aspect ratio)';
    handle.setAttribute('aria-label','Resize '+layoutEdgeLabels[edge]);
    handle.className='layout-handle';
    handle.dataset.edge=edge;
    handle.onpointerdown=event=>{event.preventDefault();event.stopPropagation();layoutBeginDrag(event,edge);};
    handle.onkeydown=event=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
      event.preventDefault();event.stopPropagation();
      const step=event.shiftKey?10:1;
      const [dx,dy]=({ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]})[event.key];
      layoutApplyGroup(layoutMath.resize(layoutMath.group(editable),edge,dx,dy,layoutAspect));
      $('watch').querySelector('[data-edge="'+edge+'"]')?.focus({preventScroll:true});
    };
    box.append(handle);
  }
}
function layoutPlan(layers,origins,next) {
  const before=layoutMath.group(origins);
  const result=origins.map(e=>layoutMath.transform(e,before,next));
  if(!result.every((r,i)=>layoutOwnPosition(layers[i],r)||
      (!layoutOwnPosition(layers[i],origins[i])&&layoutMath.same(r,origins[i]))))return null;
  if(!result.every((r,i)=>!origins[i].touchBounds||
      layoutMath.safe(layoutMath.transform(origins[i].touchBounds,origins[i],r))))return null;
  return result;
}
function layoutApplyGroup(next) {
  const layers=layoutEditableSelection();
  if(!layers.length)return false;
  const result=layoutPlan(layers,layers,next);
  if(!result){say('Outside the rounded usable area. Move the intended layer inward, or allow bleed on decorative art.');return false;}
  if(!result.some((r,i)=>!layoutMath.same(r,layers[i])))return false;
  checkpoint();
  layers.forEach((e,i)=>layoutAssign(e,result[i],{...e}));
  render();
  return true;
}
function layoutBeginDrag(event,edge=''){
  const layers=layoutEditableSelection();
  if(!layers.length||drag||event.button!==0||!event.isPrimary)return;
  const watch=$('watch');
  const originals=layers.map(e=>({...e,touchBounds:e.touchBounds&&{...e.touchBounds}}));
  drag={pointer:event.pointerId,x:event.clientX,y:event.clientY,scale:watch.getBoundingClientRect().width/W,
    project,page:current(),layers,originals,edge,before:snapshot(false),origin:layoutMath.group(originals)};
  watch.setPointerCapture(event.pointerId);
}
function layoutDragFrame(event){
  const d=drag;
  if(!d||event.pointerId!==d.pointer||d.project!==project||d.page!==current())return;
  let dx=(event.clientX-d.x)/d.scale,dy=(event.clientY-d.y)/d.scale;
  if(Math.abs(dx)<.5&&Math.abs(dy)<.5&&!d.changed)return;
  const r=d.origin;
  layoutGuideX=layoutGuideY=null;
  if(!event.altKey){
    const anchors=[{x:8,y:8,w:394,h:486},...current().els.filter(e=>e.visible&&!d.layers.includes(e)&&
      e.type!=='image'&&!e.artwork)];
    const locations=(k,span)=>layoutGuides?anchors.flatMap(e=>[e[k],e[k]+e[span]/2,e[k]+e[span]]):[];
    const choose=(edge,k,span,shift,near,far)=>{
      if(edge&&!edge.includes(near)&&!edge.includes(far))return {delta:0,guide:null};
      const values=!edge?[r[k]+shift,r[k]+r[span]/2+shift,r[k]+r[span]+shift]:
        [r[k]+(edge.includes(far)?r[span]:0)+shift];
      return layoutMath.snapCoordinate(values,locations(k,span),snap);
    };
    const gx=choose(d.edge,'x','w',dx,'w','e'),gy=choose(d.edge,'y','h',dy,'n','s');
    dx+=gx.delta;dy+=gy.delta;
    layoutGuideX=gx.guide;layoutGuideY=gy.guide;
  }
  const next=d.edge?layoutMath.resize(r,d.edge,dx,dy,event.shiftKey||layoutAspect):layoutMath.move(r,dx,dy);
  const result=layoutPlan(d.layers,d.originals,next);
  if(!result){say('Rounded usable area boundary.');return;}
  d.changed=result.some((r,i)=>!layoutMath.same(r,d.originals[i]));
  d.layers.forEach((e,i)=>{
    if(d.changed)layoutAssign(e,result[i],d.originals[i]);
    else layoutRestoreOne(e,d.originals[i]);
    const node=$('watch').querySelector('.el[data-id="'+CSS.escape(e.id)+'"]');
    if(node)setStyle(node,e);
  });
  layoutOverlay();
  layoutUpdateFeedback();
}
function layoutRestoreOne(e,origin){
  Object.assign(e,layoutMath.rect(origin));
  if(origin.layoutOrigin)e.layoutOrigin=origin.layoutOrigin;else delete e.layoutOrigin;
  if(origin.touchBounds)e.touchBounds=origin.touchBounds;else delete e.touchBounds;
}
function layoutEndDrag(cancel=false){
  const d=drag;
  if(!d)return;
  drag=null;
  layoutGuideX=layoutGuideY=null;
  if(cancel)d.layers.forEach((e,i)=>layoutRestoreOne(e,d.originals[i]));
  else if(d.changed)recordEditorHistory(d.before);
  const watch=$('watch');
  if(watch.hasPointerCapture(d.pointer))watch.releasePointerCapture(d.pointer);
  render();
  if(cancel)say('Drag cancelled. Geometry unchanged.');
}
function layoutInspector(root){
  const layers=layoutEditableSelection();
  if(!layers.length)return;
  const box=layoutMath.group(layers),single=layers.length===1?layers[0]:null;
  const title=document.createElement('h3');title.textContent=single?'Geometry':'Group geometry';root.append(title);
  const row=document.createElement('div');row.className='layout-fields';
  function numeric(label,value,change){
    const tag=document.createElement('label'),i=document.createElement('input');
    tag.textContent=label;i.type='number';i.step='1';i.value=value;
    i.onchange=()=>{
      if(!Number.isInteger(i.valueAsNumber)||!change(i.valueAsNumber))i.value=value;
    };
    tag.append(i);row.append(tag);
  }
  for(const [key,label] of [['x','X (px)'],['y','Y (px)'],['w','Width (px)'],['h','Height (px)']]){
    numeric(label,box[key],value=>{
      if(key==='x'||key==='y')return layoutApplyGroup({...box,[key]:value});
      const dx=key==='w'?value-box.w:0,dy=key==='h'?value-box.h:0;
      if(value<1)return false;
      return layoutApplyGroup(layoutMath.resize(box,key==='w'?'e':'s',dx,dy,layoutAspect));
    });
  }
  root.append(row);
  function check(label,checked,fn){
    const title=document.createElement('label'),i=document.createElement('input');
    i.type='checkbox';i.checked=checked;title.className='change-filter';title.append(i,' '+label);
    i.onchange=()=>fn(i.checked);root.append(title);
  }
  check('Keep aspect ratio',layoutAspect,value=>{layoutAspect=value;});
  if(single&&layoutCanBleed(single))check('Allow decorative bleed',!!single.layoutBleed,value=>{
    checkpoint();single.layoutBleed=value;render();
  });
  if(layers.some(e=>e.layoutOrigin)){
    const reset=document.createElement('button');reset.textContent='Reset original geometry';
    reset.onclick=()=>{
      checkpoint();
      for(const e of layers){
        if(!e.layoutOrigin)continue;
        Object.assign(e,e.layoutOrigin.art);
        if(e.layoutOrigin.touch)e.touchBounds={...e.layoutOrigin.touch};else delete e.touchBounds;
        delete e.layoutOrigin;
      }
      render();say('Original geometry restored. Other layer properties were kept.');
    };
    root.append(reset);
  }
  const align=document.createElement('div');align.className='screen-tools';
  for(const [text,k,delta] of [['Center horizontally','x',Math.round((W-box.w)/2)],['Center vertically','y',Math.round((H-box.h)/2)]]){
    const b=document.createElement('button');b.textContent=text;b.onclick=()=>layoutApplyGroup({...box,[k]:delta});align.append(b);
  }
  root.append(align);
  if(single&&layoutControl(single))layoutTouchEditor(root,single);
  if(layers.length>1){
    const row=document.createElement('div');row.className='screen-tools';
    for(const [text,axis] of [['Align left edges','x'],['Align top edges','y']]){
      const b=document.createElement('button');b.textContent=text;
      b.onclick=()=>{
        const plans=layers.map(e=>({...layoutMath.rect(e),[axis]:box[axis]}));
        if(!plans.every((r,i)=>layoutOwnPosition(layers[i],r)&&(!layers[i].touchBounds||layoutMath.safe(layoutMath.transform(layers[i].touchBounds,layers[i],r))))){say('Alignment would move a layer outside the rounded usable area.');return;}
        if(!plans.some((r,i)=>!layoutMath.same(r,layers[i])))return;
        checkpoint();layers.forEach((e,i)=>layoutAssign(e,plans[i],{...e}));render();
      };
      row.append(b);
    }
    root.append(row);
  }
}

function layoutBlockReason(e){
  if(!preview||!layoutControl(e)||(!layoutAuthored(e)&&!current().pageId))return '';
  return layoutValidatePage().find(w=>w.id===e.id&&w.touch)?.text||'';
}
function layoutTouchEditor(root,e){
  const title=document.createElement('h3');title.textContent='Touch region';root.append(title);
  const note=document.createElement('small');note.className='binding-note';
  note.textContent='Art is what you see. Touch bounds are where Preview accepts a press. Editing art moves and scales any separate touch area with it.';
  root.append(note);
  const tag=document.createElement('label'),toggle=document.createElement('input');
  tag.className='change-filter';toggle.type='checkbox';toggle.checked=!!e.touchBounds;
  tag.append(toggle,' Separate touch bounds');root.append(tag);
  const setOrigin=()=>{
    if(!e.layoutOrigin)e.layoutOrigin={art:layoutMath.rect(e),touch:e.touchBounds?{...e.touchBounds}:null};
  };
  toggle.onchange=()=>{
    checkpoint();setOrigin();
    if(toggle.checked)e.touchBounds=layoutMath.rect(e);else delete e.touchBounds;
    render();
  };
  if(!e.touchBounds)return;
  const row=document.createElement('div');row.className='layout-fields';
  for(const [key,name] of [['x','Touch X (px)'],['y','Touch Y (px)'],['w','Touch width (px)'],['h','Touch height (px)']]){
    const label=document.createElement('label'),input=document.createElement('input');
    label.textContent=name;input.type='number';input.step='1';input.value=e.touchBounds[key];
    input.onchange=()=>{
      const next={...e.touchBounds,[key]:input.valueAsNumber};
      if(!layoutMath.valid(next)){
        input.value=e.touchBounds[key];say('Touch bounds must fit inside the 410 × 502 watch.');return;
      }
      if(layoutMath.same(next,e.touchBounds))return;
      checkpoint();e.touchBounds=next;render();
    };
    label.append(input);row.append(label);
  }
  root.append(row);
}
function layoutHit(watch,n,e){
  if(!preview||!e.touchBounds||!layoutControl(e))return n;
  const area=document.createElement('div');
  area.className='layout-hit';
  area.dataset.hitFor=e.id;
  layoutSetPosition(area,e.touchBounds);
  if(layoutBlockReason(e))area.classList.add('layout-hit-invalid');
  n.style.pointerEvents='none';
  watch.append(area);
  return area;
}
function layoutValidateMetadata(p){
  for(const screen of p.screens)for(const e of screen.els){
    if(e.customLayer!==undefined&&typeof e.customLayer!=='boolean')throw Error('Invalid custom layer marker on '+screen.name+'.');
    if(e.touchBounds!==undefined&&
      (e.type!=='button'||!layoutMath.valid(e.touchBounds)))throw Error('Invalid touch bounds on '+screen.name+'.');
    if(e.layoutBleed!==undefined&&
      (typeof e.layoutBleed!=='boolean'||e.layoutBleed&&!layoutCanBleed(e)))throw Error('Invalid decorative bleed on '+screen.name+'.');
    if(e.layoutOrigin!==undefined&&(!e.layoutOrigin||!layoutMath.valid(e.layoutOrigin.art)||
      (e.layoutOrigin.touch!==null&&!layoutMath.valid(e.layoutOrigin.touch))))throw Error('Invalid original geometry on '+screen.name+'.');
  }
}
function layoutExportLimitations(p){
  const stock=p.screens.filter(s=>!s.pageId),prototypes=p.screens.filter(s=>s.pageId);
  const changes=stock.flatMap(s=>s.els.filter(e=>e.customLayer||e.touchBounds||
    (e.layoutOrigin&&!layoutMath.same(e,e.layoutOrigin.art))).map(e=>s.name+' / '+layoutName(e)));
  if(prototypes.length)changes.push(...prototypes.map(s=>s.name+' (custom screen)'));
  return changes;
}

const layoutAutosaveKey='protonlink.editor.autosave.v1';
let layoutAutosaveTimer;
let layoutImportReview=null;
function layoutQueueAutosave(){
  clearTimeout(layoutAutosaveTimer);
  const draft=project;
  layoutAutosaveTimer=setTimeout(()=>{
    if(drag){layoutQueueAutosave();return;}
    if(draft!==project)return;
    const indicator=$('layoutAutosaveStatus');
    try{
      const {data}=workshopData(project);
      localStorage.setItem(layoutAutosaveKey,JSON.stringify({data,screen,savedAt:Date.now()}));
      $('restoreAutosave').disabled=false;
      indicator.textContent='Draft autosaved locally.';
    }catch{
      indicator.textContent='Could not autosave. Your last recovery copy was kept; download a backup.';
    }
  },1200);
}
function layoutRefreshRecoveryAvailability(){
  try{$('restoreAutosave').disabled=!localStorage.getItem(layoutAutosaveKey);}
  catch{$('restoreAutosave').disabled=true;}
}
function layoutStageImport(draft,profile,name,attempt,adjusted,home=''){
  const dialog=$('layoutImportDialog'),summary=$('layoutImportDetails');
  const limits=layoutExportLimitations(draft);
  const lines=[
    'File: '+name,
    draft.screens.length+' screens · '+draft.screens.reduce((n,s)=>n+s.els.length,0)+' layers',
    (profile?profile.buttons.length:buttonRecords(draft).profile.buttons.length)+' supported button assignments or artwork entries',
    ...(limits.length?[limits.length+' authored layout change(s); use Local watch build to validate and compile them.']:[]),
    ...(rigTagCount(draft)?[rigTagCount(draft)+' generation visibility tag(s) for Preview and local builds.']:[]),
    ...(adjusted?[adjusted+' legacy hold duration(s) restored to their guarded minimum.']:[]),
    'Your current draft stays available in the Artwork preset list in this tab. Download a backup to keep it beyond this tab.'
  ];
  summary.replaceChildren(...lines.map(text=>{const p=document.createElement('p');p.textContent=text;return p;}));
  layoutImportReview={draft,profile,name,attempt,home};
  dialog.showModal();
}
function layoutInitDraftTools(){
  layoutRefreshRecoveryAvailability();
  $('layoutBackup').onclick=()=>{
    download('protonlink-draft-backup.json',JSON.stringify(project,null,2),'application/json');
    say('Downloaded the current draft, including any custom layout.');
  };
  $('restoreAutosave').onclick=async()=>{
    const attempt=beginEditorOpen();
    try{
      const saved=JSON.parse(localStorage.getItem(layoutAutosaveKey)||'null');
      if(!saved||typeof saved.data!=='string'||typeof saved.screen!=='string')throw Error('No autosaved draft found.');
      await readEditorDraft(saved.data,'Autosaved draft',attempt,{inspect:true,home:saved.screen});
    }catch(error){if(attempt.current())say('Could not recover the autosave: '+error.message);}
  };
  $('layoutImportDialog').addEventListener('close',()=>{layoutImportReview=null;});
  $('layoutApplyImport').onclick=()=>{
    const staged=layoutImportReview;
    if(!staged)return;
    const dialog=$('layoutImportDialog');
    dialog.close();
    if(!staged.attempt.current()||!staged.attempt.unchanged()){
      say('Your draft changed while reviewing the import. Open the file again to replace the working view.');return;
    }
    openCustomDraft(staged.draft,staged.name);
    if(staged.home)switchScreen(staged.home);
    say('Opened '+staged.name+'. The previous draft is still in the artwork list for this tab.');
  };
}
