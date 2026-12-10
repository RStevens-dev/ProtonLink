// Offline compatibility checks used by the editor and the local compiler.
// Do not put renderer, network, or project-mutation code here.
(() => {
  'use strict';
  const WIDTH=410,HEIGHT=502;
  const protectedPages=['Field Lock','Connection'];
  const editableStock=new Set(['Pack','Audio','Music','More','Stream','Sensors','Power']);
  const stock=new Set([...editableStock,'Settings','Connection','Field Lock','Library']);
  const recovery=new Set(['More','Settings','Connection']);
  const bindings=new Set(['','pack_voltage','pack_temperature','wand_current','pack_status',
    'pack_power_level','pack_hardware','stream_window','lockout','equipment_link','watch_status',
    'watch_battery','watch_charging','usb_power','system_temperature','wifi_signal','uptime']);
  const textFits=(text,limit)=>typeof text==='string'&&text.length<=limit&&!/[\x00-\x08\x0b-\x1f\x7f]/.test(text);
  const validBox=b=>b&&['x','y','w','h'].every(k=>Number.isInteger(b[k]))&&
    b.x>=0&&b.y>=0&&b.w>0&&b.h>0&&b.x+b.w<=WIDTH&&b.y+b.h<=HEIGHT;
  const safeBox=b=>validBox(b)&&[b.x,b.x+b.w].every(x=>[b.y,b.y+b.h].every(y=>
    x>=8&&x<=WIDTH-8&&y>=8&&y<=HEIGHT-8&&
    (x-Math.max(62,Math.min(WIDTH-62,x)))**2+(y-Math.max(62,Math.min(HEIGHT-62,y)))**2<=54**2));
  const overlaps=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
  const validArt=src=>typeof src==='string'&&src.length<=2_666_668&&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(src);
  const flattenLayers=page=>{
    const positions=new Map(page.els.map((e,i)=>[e.id,i]));
    return JSON.stringify(page.els.map(e=>Object.fromEntries(Object.keys(e).sort()
      .filter(k=>!['id','layoutOrigin','pageTitleLayer'].includes(k))
      .map(k=>[k,k==='sliderLink'&&positions.has(e[k])?positions.get(e[k]):e[k]]))));
  };

  function check(design,ref,allowedActions,{neutral=false}={}){
    const issues=[],report=(message,page=null,layer=null)=>issues.push({
      message,page:page?.name??null,layer:layer?.id??null,
      label:layer?.text?.replaceAll('\n',' ').trim()||layer?.id||null
    });
    if(neutral) {
      report('Start a watch build from the full Visual Editor with its original stock recovery pages. The standalone theme template is for artwork.');
      return {issues,pages:[]};
    }
    const actions=new Set(allowedActions);
    const baselines=new Map(ref.screens.map(p=>[p.name,p]));
    const byName=new Map(design.screens.map(p=>[p.name,p]));
    const differs=p=>!baselines.has(p.name)||flattenLayers(p)!==flattenLayers(baselines.get(p.name));
    for(const name of protectedPages){
      const p=byName.get(name);
      if(!p||differs(p))report(name+' is protected; keep the stock recovery screen unchanged.',p);
    }
    if(!byName.has('Pack'))report('Restore the Pack entry screen.');
    const pages=design.screens.filter(p=>{
      if(p.editorHidden)report('Hidden stock pages cannot be removed from a watch build. Restore this screen first.',p);
      if(p.name==='Pack'||p.pageId)return true;
      if(protectedPages.includes(p.name)||!differs(p))return false;
      if(!editableStock.has(p.name)){
        report('This stock screen must stay unchanged in a watch build.',p);
        return false;
      }
      return true;
    });
    if(pages.length>8)report('A watch build can have up to 8 authored pages, including Pack.');
    if(pages.some(p=>p.name==='Music')&&design.fixedButtons)
      report('Restore the fixed Music shortcut customizations, or keep the stock Music screen.',byName.get('Music'));
    const aliases=new Map(pages.flatMap(p=>[[p.name,p],...(p.pageId?[[p.pageId,p]]:[])]));
    const routes=new Map(pages.map(p=>[p,[]]));
    const exits=new Set();
    for(const p of pages){
      if(!textFits(p.name,96))report('Screen names may have up to 96 characters and no hidden control characters.',p);
      if(p.els.length>96)report('This screen has over 96 layers. Remove some before building.',p);
      const ids=new Set(),touches=[];
      let controls=0,fields=0;
      for(const e of p.els){
        const at=message=>report(message,p,e);
        if(!/^[A-Za-z0-9_-]{1,96}$/.test(e.id)||ids.has(e.id))at('Layer IDs must be valid and unique.');
        ids.add(e.id);
        if(e.visible===false)continue;
        if(!validBox(e))at('Fit this layer inside the 410 × 502 canvas in whole pixels.');
        if(e.type==='image'&&e.src&&!validArt(e.src))at('Use an embedded PNG, JPEG, or WebP up to 2 MB.');
        if(e.type==='slider'||e.sliderLink)at('Custom sliders are not supported. Use stock Audio or a volume step button.');
        const target=e.target,action=e.buttonCommand||e.action;
        if(target||action){
          controls++;
          if(e.type!=='button'||(target&&action))at('Give a button either a destination or a command, never both.');
          if(target){
            if(aliases.has(target))routes.get(p).push(aliases.get(target));
            else if(!stock.has(target))at('Navigation destination is missing or not supported: '+target+'.');
            else if(recovery.has(target))exits.add(p);
          }
          if(action&&!actions.has(action))at('Unsupported action. Choose a reviewed GPStar command.');
          const hit=e.touchBounds??e;
          if(!safeBox(e)||!safeBox(hit)||hit.w<44||hit.h<44||!overlaps(e,hit)){
            at('Keep art and touch inside the rounded safe area and overlapping. Touch must be at least 44 × 44 px.');
          }else{
            const previous=touches.find(b=>overlaps(b.hit,hit));
            if(previous)at('Touch region overlaps '+previous.label+'. Move it before building.');
            touches.push({hit,label:e.text.trim()||target||action});
          }
          if(!textFits(e.text.replaceAll('\n',' ').trim()||target||action,96))at('Keep button labels at 96 characters or fewer.');
          const hold=e.hold??0;
          if(!Number.isInteger(hold)||hold<0||hold>10000||(target&&hold))at('Hold time must be 0–10000 ms. Navigation is tap-only.');
        }
        const binding=e.bindingFormat==='design'?'':e.binding||'';
        const tag=e.rigVisibility??'all';
        if(!bindings.has(binding))at('Unsupported display binding. Use Design text or a stock screen.');
        if(![undefined,null,'','design','sample'].includes(e.bindingFormat))at('Choose Design text or Field value with units.');
        if(binding==='pack_temperature'&&tag==='gpstar-i')at('Pack Temperature requires GPStar Gen II; select All rigs or Gen II.');
        if(binding||tag!=='all'){
          fields++;
          if(!['label','crt','panel'].includes(e.type)||target||action)at('Live data and rig tags belong on a read-only display layer.');
          if(!textFits(e.text,120))at('Keep display text at 120 characters or fewer.');
        }
      }
      if(controls>64||fields>64)report('This page supports up to 64 controls and 64 readouts.',p);
    }
    const reachable=new Set(aliases.has('Pack')?[aliases.get('Pack')]:[]);
    for(const p of reachable)for(const target of routes.get(p))reachable.add(target);
    let grew;
    do{
      grew=false;
      for(const [p,targets] of routes)if(!exits.has(p)&&targets.some(target=>exits.has(target))){exits.add(p);grew=true;}
    }while(grew);
    for(const p of pages){
      if(!reachable.has(p))report('No route from Pack. Add a reachable button that opens this screen.',p);
      if(!exits.has(p))report('No recovery route back to the stock menus. Add a route to stock More, Settings, or Connection.',p);
    }
    for(const [name,src] of Object.entries(design.themeArt??{})){
      if(!validArt(src))report('Replace the invalid embedded theme artwork for '+name+'.');
    }
    if(design.themeAudioOptions&&!validArt(design.themeAudioOptions))report('Replace the invalid Audio Options artwork.');
    return {issues,pages:pages.map(p=>p.name)};
  }
  globalThis.ProtonLinkWatchPreflight=Object.freeze({check});
})();
