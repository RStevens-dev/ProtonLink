import {
  readWorkshopPreview, decodeWorkshopImages, MAX_LAYOUT_BYTES, STOCK_PAGES,
  workshopInitial, workshopRig, showWorkshopField, workshopFieldText, workshopCommand, executeWorkshopCommand,
} from './workshop-layout.js';
import {buttonAction} from './button-profile.js';
import {dispatch} from './model.js';

const $=id=>document.getElementById(id);
const watch=$('workshopWatch'), title=$('pageTitle'), status=$('workshopStatus');
const file=$('compiledFile'), dialog=$('loadReview');
let project=null, pending=null, version=0, location=null, returnPage=null, state=workshopInitial(), hold=null;
const say=msg=>{status.textContent=msg;};
const setElement=(tag,cls,label)=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(label)node.textContent=label;
  return node;
};
const absolute=(node,rect)=>{
  node.style.left=rect.x/410*100+'%';
  node.style.top=rect.y/502*100+'%';
  node.style.width=rect.w/410*100+'%';
  node.style.height=rect.h/502*100+'%';
};
function cancelHold(){
  if(!hold)return;
  const previous=hold;
  hold=null;
  clearTimeout(previous.timer);
  delete previous.el.dataset.holding;
  if(previous.pointer!=null&&previous.el.hasPointerCapture(previous.pointer))
    previous.el.releasePointerCapture(previous.pointer);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelHold();});
window.addEventListener('blur',cancelHold);
function inputHold(el,delay,reason,run){
  const start=(pointer,key,x,y)=>{
    const blocked=reason();
    if(blocked){say(blocked+'. No command sent.');return;}
    if(!delay||hold)return;
    hold={el,pointer,key,x,y};
    const own=hold;
    el.dataset.holding='true';
    if(pointer!=null)el.setPointerCapture(pointer);
    own.timer=setTimeout(()=>{
      if(hold!==own)return;
      cancelHold();
      run(delay);
    },delay);
  };
  el.addEventListener('pointerdown',e=>{
    if(e.button===0&&e.isPrimary&&delay){e.preventDefault();el.focus({preventScroll:true});start(e.pointerId,null,e.clientX,e.clientY);}
  });
  el.addEventListener('pointermove',e=>{
    // Threshold is in watch pixels, so a phone-sized preview cancels at the
    // same logical distance as a full-size view.
    const scale=(watch.getBoundingClientRect().width||410)/410;
    if(hold?.el===el&&hold.pointer===e.pointerId&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>18*scale)
      cancelHold();
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])
    el.addEventListener(name,e=>{if(hold?.el===el&&hold.pointer===e.pointerId)cancelHold();});
  el.addEventListener('keydown',e=>{
    if(e.key==='Escape'){cancelHold();return;}
    if(!delay||![' ','Enter'].includes(e.key))return;
    e.preventDefault();
    if(!e.repeat)start(null,e.key,0,0);
  });
  el.addEventListener('keyup',e=>{
    if(hold?.el===el&&hold.key===e.key){e.preventDefault();cancelHold();}
  });
  el.addEventListener('blur',()=>{if(hold?.el===el)cancelHold();});
  el.addEventListener('click',()=>{
    if(delay)return;
    const blocked=reason();
    if(blocked)say(blocked+'. No command sent.');
    else run(0);
  });
}
function lock(){
  cancelHold();
  state=dispatch(state,{type:'lock'});
  location=null;
  returnPage=null;
  say('Field Lock engaged. Hold to unlock the simulated watch.');
  render();
}
function route(routeIndex){
  cancelHold();
  if(state.locked)return;
  if(routeIndex===-11){lock();return;}
  if(routeIndex<0)returnPage=location;
  location=routeIndex;
  render();
}
function render(){
  cancelHold();
  watch.replaceChildren();
  watch.dataset.showTouches=String($('showTouches').checked);
  $('relock').disabled=!project||state.locked;
  if(!project){
    title.textContent='No layout loaded';
    return;
  }
  if(state.locked){
    title.textContent='Field Lock';
    const screen=setElement('div','workshop-safe-screen');
    screen.append(setElement('h3','','FIELD LOCK'),setElement('p','','Protected system screen'));
    const unlock=setElement('button','','Hold 2 seconds to unlock');
    unlock.type='button';
    inputHold(unlock,2000,()=>'',()=>{
      state={...state,locked:false};
      location=project.entry;
      say('Watch unlocked for rehearsal. Equipment commands still require a fresh simulated link.');
      render();
      watch.querySelector('button')?.focus({preventScroll:true});
    });
    screen.append(unlock);watch.append(screen);
    return;
  }
  if(location<0){
    title.textContent=STOCK_PAGES.get(location);
    const screen=setElement('div','workshop-safe-screen');
    screen.append(setElement('h3','',title.textContent),
      setElement('p','','Protected or stock screen in firmware. This local rehearsal cannot open equipment setup.'));
    const back=setElement('button','','Return to authored screen');
    back.type='button';back.onclick=()=>{location=returnPage??project.entry;returnPage=null;render();};
    screen.append(back);watch.append(screen);
    return;
  }
  const scene=project.pages[location];
  title.textContent=scene.name;
  const backdrop=setElement('img');
  backdrop.src=scene.image;backdrop.alt='';
  watch.append(backdrop);
  const selectedRig=$('sampleRig').value;
  for(const f of scene.fields){
    if(!showWorkshopField(f,state,selectedRig))continue;
    const field=setElement('span','workshop-field',workshopFieldText(f,state,selectedRig));
    field.dataset.layer=f.id;
    field.style.setProperty('--field-size',f.font/4.10+'cqw');
    field.style.color=f.fg;field.style.backgroundColor=f.bg;
    absolute(field,f.rect);watch.append(field);
  }
  for(const b of scene.buttons){
    const hit=setElement('button','workshop-hit');
    hit.type='button';hit.dataset.layer=b.id;
    const command=()=>workshopCommand(b,state,$('sampleRig').value,$('sampleSupport').checked);
    const why=()=>b.route===-1?(command().reason??''):'';
    const reason=why();
    const label=b.route===-1?buttonAction(b.action,state).label:b.label;
    hit.setAttribute('aria-label',(b.hold_ms?'Hold to ':'')+label);
    hit.setAttribute('aria-disabled',String(Boolean(reason)));
    if(reason)hit.title=reason;
    absolute(hit,b.touch);
    inputHold(hit,b.hold_ms,why,elapsed=>{
      if(b.route!==-1){route(b.route);watch.querySelector('button')?.focus({preventScroll:true});return;}
      const result=executeWorkshopCommand(b,state,$('sampleRig').value,$('sampleSupport').checked,elapsed);
      if(result.reason){say(result.reason+'. No command sent.');return;}
      state=result.state;
      say('Simulated: '+result.label+'. No equipment traffic.');
      render();
      [...watch.querySelectorAll('button')].find(node=>node.dataset.layer===b.id)?.focus({preventScroll:true});
    });
    watch.append(hit);
  }
}
file.addEventListener('change',async()=>{
  const input=file.files?.[0];
  file.value='';
  if(!input)return;
  const selection=++version;
  pending=null;
  try {
    if(input.size>MAX_LAYOUT_BYTES)throw Error('Compiled preview is too large.');
    const incoming=readWorkshopPreview(await input.text());
    await decodeWorkshopImages(incoming);
    if(selection!==version)return;
    pending=incoming;
    $('loadSummary').textContent=incoming.pages.length+' authored page(s). Entry: '+incoming.pages[incoming.entry].name+'.';
    dialog.showModal();
  } catch(error){
    if(selection===version)say('Preview not opened: '+error.message+(project?' Previous preview kept.':''));
  }
});
$('openPreview').addEventListener('click',()=>{
  if(!pending)return;
  project=pending;
  pending=null;
  dialog.close();
  state=workshopInitial();
  $('statusSample').value='offline';$('sampleRig').value='unknown';$('sampleSupport').checked=true;
  lock();
});
$('cancelPreview').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{pending=null;});
$('relock').addEventListener('click',lock);
$('statusSample').addEventListener('change',()=>{
  const sample=$('statusSample').value;
  const locked=state.locked;
  state=dispatch({...state,locked},{type:'scenario',value:sample});
  state.locked=locked;
  say(sample==='offline'?'No fresh simulated equipment status. Navigation still works.':'Using fresh simulated equipment status.');
  render();
});
$('sampleRig').addEventListener('change',()=>{
  const known=workshopRig(state,$('sampleRig').value);
  say(known==='unknown'?'Generation unknown: showing All rigs fields only.':'Showing the selected sample rig’s display fields.');
  render();
});
$('sampleSupport').addEventListener('change',render);
$('showTouches').addEventListener('change',()=>{watch.dataset.showTouches=String($('showTouches').checked);});
render();
