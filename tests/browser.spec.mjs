import {test,expect} from '@playwright/test';
import {spawn} from 'node:child_process';
let server;
test.beforeAll(async()=>{server=spawn('python',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});for(let i=0;i<40;i++){try{if((await fetch('http://127.0.0.1:8765/simulator/')).ok)return}catch{}await new Promise(r=>setTimeout(r,250))}throw Error('Server unavailable')});
test.afterAll(()=>server?.kill());
test('favorites remain available in pack tools',async({page})=>{await page.setViewportSize({width:1500,height:900});await page.goto('http://127.0.0.1:8765/simulator/');await page.locator('[data-tab="field"]').click();await page.locator('#fieldSearch').fill('503');await expect(page.locator('#fieldTracks button')).toHaveCount(1);await page.locator('#fieldTracks button').click();await expect(page.locator('#fieldTracks button')).toHaveText('★');await page.reload();await page.locator('[data-tab="field"]').click();await page.locator('#fieldSearch').fill('503');await expect(page.locator('#fieldTracks button')).toHaveText('★')});

test('display preferences, startup and observed session panel',async({page})=>{await page.setViewportSize({width:1500,height:900});await page.goto('http://127.0.0.1:8765/simulator/');await expect(page.locator('#bootLayer')).toBeHidden();await page.locator('[data-tab="immersion"]').click();await page.locator('#finishPick').selectOption('tactical');await expect(page.locator('#watch')).toHaveAttribute('data-finish','tactical');await expect(page.locator('#filterPick,#innerPick,#cavityPick,#fanPick,#lightingProfile')).toHaveCount(0);await expect(page.locator('#packGraphic')).not.toContainText('N-FILTER');await page.locator('#replayBoot').click();await expect(page.locator('#bootLayer')).toBeVisible();await page.locator('#skipBoot').click();await expect(page.locator('#bootLayer')).toBeHidden();await expect(page.locator('#fieldStats')).toContainText('Observed pack on');await page.reload();await expect(page.locator('#watch')).toHaveAttribute('data-finish','tactical')});

test('live transport invokes native fetch with Window receiver',async({page})=>{await page.goto('http://127.0.0.1:8765/simulator/');await page.route('**/bridge/status',route=>route.fulfill({json:{pack:'Idle'}}));const result=await page.evaluate(async()=>{const native=window.fetch;window.fetch=function(...args){if(this!==window)throw new Error('Invalid fetch receiver');return native.apply(window,args)};try{const {ReadOnlyTransport}=await import('/simulator/live.js');return await new ReadOnlyTransport().get('status')}finally{window.fetch=native}});expect(result).toEqual({pack:'Idle'})});

test('legacy physical status renders in read-only connection',async({page})=>{await page.goto('http://127.0.0.1:8765/simulator/');await page.route('**/bridge/info',r=>r.fulfill({json:{mode:'read-only'}}));await page.route('**/bridge/status',r=>r.fulfill({json:{"mode":"Super Hero","modeID":1,"theme":"1984","themeID":2,"switch":"Ready","pack":"Powered","power":"1","safety":"Safety Off","wand":"Connected","wandPower":"Idle","wandMode":"Proton Stream","firing":"Idle","cable":"Connected","cyclotron":"Normal","cyclotronLid":true,"temperature":"Normal","musicPlaying":false,"musicPaused":false,"musicCurrent":500,"musicStart":500,"musicEnd":514,"volMaster":10,"volEffects":100,"volMusic":100,"battVoltage":5.26,"wandAmps":0,"apClients":1,"wsClients":0}}));await page.route('**/bridge/config/device',r=>r.fulfill({json:{songList:'Theme'}}));await page.route('**/bridge/openapi.json',r=>r.fulfill({status:404}));await page.locator('[data-tab="connection"]').click();await page.locator('#connectReal').click();await expect(page.locator('#liveRaw')).toContainText('Super Hero');await expect(page.locator('#packData')).toContainText('5.26 V');await expect(page.locator('#packData')).toContainText('Unknown');await expect(page.locator('#connectionMode')).toContainText('READ ONLY');await expect(page.locator('#physical button').first()).toBeDisabled()});

test('WebSocket reconnect updates equipment lights and stops on disconnect', async ({page}) => {
  const {readFile} = await import('node:fs/promises');
  const raw = JSON.parse(await readFile(new URL('./fixtures/legacy-gen1-status.json',import.meta.url)));
  const peers = [];
  await page.routeWebSocket('ws://127.0.0.1:8766/ws', socket => peers.push(socket));
  await page.route('**/bridge/**', route => {
    const path = new URL(route.request().url()).pathname;
    const json = path.endsWith('/info') ? {mode:'read-only',websocket:'ws://127.0.0.1:8766/ws'} :
      path.endsWith('/status') ? raw : path.endsWith('/config/pack') ?
      {prefsAvailable:true,ledCycLidCount:20} : {prefsAvailable:true};
    return route.fulfill({json});
  });
  await page.goto('http://127.0.0.1:8765/simulator/');
  await page.locator('[data-tab="connection"]').click();
  await page.locator('#connectReal').click();
  await expect(page.locator('.discovered-outer')).toHaveCount(20);
  await expect.poll(()=>peers.length).toBe(1);
  peers[0].close();
  await expect.poll(()=>peers.length).toBe(2);
  peers[1].send(JSON.stringify({...raw,pack:'Idle'}));
  await expect(page.locator('.discovered-outer').first()).toHaveAttribute('fill','#533033');
  await page.locator('#disconnectReal').click();
  await expect(page.locator('#connectionMode')).toHaveText('SIMULATION');
});

test('current GPStar telemetry recovers after Attenuator reports a pack version mismatch', async ({page}) => {
  const {readFile} = await import('node:fs/promises');
  const raw = JSON.parse(await readFile(new URL('./fixtures/gpstar-v6.2.2-status.json', import.meta.url)));
  let packSynced = false;
  await page.route('**/bridge/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/info')) return route.fulfill({json:{mode:'read-only'}});
    if (path.endsWith('/status')) return route.fulfill({json:packSynced ? raw : {}});
    if (path.endsWith('/config/device')) {
      return route.fulfill({json:{packConn:packSynced ? 'Connected' : 'Version Mismatch'}});
    }
    return route.fulfill({status:404});
  });
  await page.goto('http://127.0.0.1:8765/simulator/');
  await page.locator('[data-tab="connection"]').click();
  await page.locator('#connectReal').click();
  await expect(page.locator('#liveMessage')).toContainText('pack firmware version mismatch');
  packSynced = true;
  await page.locator('#liveReadNow').click();
  await expect(page.locator('#liveRaw')).toContainText('Afterlife');
  await expect(page.locator('#liveCapabilities')).toContainText('"packConnection": "Connected"');
});

 test('public simulator starts in overview and reveals developer tools on request', async ({page})=>{
 await page.setViewportSize({width:1500,height:900});
 const hardwareRequests=[];
 await page.route('**/bridge/**',route=>{hardwareRequests.push(route.request().url());return route.abort()});
 await page.goto('http://127.0.0.1:8765/simulator/');
 await expect(page.locator('#benchMode')).toHaveText('OFFLINE SIMULATION');
 await expect(page.locator('[data-view="overview"]')).toBeVisible();
 await expect(page.locator('[data-tab="connection"]')).toBeVisible();
 await expect(page.locator('[data-tab="api"]')).toBeHidden();
 await page.locator('#developerToggle').click();
 await expect(page.locator('[data-tab="api"]')).toBeVisible();
 await page.locator('[data-tab="api"]').click();
 await expect(page.locator('[data-view="api"]')).toBeVisible();
 await page.locator('#developerToggle').click();
 await expect(page.locator('[data-view="overview"]')).toBeVisible();
 await expect(page.locator('[data-tab="api"]')).toBeHidden();
 expect(hardwareRequests).toEqual([]);
 });

 test('approved watch uses exported artwork and guarded pack controls', async ({page})=>{
 await page.setViewportSize({width:1500,height:900});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await expect(page).toHaveURL('http://127.0.0.1:8765/simulator/');
 await expect(page.locator('#layoutStatus')).toContainText('APPROVED ARTWORK');
 await expect(page.locator('#body')).toHaveAttribute('data-page','native-field');
 await expect(page.locator('#body')).toHaveCSS('background-image',/^url\("data:image\/png;base64,/);
 const hold=async(locator,ms)=>{const r=await locator.boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.waitForTimeout(ms);await page.mouse.up()};
 await hold(page.locator('#approvedUnlock'),2100);
 await expect(page.locator('#body')).toHaveAttribute('data-page','native-music');
 await page.getByRole('button',{name:'Pack',exact:true}).click();
 await expect(page.locator('#body')).toHaveAttribute('data-page','native-pack');
 const start=page.getByRole('button',{name:'Hold to start'}), stop=page.getByRole('button',{name:'Hold to stop'});
 await expect(start).toBeEnabled();await expect(stop).toBeDisabled();
 await hold(start,200);await expect(stop).toBeDisabled();
 await hold(start,1100);await expect(stop).toBeEnabled();
 await page.getByRole('button',{name:'Audio',exact:true}).click();
 await expect(page.locator('#body')).toHaveAttribute('data-page','native-audio');
 await expect(page.locator('[data-fader]')).toHaveCount(3);
 const slider=page.locator('[data-fader="master"]'),r=await slider.boundingBox();
 await page.mouse.move(r.x+r.width*.35,r.y+r.height/2);await page.mouse.down();await page.mouse.up();
 await expect(slider).toHaveAttribute('aria-valuenow','35');
 await expect(page.locator('#volumeStatus')).toHaveText('Volume synchronized');
 await page.getByRole('button',{name:'More',exact:true}).click();
 const lockButton=page.getByRole('button',{name:'FIELD LOCK',exact:true});
 await expect(lockButton).toHaveCount(1);
 await expect(lockButton).toHaveCSS('font-size','16px');
 await expect(lockButton).toHaveCSS('padding-top','32px');
 await lockButton.click();
 await expect(page.locator('#body')).toHaveAttribute('data-page','native-field');
 expect(errors).toEqual([]);
 });

test('artwork failure disables controls rather than showing obsolete UI',async({page})=>{
 await page.route('**/approved-assets.js',r=>r.abort());
 await page.goto('http://127.0.0.1:8765/simulator/?layout=legacy');
 await expect(page.locator('#layoutStatus')).toContainText('controls disabled');
 await expect(page.locator('#body')).toHaveAttribute('data-page','artwork-unavailable');
 await expect(page.locator('#watch button[data-act],#watch [data-quick]')).toHaveCount(0);
 await expect(page.locator('#layoutToggle')).toHaveCount(0);
});

 test('retired virtual equipment cannot be restored from saved preferences',async({page})=>{await page.addInitScript(()=>localStorage.setItem('protonlink.immersion',JSON.stringify({hardware:{profile:'rgb',inner:true,filter:true,cavity:true,fan:true}})));await page.goto('http://127.0.0.1:8765/simulator/');await expect(page.locator('#packGraphic svg')).toBeVisible();await expect(page.locator('#packGraphic .physical-cell')).toHaveCount(13);await expect(page.locator('#packGraphic [aria-label="Optional simulated hardware"]')).toHaveCount(0);await page.locator('#developerToggle').click();await page.locator('[data-tab="api"]').click();await expect(page.locator('#apiRoute option[value^="POST "]')).toHaveCount(0);});

test('approved watch keeps native proportions on a phone viewport',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('http://127.0.0.1:8765/simulator/');
 await expect(page.locator('#body')).toHaveAttribute('data-page','native-field');
 const watch=await page.locator('#watch').boundingBox();
 expect(watch.width).toBeGreaterThan(0);
 expect(Math.abs(watch.width/watch.height-410/502)).toBeLessThan(.02);
 expect(watch.x).toBeGreaterThanOrEqual(-1);
 expect(watch.x+watch.width).toBeLessThanOrEqual(391);
});

test('offline Field Lock connection opens bridge tools without unlocking or requesting hardware',async({page})=>{
 await page.setViewportSize({width:1500,height:900});
 const requests=[];await page.route('**/bridge/**',r=>{requests.push(r.request().url());return r.abort()});
 await page.goto('http://127.0.0.1:8765/simulator/');
 await expect(page.getByRole('button',{name:'CONNECTION',exact:true})).toHaveCount(0);
 await page.locator('#scenario').selectOption('offline');
 const connection=page.getByRole('button',{name:'CONNECTION',exact:true});
 await expect(connection).toBeVisible();
 await connection.click();
 await expect(page.locator('[data-view="connection"]')).toBeVisible();
 await expect(page.locator('#body')).toHaveAttribute('data-page','native-field');
 await expect(page.locator('#connectionMode')).toHaveText('SIMULATION');
 expect(requests).toEqual([]);
});

test('native display menu controls swipe navigation and identifies native-only settings',async({page})=>{
 await page.setViewportSize({width:1500,height:900});
 await page.goto('http://127.0.0.1:8765/simulator/');
 const unlock=async()=>{const r=await page.locator('#approvedUnlock').boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.waitForTimeout(2100);await page.mouse.up()};
 const display=async()=>{await page.getByRole('button',{name:'More',exact:true}).click();await page.getByRole('button',{name:'Setup',exact:true}).click();await page.getByRole('button',{name:'DISPLAY SETTINGS',exact:true}).click()};
 await unlock();await display();
 for(const name of ['FACE: NATIVE ONLY','DYNAMIC FACES: NATIVE ONLY','PKE CONTACT LABELS: NATIVE ONLY','MARQUEE COLOR: NATIVE ONLY'])await expect(page.getByRole('button',{name,exact:true})).toBeDisabled();
 await expect(page.locator('#dynamicPick,#ambientPick,#detailPick,#firingFacePick,#ventFacePick,#alarmFacePick')).toHaveCount(0);
 await page.getByRole('button',{name:'SWIPE NAVIGATION: ON',exact:true}).click();
 await expect(page.getByRole('button',{name:'SWIPE NAVIGATION: OFF',exact:true})).toBeVisible();
 await page.reload();await unlock();await display();
 await expect(page.getByRole('button',{name:'SWIPE NAVIGATION: OFF',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'BACK',exact:true}).click();await page.getByRole('button',{name:'BACK',exact:true}).click();
 await page.locator('#watch').getByRole('button',{name:'Music',exact:true}).click();
 const swipe=async()=>{const r=await page.locator('#body').boundingBox();await page.mouse.move(r.x+r.width*.75,r.y+r.height*.14);await page.mouse.down();await page.mouse.move(r.x+r.width*.25,r.y+r.height*.14,{steps:6});await page.mouse.up()};
 await swipe();await expect(page.locator('#body')).toHaveAttribute('data-page','native-music');
 await display();await page.getByRole('button',{name:'SWIPE NAVIGATION: OFF',exact:true}).click();
 await page.getByRole('button',{name:'BACK',exact:true}).click();await page.getByRole('button',{name:'BACK',exact:true}).click();await page.locator('#watch').getByRole('button',{name:'Music',exact:true}).click();
 await swipe();await expect(page.locator('#body')).toHaveAttribute('data-page','native-stream');
});

test('watch track search and title editing use the approved catalog without equipment requests',async({page})=>{
 await page.setViewportSize({width:1500,height:900});const requests=[];await page.route('**/bridge/**',r=>{requests.push(r.request().url());return r.abort()});
 await page.goto('http://127.0.0.1:8765/simulator/');
 const watch=page.locator('#watch'), key=name=>watch.getByRole('button',{name,exact:true});
 const unlock=async()=>{const r=await page.locator('#approvedUnlock').boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.waitForTimeout(2100);await page.mouse.up()};
 await unlock();await key('Track list').click();await key('SEARCH').click();await watch.getByRole('textbox',{name:'Track search'}).fill('504');
 // A telemetry render while the Apply button has focus must not replace the editor.
 await key('APPLY').focus();await page.evaluate(()=>document.getElementById('poll').click());
 await expect(watch.getByRole('textbox',{name:'Track search'})).toHaveValue('504');
 await key('APPLY').click();await expect(page.locator('#body')).toHaveAttribute('data-page','library');
 await expect(watch.locator('[data-act^="track:"]')).toHaveCount(1);await expect(watch.locator('[data-act="track:504"]')).toBeVisible();
 await key('TRACK TOOLS').click();await key('EDIT CURRENT TRACK TITLE').click();await watch.getByRole('textbox',{name:'Track title'}).fill('Custom Theme');await key('APPLY').click();
 await expect(watch).toContainText('Local title saved');await key('BACK').click();await key('RETURN TO MUSIC').click();await expect(watch).toContainText('Custom Theme');
 await page.reload();await unlock();await expect(watch).toContainText('Custom Theme');expect(requests).toEqual([]);
});


test('obsolete display preferences cannot restore a retired renderer',async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem('protonlink.preferences',JSON.stringify({faceId:'pke',preferences:{mainMode:'field',dock:'effects',followEra:true}}));
  localStorage.setItem('protonlink.immersion',JSON.stringify({visual:{dynamic:true,ambient:true,boot:false}}));
  localStorage.setItem('protonlink.beta.home','quick');
 });
 await page.goto('http://127.0.0.1:8765/simulator/?layout=legacy');
 const watch=page.locator('#watch');
 await expect(page.locator('#body')).toHaveAttribute('data-page','native-field');
 await expect(watch.locator('#fieldCanvas,#colorWheel,.ambient-display,.play-deck')).toHaveCount(0);
 const r=await page.locator('#approvedUnlock').boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.waitForTimeout(2100);await page.mouse.up();
 await expect(page.locator('#body')).toHaveAttribute('data-page','native-music');
 await expect(watch.locator('#fieldCanvas,#colorWheel,.ambient-display,.play-deck')).toHaveCount(0);
});

test('watch artwork presets preserve page, controls, lock, and equipment state', async ({page}) => {
  const calls=[];
  await page.route('**/bridge/**', async route=>{calls.push(route.request().url());await route.abort()});
  await page.setViewportSize({width:1500,height:900});
  await page.goto('http://127.0.0.1:8765/simulator/');
  const picker=page.locator('#watchTheme'), body=page.locator('#body');
  await expect(picker).toBeEnabled();
  await expect(picker.locator('option')).toHaveCount(4);
  expect(await picker.locator('option').evaluateAll(options=>options.map(o=>o.value))).toEqual(['original','made-in-ms-paint','slimed-style','digital-field-84']);
  const before=await body.evaluate(el=>el.style.backgroundImage);
  await picker.selectOption('made-in-ms-paint');
  await expect(page.locator('#layoutStatus')).toHaveText('Ghostbusters ’95 · WATCH ARTWORK');
  await expect(body).toHaveAttribute('data-page','native-field');
  expect(await body.evaluate(el=>el.style.backgroundImage)!==before).toBe(true);
  const unlock=await page.locator('#approvedUnlock').boundingBox();
  await page.mouse.move(unlock.x+unlock.width/2,unlock.y+unlock.height/2);
  await page.mouse.down();await page.waitForTimeout(2100);await page.mouse.up();
  await page.getByRole('button',{name:'Pack',exact:true}).click();
  await expect(body).toHaveAttribute('data-page','native-pack');
  const start=page.getByRole('button',{name:'Hold to start'});
  const rect=await start.boundingBox();
  const equipment=await page.locator('#packData').innerText();
  for(const [id,label] of [
    ['slimed-style','Slimed Style'],['digital-field-84','Digital Field'],
  ]){
    await picker.selectOption(id);
    await expect(page.locator('#layoutStatus')).toContainText(label);
    await expect(page.locator('#layoutStatus')).toContainText('WATCH ARTWORK');
    await expect(body).toHaveAttribute('data-page','native-pack');
    await expect(start).toBeEnabled();
    expect(await start.boundingBox()).toEqual(rect);
    expect(await page.locator('#packData').innerText()).toEqual(equipment);
  }
  await page.reload();
  await expect(picker).toHaveValue('digital-field-84');
  await expect(page.locator('#layoutStatus')).toContainText('Digital Field');
  await expect(body).toHaveAttribute('data-page','native-field');
  expect(calls).toEqual([]);
});

test('a saved retired theme falls back to the original without loading retired assets', async ({page})=>{
  const removed=['transit-dispatch','cryogenic-response','containment-forge','creator-template'];
  const requests=[];
  page.on('request',r=>{if(removed.some(id=>r.url().endsWith(`theme-${id}.js`)))requests.push(r.url());});
  await page.addInitScript(()=>localStorage.setItem('protonlink.watch-artwork','containment-forge'));
  await page.goto('http://127.0.0.1:8765/simulator/');
  await expect(page.locator('#watchTheme')).toHaveValue('original');
  await expect(page.locator('#layoutStatus')).toContainText('APPROVED ARTWORK');
  expect(requests).toEqual([]);
});

test('failed watch artwork fetch keeps the original controls and selected theme', async ({page})=>{
  await page.route('**/theme-slimed-style.js',r=>r.abort());
  await page.goto('http://127.0.0.1:8765/simulator/');
  const picker=page.locator('#watchTheme');
  await expect(picker).toBeEnabled();
  await picker.selectOption('slimed-style');
  await expect(page.locator('#layoutStatus')).toContainText('Artwork unchanged');
  await expect(picker).toHaveValue('original');
  await expect(page.locator('#approvedUnlock')).toBeVisible();
});

test('visual editor keeps each artwork draft while changing presets', async ({page})=>{
  await page.goto('http://127.0.0.1:8765/tools/visual-editor/index.html');
  const picker=page.locator('#editor-theme');
  await expect(picker.locator('option')).toHaveCount(4);
  expect(await picker.locator('option').evaluateAll(options=>options.map(o=>o.value))).toEqual(['original','made-in-ms-paint','slimed-style','digital-field-84']);
  await picker.selectOption('made-in-ms-paint');
  await expect(page.locator('#notice')).toContainText('Artwork switched');
  const before=await page.evaluate(()=>project.themeArt.pack);
  expect(before).toMatch(/^data:image\/webp;base64,/);
  await page.evaluate(()=>{current().els[0].text='unsaved working draft'});
  await picker.selectOption('slimed-style');
  await expect(picker).toBeEnabled();
  expect(await page.evaluate(()=>project.themeArt.pack)).not.toBe(before);
  expect(await page.evaluate(()=>current().els[0].text)).not.toBe('unsaved working draft');
  await picker.selectOption('made-in-ms-paint');
  await expect(picker).toBeEnabled();
  expect(await page.evaluate(()=>current().els[0].text)).toBe('unsaved working draft');
  expect(await page.evaluate(()=>project.themeAudioOptions)).toMatch(/^data:image\/webp;base64,/);
});

test('browser flasher is served locally and starts with every write disabled', async ({page}) => {
 const calls=[];
 await page.addInitScript(()=>{
   Object.defineProperty(navigator,'serial',{value:new EventTarget(),configurable:true});
 });
 await page.route('**/*',route=>{
   if(!route.request().url().startsWith('http://127.0.0.1:8765/')){
     calls.push(route.request().url());return route.abort();
   }
   return route.continue();
 });
 await page.goto('http://127.0.0.1:8765/flasher/');
 await expect(page.locator('#install')).toBeDisabled();
 await expect(page.locator('#restore')).toBeDisabled();
 await expect(page.locator('#connect')).toBeDisabled();
 await page.locator('#board').check();
 await expect(page.locator('#connect')).toBeEnabled();
 await expect(page.locator('#install')).toBeDisabled();
 await expect(page.locator('#restore')).toBeDisabled();
 expect(calls).toEqual([]);
});
test('owner exercises recover simulated Wi-Fi without unlocking or requesting a bridge',async({page})=>{
 await page.setViewportSize({width:1500,height:900});
 let bridgeRequests=0;
 await page.route('**/bridge/**',r=>{bridgeRequests++;return r.abort()});
 await page.goto('http://127.0.0.1:8765/simulator/');
 await expect(page.locator('#layoutStatus')).toContainText('BETA 1 · APPROVED ARTWORK');
 await page.locator('#practiceDemo').selectOption('weak');
 await page.locator('#startPractice').click();
 await expect(page.locator('#practiceNotes')).toContainText('virtual Wi-Fi link is down');
 await page.locator('[data-tab="connection"]').click();
 await expect(page.locator('#ownerConnection')).toContainText('Offline');
 await page.locator('[data-tab="overview"]').click();
 await page.locator('#recoverPractice').click();
 await page.locator('[data-tab="connection"]').click();
 await expect(page.locator('#ownerConnection')).toContainText('Simulated status');
 await expect(page.locator('#ownerControls')).toContainText('Field Lock is on');
 await page.locator('[data-tab="overview"]').click();
 await page.locator('#practiceDemo').selectOption('unsupported');
 await page.locator('#startPractice').click();
 await page.locator('[data-tab="connection"]').click();
 await expect(page.locator('#ownerCapabilities')).toContainText('Not available on the simulated Gen 1 profile');
 const downloadPromise=page.waitForEvent('download');
 await page.locator('#saveDiagnostics').click();
 const download=await downloadPromise;
 expect(download.suggestedFilename()).toBe('protonlink-diagnostics.json');
 const {readFile}=await import('node:fs/promises');
 expect(JSON.parse(await readFile(await download.path(),'utf8'))).toMatchObject({source:'simulation',fieldLock:true,connection:'live'});
 expect(bridgeRequests).toBe(0);
});
test('browser settings portability strips addresses and requires opt-in before replacing preferences',async({page})=>{
 await page.setViewportSize({width:1500,height:900});
 let bridgeRequests=0;
 await page.route('**/bridge/**',r=>{bridgeRequests++;return r.abort()});
 await page.goto('http://127.0.0.1:8765/simulator/');
 await expect(page.locator('#layoutStatus')).toContainText('BETA 1 · APPROVED ARTWORK');
 await page.locator('[data-tab="field"]').click();
 await page.locator('#packName').fill('Loaner');
 await page.locator('#packHost').fill('private-network.local');
 await page.locator('#savePack').click();
 const downloadPromise=page.waitForEvent('download');
 await page.locator('#exportPortable').click();
 const {readFile}=await import('node:fs/promises');
 const body=JSON.parse(await readFile(await (await downloadPromise).path(),'utf8'));
 expect(JSON.stringify(body)).not.toContain('private-network.local');
 expect(body.packProfiles[0].name).toBe('Loaner');
 body.packProfiles=[{name:'Convention',host:'untrusted-network.local',tracks:[]}];
 const file={name:'protonlink-browser-settings.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(body))};
 page.once('dialog',d=>d.dismiss());
 await page.locator('#importPortable').setInputFiles(file);
 await expect(page.locator('#portableStatus')).toContainText('cancelled');
 await expect(page.locator('#packList')).toContainText('Loaner');
 page.once('dialog',d=>d.accept());
 await page.locator('#importPortable').setInputFiles(file);
 await expect(page.locator('#portableStatus')).toContainText('Imported local settings');
 await expect(page.locator('#packList')).toContainText('Convention');
 await expect(page.locator('#packList')).not.toContainText('untrusted-network.local');
 expect(bridgeRequests).toBe(0);
});

test('flasher mock USB verifies backup, advisory layout, write offsets, and restore digest', async ({page}) => {
 const {createHash}=await import('node:crypto');
 const {JSZip}=await import('../flasher/vendor/usb.js');
 const zipName='ProtonLink-Watch-ESP32-S3.zip';
 const boot='bootloader/bootloader.bin', tableName='partition_table/partition-table.bin', app='protonlink_watch.bin';
 const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
 const table=Buffer.alloc(0xc00,255);
 for(const [i,[type,subtype,offset,size]] of [[1,2,0x9000,0x10000],[1,1,0x19000,0x1000],[0,0,0x20000,0x10000]].entries()){
  const o=i*32;table.writeUInt16LE(0x50aa,o);table[o+2]=type;table[o+3]=subtype;
  table.writeUInt32LE(offset,o+4);table.writeUInt32LE(size,o+8);
 }
 table.writeUInt16LE(0xebeb,96);createHash('md5').update(table.subarray(0,96)).digest().copy(table,112);
 const zip=new JSZip();
 zip.file(boot,Uint8Array.of(0xe9));zip.file(tableName,table);zip.file(app,Uint8Array.of(0xe9));
 zip.file('flasher_args.json',JSON.stringify({flash_files:{'0x0':boot,'0x8000':tableName,'0x20000':app},extra_esptool_args:{chip:'esp32s3'},flash_settings:{flash_mode:'dio',flash_freq:'80m',flash_size:'16MB'}}));
 const bytes=await zip.generateAsync({type:'nodebuffer'});
 const deviceSize=16*1024*1024;
 const checksumFile=hash=>({name:'SHA256SUMS.txt',mimeType:'text/plain',buffer:Buffer.from(hash+'  '+zipName+'\n')});
 await page.addInitScript(()=>{
  window.mockWrites=[];
  const serial=new EventTarget();
  serial.requestPort=async()=>new EventTarget();
  Object.defineProperty(navigator,'serial',{value:serial,configurable:true});
 });
 await page.route('**/flasher/app.js',async route=>{
  const response=await route.fetch();
  const original=await response.text();
  if(!original.includes('./vendor/usb.js'))throw Error('Cannot install mock USB module');
  await route.fulfill({response,body:original.replace('./vendor/usb.js','./mock-usb.js')});
 });
 await page.route('**/flasher/mock-usb.js',route=>route.fulfill({contentType:'text/javascript',body:`
  export { JSZip, md5Bytes } from './vendor/usb.js';
  export class Transport {constructor(port){this.device=port} async disconnect(){}}
  export class ESPLoader {
   async main(){return 'ESP32-S3 test double'}
   async detectFlashSize(){return '16MB'}
   async readFlash(offset,len,cb){cb(new Uint8Array(),len,len);return new Uint8Array(len)}
   async after(){}
   async writeFlash(opts){window.mockWrites.push({offsets:opts.fileArray.map(f=>f.address),eraseAll:opts.eraseAll,verify:typeof opts.calculateMD5Hash==='function'});}
  }`}));
 await page.goto('http://127.0.0.1:8765/flasher/');
 await page.locator('#board').check();
 await page.locator('#connect').click();
 await expect(page.locator('#state')).toContainText('CONNECTED / BOOTLOADER');
 await page.locator('#zip').setInputFiles({name:zipName,mimeType:'application/zip',buffer:bytes});
 await page.locator('#sums').setInputFiles(checksumFile('0'.repeat(64)));
 await expect(page.locator('#detail')).toContainText('SHA-256 mismatch');
 await expect(page.locator('#install')).toBeDisabled();
 await page.locator('#sums').setInputFiles(checksumFile(sha256(bytes)));
 await expect(page.locator('#state')).toContainText('FIRMWARE VALIDATED');
 await expect(page.locator('#layoutWarning')).toBeVisible();
 await page.locator('#replace').check();
 await page.locator('#layoutConfirm').check();
 await expect(page.locator('#install')).toBeDisabled();
 const download=page.waitForEvent('download');
 await page.locator('#backup').click();
 const backup=await (await download).path();
 const {readFile}=await import('node:fs/promises');
 const saved=await readFile(backup);
 expect(saved.length).toBe(deviceSize);
 const hash=sha256(saved);
 await expect(page.locator('#backupInfo')).toContainText(hash);
 await page.locator('#saved').check();
 await expect(page.locator('#install')).toBeEnabled();
 await page.locator('#layoutConfirm').uncheck();
 await expect(page.locator('#install')).toBeDisabled();
 await page.locator('#layoutConfirm').check();
 await page.locator('#install').click();
 await expect(page.locator('#state')).toContainText('WRITE COMPLETE');
 expect(await page.evaluate(()=>window.mockWrites)).toEqual([{offsets:[0,0x8000,0x20000],eraseAll:false,verify:true}]);
 await page.locator('#restoreFile').setInputFiles(backup);
 await page.locator('#restoreDigest').fill('0'.repeat(64));
 await page.locator('#restoreConfirm').check();
 await page.locator('#restore').click();
 await expect(page.locator('#detail')).toContainText('Backup checksum mismatch');
 expect(await page.evaluate(()=>window.mockWrites.length)).toBe(1);
 await page.locator('#restoreDigest').fill(hash);
 await page.locator('#restore').click();
 await expect(page.locator('#state')).toContainText('WRITE COMPLETE');
 expect(await page.evaluate(()=>window.mockWrites.at(-1))).toEqual({offsets:[0],eraseAll:false,verify:true});
});
test('running watch transfers portable settings without touching Wi-Fi configuration',async({page})=>{
 await page.addInitScript(()=>{
  let controller;
  const finish={name:'Loaner',titles:[{id:500,title:'Save the Day'}],favorites:'00'.repeat(512),playlists:[]};
  const snapshot={format:'protonlink-watch-settings',version:1,watchFace:4,activeProfile:finish};
  const encoder=new TextEncoder(),decoder=new TextDecoder();
  let data=encoder.encode(JSON.stringify(snapshot));
  let written;
  window.portableOps=[];
  const port={
   readable:new ReadableStream({start(c){controller=c}}),
   writable:new WritableStream({write(bytes){
    const req=JSON.parse(decoder.decode(bytes).slice(6));
    window.portableOps.push(req.op);
    const reply={id:req.id,state:'ok'};
    if(req.op==='get')Object.assign(reply,{ssid:'Private Wi-Fi',url:'http://fixture.local/status',password_saved:true});
    if(req.op==='portable_read_begin')reply.size=data.length;
    if(req.op==='portable_read')reply.hex=Array.from(data.subarray(req.offset,req.offset+384),b=>b.toString(16).padStart(2,'0')).join('');
    if(req.op==='portable_write_begin')written=new Uint8Array(req.size);
    if(req.op==='portable_write')written.set(Uint8Array.from(req.hex.match(/../g),h=>parseInt(h,16)),req.offset);
    if(req.op==='portable_write_commit'){data=written;window.portableWritten=JSON.parse(decoder.decode(data));reply.state='saved_restart_required'}
    controller.enqueue(encoder.encode('PLCFG '+JSON.stringify(reply)+'\n'));
   }}),
   async open(){},async close(){}
  };
  Object.defineProperty(navigator,'serial',{value:{requestPort:async()=>port,addEventListener(){}}});
 });
 await page.goto('http://127.0.0.1:8765/flasher/');
 await page.locator('#board').check();
 await page.locator('#cfgConnect').click();
 await expect(page.locator('#cfgStatus')).toContainText('Settings loaded');
 const downloaded=page.waitForEvent('download');
 await page.locator('#portableExport').click();
 const {readFile}=await import('node:fs/promises');
 const text=await readFile(await (await downloaded).path(),'utf8');
 expect(text).not.toMatch(/Private Wi-Fi|fixture\.local/);
 const settings=JSON.parse(text);
 settings.watchFace=9;
 settings.activeProfile.titles[0].title='Remixed';
 await page.locator('#portableFile').setInputFiles({name:'portable.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(settings))});
 await expect(page.locator('#portableImport')).toBeDisabled();
 await page.locator('#portableConfirm').check();
 await page.locator('#portableImport').click();
 await expect(page.locator('#cfgStatus')).toContainText('Profile settings saved');
 expect(await page.evaluate(()=>window.portableWritten)).toEqual(settings);
 const ops=await page.evaluate(()=>window.portableOps);
 expect(ops.filter(x=>x==='portable_write_commit')).toHaveLength(1);
 expect(ops).not.toContain('set');
 expect(ops).not.toContain('restart');
});

test('Sensors shows measured pack temperature only for a positively identified GPStar II',async({page})=>{
 const {readFile}=await import('node:fs/promises');
 const fixture=JSON.parse(await readFile(new URL('./fixtures/gpstar-v6.2.2-status.json',import.meta.url)));
 let esp32Pack, synced=true, packet={...fixture,temperature:'Venting'};
 const writes=[];
 await page.route('**/bridge/**',route=>{
  const request=route.request(), path=new URL(request.url()).pathname;
  if(request.method()!=='GET')writes.push(path);
  if(path.endsWith('/info'))return route.fulfill({json:{mode:'control'}});
  if(path.endsWith('/status'))return route.fulfill({json:synced?packet:{}});
  if(path.endsWith('/config/device'))return route.fulfill({json:{packConn:synced?'Connected':'Disconnected'}});
  if(path.endsWith('/config/pack'))return route.fulfill({json:{prefsAvailable:true,esp32Pack}});
  return route.fulfill({json:{prefsAvailable:true}});
 });
 await page.goto('http://127.0.0.1:8765/simulator/');
 await page.locator('[data-tab="connection"]').click();
 await page.locator('#connectReal').click();
 const discover=async()=>{
  await page.locator('#liveReadConfig').click();
  await expect(page.locator('#liveCapabilities')).toContainText('"esp32Pack": '+esp32Pack);
 };
 const openSensors=async()=>{
  const target=page.locator('#approvedUnlock');
  await target.hover();await page.mouse.down();
  await expect(page.locator('#body')).not.toHaveAttribute('data-page','native-field',{timeout:4500});
  await page.mouse.up();
  await page.getByRole('button',{name:'More',exact:true}).click();
  await page.getByRole('button',{name:'Sensors',exact:true}).click();
 };
 await expect(page.locator('#liveCapabilities')).toContainText('preferences');
 await openSensors();
 const temp=page.locator('#watch .approved-card').filter({hasText:'PACK TEMP'});
 await expect(temp).toHaveCount(0); // Unknown, despite valid temperature fields.
 esp32Pack=false;
 await discover();
 await expect(temp).toHaveCount(0);
 const battery=page.locator('#watch .approved-card').filter({hasText:'PACK BATTERY'});
 const rect=await battery.boundingBox();
 esp32Pack=true; await discover();
 await expect(temp).toContainText('31.0 C');
 expect(await battery.boundingBox()).toEqual(rect);
 packet={...packet,packTempC:0,packTempF:0};
 await page.locator('#liveReadNow').click();
 await expect(temp.locator('strong')).toHaveText('--');
 packet={...packet,packTempC:0,packTempF:32};
 await page.locator('#liveReadNow').click();
 await expect(temp).toContainText('0.0 C');
 delete packet.packTempC;
 await page.locator('#liveReadNow').click();
 await expect(temp).toContainText('32.0 F');
 await page.getByRole('button',{name:'Next sensor page',exact:true}).click();
 await expect(page.locator('#watch .approved-diagnostics')).toContainText('Venting');
 synced=false; await page.locator('#liveReadNow').click();
 await expect(page.locator('#body')).toHaveAttribute('data-page','native-field');
 synced=true;esp32Pack=false;
 await page.locator('#liveReadNow').click();
 await expect(page.locator('#liveCapabilities')).toContainText('"esp32Pack": false');
 await openSensors();
 await expect(temp).toHaveCount(0);
 expect(writes).toEqual([]);
});
