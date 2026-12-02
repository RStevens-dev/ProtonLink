import {test,expect} from '@playwright/test';
import {spawn} from 'node:child_process';
let server;
test.beforeAll(async()=>{server=spawn('python',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});for(let i=0;i<40;i++){try{if((await fetch('http://127.0.0.1:8765/simulator/')).ok)return}catch{}await new Promise(r=>setTimeout(r,250))}throw Error('Server unavailable')});
test.afterAll(()=>server?.kill());
test('boot, unlock, industrial transport and lock',async({page})=>{const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1500,height:900});await page.goto('http://127.0.0.1:8765/simulator/?layout=legacy');await expect(page).toHaveURL('http://127.0.0.1:8765/simulator/?layout=legacy');await expect(page.locator('#watch')).toHaveCSS('width','410px');await expect(page.locator('#watch')).toHaveCSS('height','502px');await expect(page.locator('#fieldCanvas')).toBeVisible();await expect(page.locator('#bootLayer')).toBeHidden();const r=await page.locator('#body').boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.mouse.up();await expect(page.locator("#fieldCanvas")).toBeVisible();await page.mouse.down();await expect(page.locator(".quick-channel")).toHaveCount(3);await page.mouse.up();await expect(page.locator('[data-quick="vent"]')).toBeVisible();await expect(page.locator('.quick-transport')).toBeVisible();await page.locator('.quick-keys [data-act="play"]').click();await expect(page.locator('.quick-keys [data-act="stop"]')).toBeVisible();await page.locator('#quickDots').click();await expect(page.locator('#fieldCanvas')).toBeVisible();await page.locator('#quickDots').click();await expect(page.locator('.quick-transport')).toBeVisible();expect(errors).toEqual([])});

test('native hold, vent recovery, and drag-to-target volume behavior',async({page})=>{
 await page.setViewportSize({width:1500,height:900});
 await page.goto('http://127.0.0.1:8765/simulator/?layout=legacy');
 await expect(page.locator('#bootLayer')).toBeHidden();
 const hold=async(locator,ms)=>{
  const rect=await locator.boundingBox();
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
 };
 await hold(page.locator('#body'),2100);
 const start=page.locator('[data-quick="on"]'),stop=page.locator('[data-quick="off"]');
 await expect(start).toBeEnabled();
 await hold(start,200);
 await expect(stop).toBeDisabled();
 await hold(start,1100);
 await expect(stop).toBeEnabled();
 await page.locator('.system-entry').click();
 await page.locator('[data-act="go:pack"]').first().click();
 await expect(page.locator('.pack-vent')).toBeEnabled();
 await hold(page.locator('.pack-vent'),1100);
 await expect(page.locator('.pack-vent')).toBeDisabled();
 await page.locator('#head [data-act="go:home"]').click();
 await page.locator('#foot [data-act="go:quick"]').click();
 await expect(stop).toBeDisabled();
 await expect(stop).toBeEnabled({timeout:6500});
 const slider=page.locator('[data-fader="master"]');
 const fader=await slider.boundingBox();
 await page.mouse.move(fader.x+fader.width*.75,fader.y+fader.height/2);
 await page.mouse.down();
 await page.mouse.move(fader.x+fader.width*.35,fader.y+fader.height/2,{steps:6});
 await expect(slider).toHaveAttribute('aria-valuenow','35');
 await page.mouse.up();
 await expect(page.locator('#volumeStatus')).toHaveText('Volume synchronized');
 await expect(slider).toHaveAttribute('aria-valuenow','35');
 await page.locator('#reset').click();
 await expect(page.locator('#fieldCanvas')).toBeVisible();
 await expect(start).toHaveCount(0);
});

test('field setup persists module visibility and favorites',async({page})=>{await page.setViewportSize({width:1500,height:900});await page.goto('http://127.0.0.1:8765/simulator/?layout=legacy');await page.locator('[data-tab="field"]').click();await expect(page.locator('#moduleOrder input')).toHaveCount(4);await page.locator('#moduleOrder input').first().uncheck();await page.locator('#fieldSearch').fill('503');await expect(page.locator('#fieldTracks button')).toHaveCount(1);await page.locator('#fieldTracks button').click();await expect(page.locator('#fieldTracks button')).toHaveText('★');await page.reload();await page.locator('[data-tab="field"]').click();await expect(page.locator('#moduleOrder input').first()).not.toBeChecked()});

test('display preferences, startup and observed session panel',async({page})=>{await page.setViewportSize({width:1500,height:900});await page.goto('http://127.0.0.1:8765/simulator/?layout=legacy');await expect(page.locator('#bootLayer')).toBeHidden();await page.locator('[data-tab="immersion"]').click();await page.locator('#finishPick').selectOption('tactical');await expect(page.locator('#watch')).toHaveAttribute('data-finish','tactical');await page.locator('#filterPick').check();await expect(page.locator('#packGraphic')).toContainText('N-FILTER');await page.locator('#replayBoot').click();await expect(page.locator('#bootLayer')).toBeVisible();await page.locator('#skipBoot').click();await expect(page.locator('#bootLayer')).toBeHidden();await expect(page.locator('#fieldStats')).toContainText('Observed pack on');await page.reload();await expect(page.locator('#watch')).toHaveAttribute('data-finish','tactical')});

test('live transport invokes native fetch with Window receiver',async({page})=>{await page.goto('http://127.0.0.1:8765/simulator/?layout=legacy');await page.route('**/bridge/status',route=>route.fulfill({json:{pack:'Idle'}}));const result=await page.evaluate(async()=>{const native=window.fetch;window.fetch=function(...args){if(this!==window)throw new Error('Invalid fetch receiver');return native.apply(window,args)};try{const {ReadOnlyTransport}=await import('/simulator/live.js');return await new ReadOnlyTransport().get('status')}finally{window.fetch=native}});expect(result).toEqual({pack:'Idle'})});

test('legacy physical status renders in read-only connection',async({page})=>{await page.goto('http://127.0.0.1:8765/simulator/?layout=legacy');await page.route('**/bridge/info',r=>r.fulfill({json:{mode:'read-only'}}));await page.route('**/bridge/status',r=>r.fulfill({json:{"mode":"Super Hero","modeID":1,"theme":"1984","themeID":2,"switch":"Ready","pack":"Powered","power":"1","safety":"Safety Off","wand":"Connected","wandPower":"Idle","wandMode":"Proton Stream","firing":"Idle","cable":"Connected","cyclotron":"Normal","cyclotronLid":true,"temperature":"Normal","musicPlaying":false,"musicPaused":false,"musicCurrent":500,"musicStart":500,"musicEnd":514,"volMaster":10,"volEffects":100,"volMusic":100,"battVoltage":5.26,"wandAmps":0,"apClients":1,"wsClients":0}}));await page.route('**/bridge/config/device',r=>r.fulfill({json:{songList:'Theme'}}));await page.route('**/bridge/openapi.json',r=>r.fulfill({status:404}));await page.locator('[data-tab="connection"]').click();await page.locator('#connectReal').click();await expect(page.locator('#liveRaw')).toContainText('Super Hero');await expect(page.locator('#packData')).toContainText('5.26 V');await expect(page.locator('#packData')).toContainText('Unknown');await expect(page.locator('#connectionMode')).toContainText('READ ONLY');await expect(page.locator('#physical button').first()).toBeDisabled()});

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
  await page.goto('http://127.0.0.1:8765/simulator/?layout=legacy');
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
  await page.goto('http://127.0.0.1:8765/simulator/?layout=legacy');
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
 await page.goto('http://127.0.0.1:8765/simulator/?layout=legacy');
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
 await page.getByRole('button',{name:'More',exact:true}).click();
 await page.getByRole('button',{name:'FIELD LOCK',exact:true}).click();
 await expect(page.locator('#body')).toHaveAttribute('data-page','native-field');
 expect(errors).toEqual([]);
 });
