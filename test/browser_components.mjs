import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {checkAesthetics} from './aesthetic_checks.mjs';
const root=path.resolve(process.argv[2] || '_site-fixture/site');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{
  try {
    let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if(file!==root && !file.startsWith(root+path.sep)) throw Error('outside root');
    if((await fs.stat(file)).isDirectory()) file=path.join(file,'index.html');
    res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
    res.end(await fs.readFile(file));
  } catch {res.statusCode=404;res.end('Not found');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
try {
  const page=await browser.newPage();
  // No network fonts/analytics are required for article components.
  await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/references/component-guide/');
  assert.equal(await page.locator('.article-figure').count(),7);
  assert(await page.locator('.katex').count()>=2);
  assert.equal(await page.locator('pre code').first().textContent(),'const formula = "$not_math$";\nconsole.log(formula);\n');
  for(const width of [1280,390]) for(const theme of ['light','dark']) {
    await page.setViewportSize({width,height:900});
    await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
    assert.equal(overflow,false,`${width}/${theme}: page overflow`);
    assert.equal(await page.locator('figure.article-stats').evaluate(n=>getComputedStyle(n).display),'block');
    assert.equal(await page.locator('.article-stats-grid').evaluate(n=>getComputedStyle(n).display),'grid');
    const strokes=await page.locator('.article-mermaid .node .label').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).stroke));
    assert(strokes.every(stroke=>stroke==='none'),'Mermaid labels must not inherit sketch node strokes');
    for(const type of ['mermaid','echarts','plot']) {
      const visible=await page.locator(`.article-${type} .figure-variant`).evaluateAll(nodes=>nodes.filter(n=>getComputedStyle(n).display!=='none').map(n=>n.className));
      assert.equal(visible.length,1);
      assert(visible[0].includes(theme==='dark'?'figure-dark':'figure-light'));
      assert(visible[0].includes(width===390?'figure-narrow':'figure-wide'));
    }
    if(process.env.BLOG_SCREENSHOTS) await page.screenshot({path:path.join(process.env.BLOG_SCREENSHOTS,`blog-components-${width}-${theme}.png`),fullPage:true});
  }
  await page.getByRole('button',{name:'加载交互演示 →'}).click();
  await page.locator('[data-widget-status]').filter({hasText:'交互已加载'}).waitFor();
  const frame=page.frameLocator('.article-widget iframe');
  await frame.locator('#value').focus();
  await frame.locator('#value').press('End');
  assert.equal(await frame.locator('#result').textContent(),'10');
  const iframe=page.locator('.article-widget iframe');
  assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts');
  const child=page.frames().find(f=>f.parentFrame());
  assert.equal(await child.evaluate(()=>{try{return !!parent.document;}catch{return false;}}),false);
  await page.evaluate(()=>document.documentElement.dataset.theme='light');
  await page.waitForFunction(()=>true);
  await frame.locator('html[data-theme="light"]').waitFor();
  await page.getByRole('button',{name:'停止运行'}).click();
  assert.equal(await iframe.count(),0);
  assert.equal(await page.locator('[data-widget-fallback]').isVisible(),true);
  const nojs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
  const plain=await nojs.newPage();await plain.goto(base+'/references/component-guide/');
  assert.equal(await plain.locator('[data-widget-fallback]').isVisible(),true);
  assert.equal(await plain.locator('.article-widget iframe').count(),0);
  assert.equal(errors.length,0,errors.join('\n'));
  // Real historical posts keep their old URL and show file-specific Git history.
  await page.goto(base+'/posts/deepseek-documentation/');
  assert(await page.locator('.article-history li').count()>0);
  const commits=await page.locator('.article-history a').evaluateAll(nodes=>nodes.map(n=>n.href));
  assert(commits.every(url=>/^https:\/\/github.com\/fengwuqingchen\/fengwuqingchen.github.io\/commit\/[a-f0-9]{40}$/.test(url)));
  await checkAesthetics(browser,base,{screenshots:process.env.BLOG_SCREENSHOTS});
  console.log('PASS: built article components, desktop/mobile themes, code preservation, sandbox interaction, stop, no-JS fallback and real Git history.');
} finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
