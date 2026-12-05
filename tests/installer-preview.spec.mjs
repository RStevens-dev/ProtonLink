import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:https';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {extname,join,resolve,sep} from 'node:path';

test.use({ignoreHTTPSErrors:true}); // Only the isolated test server has a self-signed certificate.
let root,server,origin;
const mime={'.css':'text/css','.html':'text/html','.js':'text/javascript'};
test.beforeAll(async()=>{
 root=await mkdtemp(join(tmpdir(),'protonlink-https-test-'));
 const dist=join(root,'dist');
 execFileSync('python3',['scripts/build_installer_preview.py',dist]);
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost',
  '-keyout',join(root,'key.pem'),'-out',join(root,'cert.pem')],{stdio:'ignore'});
 server=createServer({key:await readFile(join(root,'key.pem')),cert:await readFile(join(root,'cert.pem'))},async(req,res)=>{
  const url=new URL(req.url,'https://localhost');
  const path=resolve(dist,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!path.startsWith(dist+sep)){res.writeHead(404).end();return;}
  try{const bytes=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'text/plain'}).end(bytes);}
  catch{res.writeHead(404).end();}
 });
 await new Promise((ok,err)=>server.listen(0,'127.0.0.1',ok).once('error',err));
 origin='https://127.0.0.1:'+server.address().port;
});
test.afterAll(async()=>{
 if(server){server.closeAllConnections();await new Promise(ok=>server.close(ok));}
 if(root)await rm(root,{recursive:true,force:true});
});

test('HTTPS installer rehearsal validates files, gates simulated writes and never touches real USB',async({page})=>{
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'serial',{get(){throw Error('physical Web Serial is forbidden in preview');}});
 });
 const calls=[], downloads=[],errors=[];
 page.on('request',r=>{if(!r.url().startsWith(origin+'/'))calls.push(r.url());});
 page.on('download',d=>downloads.push(d.suggestedFilename()));
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin);
 expect(await page.evaluate(()=>window.isSecureContext)).toBe(true);
 await expect(page.getByText('Simulation only.',{exact:true})).toBeVisible();
 await expect(page.locator('#cfgConnect')).toBeHidden();
 await expect(page.locator('#install')).toBeDisabled();
 await page.locator('#board').check();await page.locator('#connect').click();
 await expect(page.locator('#state')).toContainText('BOOTLOADER');
 await page.locator('#backup').click();
 await expect(page.locator('#state')).toHaveText('VIRTUAL BACKUP READY');
 await page.locator('#saved').check();
 await page.getByRole('button',{name:'Load standard sample'}).click();
 await expect(page.locator('#state')).toHaveText('FIRMWARE VALIDATED');
 await expect(page.locator('#layoutWarning')).toBeHidden();
 await page.locator('#sums').setInputFiles({name:'SHA256SUMS.txt',mimeType:'text/plain',
  buffer:Buffer.from('0'.repeat(64)+'  ProtonLink-Watch-ESP32-S3.zip\n')});
 await expect(page.locator('#detail')).toContainText('SHA-256 mismatch');
 await expect(page.locator('#install')).toBeDisabled();
 await page.getByRole('button',{name:'Load settings-warning sample'}).click();
 await expect(page.locator('#state')).toHaveText('FIRMWARE VALIDATED');
 await expect(page.locator('#layoutWarning')).toBeVisible();
 await page.locator('#replace').check();
 await expect(page.locator('#install')).toBeDisabled();
 await page.locator('#layoutConfirm').check();
 await page.locator('#install').click();
 await expect(page.locator('#state')).toContainText('WRITE COMPLETE');
 await page.locator('#restoreConfirm').check();
 await page.locator('#restore').click();
 await expect(page.locator('#state')).toContainText('WRITE COMPLETE');
 expect(calls).toEqual([]);
 expect(downloads).toEqual([]);
 expect(errors).toEqual([]);
});
