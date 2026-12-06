const {chromium}=require(require.resolve('playwright',{paths:[process.env.FORMYARD_BROWSER_TOOLS]}));
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
 try {
  const page=await browser.newPage({viewport:{width:1450,height:1000}});
  page.setDefaultTimeout(5000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const base='http://127.0.0.1:'+process.argv[2];
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  await page.goto(base);
  const count=async()=>Number(await page.locator('#object-count').textContent());
  const original=await count();assert.ok(original>0);
  const canvas=page.locator('#viewport');
  async function raster(){
   return canvas.evaluate(c=>c.toDataURL('image/png'));
  }
  const initial=await raster();
  await page.locator('[data-add="cube"]').click();
  assert.equal(await count(),original+1);
  assert.notEqual(await raster(),initial);
  await page.locator('#name').fill('Coverage marker');
  await page.locator('#name').press('Tab');
  await page.getByRole('button',{name:/Coverage marker/}).click();
  await page.keyboard.press('Control+z');
  assert.equal(await page.getByRole('button',{name:/Coverage marker/}).count(),0);
  await page.keyboard.press('Control+Shift+z');
  assert.equal(await page.getByRole('button',{name:/Coverage marker/}).count(),1);
  const snapshots=[];
  if(process.argv[3])snapshots.push(await page.evaluate(()=>globalThis.__coverage__));
  await page.reload();assert.equal(await count(),original+1);
  assert.equal(await page.getByRole('button',{name:/Coverage marker/}).count(),1);
  const solid=await raster();await page.locator('#wire').click();
  assert.equal(await page.locator('#wire').getAttribute('aria-pressed'),'true');
  assert.notEqual(await raster(),solid);
  const pending=page.waitForEvent('download');await page.locator('#export').click();const exportFile=await pending;
  const obj=await fs.readFile(await exportFile.path(),'utf8');
  assert.match(obj,/^o Coverage_marker\b/m);assert.match(obj,/^v\s/m);assert.match(obj,/^f\s/m);
  const picker=page.locator('#file');
  await picker.setInputFiles({name:'broken.formyard',mimeType:'application/json',buffer:Buffer.from('{broken')});
  await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Could not open:'));
  assert.equal(await count(),original+1);
  const scene={format:'kata-formyard',version:1,name:'Imported scene',objects:[]};
  const upload={name:'valid.formyard',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(scene))};
  const dismissed=page.waitForEvent('dialog').then(d=>d.dismiss());
  await picker.setInputFiles(upload);await dismissed;
  assert.equal(await count(),original+1);
  const accepted=page.waitForEvent('dialog').then(d=>d.accept());
  await picker.setInputFiles(upload);await accepted;
  await page.waitForFunction(()=>document.querySelector('#project-title').textContent==='Imported scene');
  assert.equal(await count(),0);
  assert.deepEqual(errors,[]);
  if(process.argv[3]){
   snapshots.push(await page.evaluate(()=>globalThis.__coverage__));
   for(const snapshot of snapshots)assert.deepEqual(Object.keys(snapshot).sort(),['src/app.ts','src/core.ts','src/model.ts']);
   await fs.writeFile(process.argv[3],JSON.stringify(snapshots));
  }
  console.log('PASS: Chromium scene editing, keyboard undo/redo, reload persistence, wireframe, OBJ export, malformed import, and confirmation.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
