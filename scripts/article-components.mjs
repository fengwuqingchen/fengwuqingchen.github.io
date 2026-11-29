#!/usr/bin/env node
// Article extensions are compiled only in a disposable build source tree.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import katex from 'katex';
import { DOMParser } from 'linkedom';

const require = createRequire(import.meta.url);
const supported = new Set(['sketch', 'mermaid', 'echarts', 'plot', 'stats', 'data', 'chart', 'widget']);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const digest = value => crypto.createHash('sha256').update(value).digest('hex').slice(0, 16);
let browser;
let svgMath;

async function expandTex(source) {
  if (!/<tex\b/i.test(source)) return source;
  if (!svgMath) {
    const [{mathjax},{TeX},{SVG},{liteAdaptor},{RegisterHTMLHandler},{AllPackages}] = await Promise.all([
      import('mathjax-full/js/mathjax.js'), import('mathjax-full/js/input/tex.js'), import('mathjax-full/js/output/svg.js'),
      import('mathjax-full/js/adaptors/liteAdaptor.js'), import('mathjax-full/js/handlers/html.js'), import('mathjax-full/js/input/tex/AllPackages.js')
    ]);
    const adaptor = liteAdaptor();
    RegisterHTMLHandler(adaptor);
    const document = mathjax.document('', {InputJax:new TeX({packages:AllPackages.filter(name=>!['html','require','autoload','configmacros'].includes(name))}), OutputJax:new SVG({fontCache:'none'})});
    svgMath = tex => adaptor.innerHTML(document.convert(tex,{display:false}));
  }
  const doc = new DOMParser().parseFromString(source,'image/svg+xml');
  for (const node of [...doc.querySelectorAll('tex')]) {
    const mathDoc = new DOMParser().parseFromString(svgMath(node.textContent),'image/svg+xml');
    const svg=mathDoc.documentElement;
    if (svg.querySelector('[data-mml-node="merror"]')) throw new Error(`无法渲染 SVG 公式：${node.textContent}`);
    const [vx,vy,vw,vh]=svg.getAttribute('viewBox').split(/\s+/).map(Number);
    const fontSize=Number.parseFloat(node.getAttribute('font-size') || '14');
    if (!Number.isFinite(fontSize) || fontSize<6 || fontSize>80) throw new Error('tex font-size 必须为6–80');
    const scale=fontSize/1000, width=vw*scale, height=vh*scale;
    const center=/(?:^|\s)mid(?:\s|$)/.test(node.getAttribute('class') || '');
    const x=Number(node.getAttribute('x') || 0),y=Number(node.getAttribute('y') || 0);
    if (![x,y].every(Number.isFinite)) throw new Error('tex x/y 必须为数值');
    svg.setAttribute('x',String(x-(center?width/2:0)));
    svg.setAttribute('y',String(center?y-height/2:y+vy*scale));
    svg.setAttribute('width',String(width));svg.setAttribute('height',String(height));
    svg.removeAttribute('style');
    const group=doc.createElementNS('http://www.w3.org/2000/svg','g');
    for (const name of ['class','fill','transform','opacity']) if(node.hasAttribute(name))group.setAttribute(name,node.getAttribute(name));
    group.append(svg);node.replaceWith(group);
  }
  return doc.documentElement.toString();
}

export function attributes(info) {
  const attrs = {};
  let rest = info.trim();
  while (rest) {
    const match = /^([a-z][a-z-]*)=(?:"([^"]*)"|'([^']*)')\s*/.exec(rest);
    if (!match) throw new Error(`组件属性必须为 name="value"：${rest}`);
    if (attrs[match[1]] !== undefined) throw new Error(`重复属性：${match[1]}`);
    attrs[match[1]] = match[2] ?? match[3];
    rest = rest.slice(match[0].length);
  }
  return attrs;
}

function math(tex, displayMode = false) {
  return katex.renderToString(tex, { displayMode, output: 'htmlAndMathml', throwOnError: true, trust: false, strict: 'error', maxSize: 20, maxExpand: 1000 });
}

// A whitelist keeps SVG active content and external resources out of the page.
export function safeSvg(source, scope = digest(source), { generated = false, label } = {}) {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  const root = doc.documentElement;
  if (root?.localName !== 'svg' || !root.hasAttribute('viewBox')) throw new Error('sketch 需要带 viewBox 的 SVG');
  const tags = new Set('svg g defs marker path rect circle ellipse line polyline polygon text tspan title desc clipPath linearGradient radialGradient stop pattern use image symbol'.toLowerCase().split(' '));
  if (generated) for(const tag of ['style','filter','feflood','fecolormatrix','feoffset','fegaussianblur','fecomposite','feblend','femerge','femergenode','fedropshadow']) tags.add(tag);
  for (const node of [root, ...root.querySelectorAll('*')]) {
    const name = node.localName.toLowerCase();
    if (name === 'tex') throw new Error('SVG 内 <tex> 暂不支持；请用 SVG text 标注，并把完整公式写在图外');
    if (!tags.has(name)) throw new Error(`SVG 不允许元素：${node.localName}`);
    for (const attr of [...node.attributes]) {
      const key = attr.name.toLowerCase();
      const val = attr.value;
      if (key.startsWith('on') || ['tabindex', 'contenteditable'].includes(key)) throw new Error(`SVG 不允许属性：${key}`);
      if (['href', 'xlink:href'].includes(key) && !/^#[\w:.-]+$/.test(val) && !(name === 'image' && /^\/assets\/[\w/.%-]+$/.test(val))) throw new Error('SVG 引用仅允许片内 ID 或已上传的 /assets/ 图片');
      if ([...val.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)].some(match=>!/^#[\w:.-]+$/.test(match[2]))) throw new Error('SVG 不允许外部 url()');
      if (/javascript:|expression\s*\(|@import|<\/style/i.test(val)) throw new Error('SVG 中存在不安全内容');
    }
    if (name === 'style' && (/@import|expression\s*\(/i.test(node.textContent) || [...node.textContent.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)].some(match=>!/^#[\w:.-]+$/.test(match[2])))) throw new Error('SVG 样式不允许外部资源');
  }
  const ids = new Map([...root.querySelectorAll('[id]')].map(node => [node.id, `${scope}-${node.id}`]));
  if (root.id) ids.set(root.id, `${scope}-${root.id}`);
  for (const node of [root, ...root.querySelectorAll('*')]) {
    for (const attr of [...node.attributes]) {
      let value = attr.value;
      if (attr.name === 'id') value = ids.get(value) || value;
      else value = value.replace(/url\(\s*(['"]?)#([\w:.-]+)\1\s*\)/g, (match, quote, old) => ids.has(old) ? `url(#${ids.get(old)})` : match);
      if (['href', 'xlink:href'].includes(attr.name) && ids.has(value.slice(1))) value = `#${ids.get(value.slice(1))}`;
      node.setAttribute(attr.name, value);
    }
    if (node.localName === 'style') {
      let css = node.textContent;
      for (const [old, next] of ids) css = css.replaceAll(`#${old}`, `#${next}`);
      node.textContent = css;
    }
  }
  root.removeAttribute('width'); root.removeAttribute('height');
  root.setAttribute('role', 'img');
  if(label)root.setAttribute('aria-label',label);
  root.setAttribute('focusable', 'false');
  return root.toString();
}

function figure(inner, attrs, type, id) {
  if (!attrs.title?.trim()) throw new Error(`${type} 需要 title 属性`);
  return `<figure markdown="0" class="article-figure article-${type}" aria-labelledby="${id}-caption"><figcaption id="${id}-caption">${esc(attrs.title)}</figcaption>${inner}${attrs.note ? `<p class="article-figure-note">${esc(attrs.note)}</p>` : ''}</figure>`;
}

function cells(body) { return body.trim().split('\n').map(line => line.split('|').map(v => v.trim())); }
function numeric(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`需要有限数值：${value}`);
  return n;
}

async function mermaidSvg(body, id, theme) {
  const { chromium } = await import('playwright');
  browser ||= await chromium.launch({ headless: true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
  const page = await browser.newPage();
  try {
    await page.route('**/*', route => route.abort());
    await page.setContent('<!doctype html><html><body></body></html>');
    await page.addScriptTag({ path: path.join(path.dirname(require.resolve('mermaid/package.json')), 'dist/mermaid.min.js') });
    return await page.evaluate(async ({ body, id, theme }) => {
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme, htmlLabels:false, flowchart: { htmlLabels: false }, sequence: { useMaxWidth: true } });
      return (await mermaid.render(id, body)).svg;
    }, {body, id, theme});
  } finally { await page.close(); }
}

async function chartSvg(body, attrs, id, width, dark, type) {
  let option = type === 'chart' ? {} : JSON.parse(body);
  const fg = dark ? '#d6dcd7' : '#1b2424';
  const muted = dark ? '#98a39e' : '#66706d';
  const palette = dark ? ['#79c9ae','#8ebce4','#c6a1d9','#e0b282','#d99e9b'] : ['#1f725f','#3b6e9b','#866096','#9a642d','#a35d58'];
  const height = attrs.height === undefined ? 320 : numeric(attrs.height);
  if (height < 160 || height > 1200) throw new Error('图高须在 160–1200 之间');
  if (type === 'plot') {
    const Plot = await import('@observablehq/plot');
    const document = new DOMParser().parseFromString('<html><body></body></html>', 'text/html');
    const allowed = new Set(['line','lineY','lineX','dot','barY','barX','areaY','areaX','rectY','ruleY','ruleX','text','cell']);
    const marks = (option.marks || []).map(mark => {
      if (!allowed.has(mark.type)) throw new Error(`不支持的 plot mark：${mark.type}`);
      const {type: markType, data, ...options} = mark;
      return Plot[markType](data, options);
    });
    const svg = Plot.plot({...option, marks, width, height, document, style: { color: fg, background: 'transparent', fontFamily: 'sans-serif', fontSize: '12px' }, color: {range: palette, ...option.color}});
    return safeSvg(svg.outerHTML, id, {generated:true,label:attrs.title});
  }
  if (type === 'chart') {
    const rows = cells(body);
    const labels = rows.map(row => row[0]);
    const values = rows.map(row => numeric(row[1]));
    option = {xAxis:{type:'category',data:labels}, yAxis:{type:'value'}, series:[{type:attrs.type || 'bar',data:values,label:{show:true,position:'top'}}]};
  }
  if (!option || Array.isArray(option) || typeof option !== 'object') throw new Error('echarts 必须是 JSON 对象');
  const { init } = await import('echarts');
  const chart = init(null, null, {renderer:'svg',ssr:true,width,height});
  try {
    const axisTheme = axis => Array.isArray(axis) ? axis.map(axisTheme) : axis ? {axisLabel:{color:muted,...axis.axisLabel},nameTextStyle:{color:muted,...axis.nameTextStyle},axisLine:{lineStyle:{color:muted},...axis.axisLine},...axis} : axis;
    chart.setOption({color:palette,textStyle:{color:fg,fontFamily:'sans-serif',fontSize:12},backgroundColor:'transparent',...option,xAxis:axisTheme(option.xAxis),yAxis:axisTheme(option.yAxis),animation:false,tooltip:{show:false},aria:{enabled:false},grid:{containLabel:true,left:48,right:24,top:36,bottom:36,...option.grid}});
    const result = chart.renderToSVGString({useViewBox:true});
    return safeSvg(result, id, {generated:true,label:attrs.title});
  } finally { chart.dispose(); }
}

function variants(variants) {
  return variants.map(({html, narrow, dark}) => `<div class="figure-variant ${narrow ? 'figure-narrow' : 'figure-wide'} ${dark ? 'figure-dark' : 'figure-light'}">${html}</div>`).join('');
}

export async function renderBlock(type, info, body, context = {}) {
  const attrs = attributes(info);
  const id = `figure-${digest(`${context.file || ''}:${context.index || 0}:${type}:${body}`)}`;
  if (type === 'sketch') {
    const svgs = body.match(/<svg\b[\s\S]*?<\/svg>/gi) || [];
    if (!svgs.length || svgs.length > 2 || body.replace(/<svg\b[\s\S]*?<\/svg>/gi, '').trim()) throw new Error('sketch 需要一个 SVG，可选第二个手机版 SVG');
    const rendered=[];
    for(const [i,svg] of svgs.entries()) rendered.push(`<div class="${svgs.length === 2 ? i ? 'sketch-narrow' : 'sketch-wide' : 'sketch-only'}">${safeSvg(await expandTex(svg), `${id}-${i}`,{label:attrs.title})}</div>`);
    const html=rendered.join('');
    return figure(html, attrs, type, id);
  }
  if (['mermaid','echarts','plot','chart'].includes(type)) {
    const result = [];
    for (const dark of [false,true]) for (const narrow of [false,true]) {
      const variantId = `${id}-${dark?'dark':'light'}-${narrow?'narrow':'wide'}`;
      const html = type === 'mermaid' ? safeSvg(await mermaidSvg(body, variantId, dark?'dark':'neutral'), variantId, {generated:true,label:attrs.title}) : await chartSvg(body,attrs,variantId,narrow?340:704,dark,type);
      result.push({html,narrow,dark});
    }
    return figure(variants(result), attrs, type, id);
  }
  if (type === 'stats') {
    let html = '<dl class="article-stats-grid">';
    for (const row of cells(body)) {
      if (row[0].startsWith('## ')) { html += `<div class="article-stats-heading">${esc(row[0].slice(3))}</div>`; continue; }
      if (row.length < 2) throw new Error('stats 每行需要 标签 | 数值 | 可选说明');
      html += `<div><dt>${esc(row[0])}</dt><dd>${esc(row[1])}</dd>${row[2] ? `<p>${esc(row[2])}</p>` : ''}</div>`;
    }
    return figure(`${html}</dl>`,attrs,type,id);
  }
  if (type === 'data') {
    const rows = cells(body);
    if (rows.length < 2 || rows.some(row => row.length !== rows[0].length)) throw new Error('data 表格需要等长的表头和数据行');
    return figure(`<div class="article-table-scroll" tabindex="0" role="region" aria-label="${esc(attrs.title)}"><table><thead><tr>${rows.shift().map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,attrs,type,id);
  }
  if (type === 'widget') {
    if (!/^\/assets\/html-data\/[a-f0-9]{64}\.json$/.test(attrs.src || '')) throw new Error('widget src 必须先由上传脚本转换成 HTML 数据包地址');
    const posters = body.trim() ? cells(body) : [];
    if (posters.length > 2 || posters.some(row => !/^\/assets\/[\w/.%-]+$/.test(row[0]))) throw new Error('widget 可包含一到两张已上传的 /assets/ 预览图');
    const fallback = posters.length ? `<picture>${posters[1] ? `<source media="(max-width: 640px)" srcset="${esc(posters[1][0])}">` : ''}<img src="${esc(posters[0][0])}" alt="${esc(posters[0][1] || attrs.title)}" loading="lazy"></picture>` : '<p>此处为交互演示。启用 JavaScript 后可加载。</p>';
    return figure(`<div data-widget-payload="${esc(attrs.src)}"><div data-widget-fallback>${fallback}</div><div class="article-widget-controls"><button type="button" data-widget-load>加载交互演示 →</button><button type="button" data-widget-stop hidden>停止运行</button></div><p data-widget-status role="status">交互在隔离区域运行，不会读取博客页面或存储。</p><div data-widget-stage></div><noscript>当前显示静态预览，交互功能需要 JavaScript。</noscript></div>`,attrs,type,id);
  }
  throw new Error(`不支持的组件：${type}`);
}

function renderMath(text) {
  // Protect inline code, raw HTML blocks/tags, escaped dollars and link targets.
  const saved=[];
  const hold=value=>`\u0001${saved.push(value)-1}\u0002`;
  let result=text.replace(/^(?: {4}|\t).*$/gm,hold);
  result=result.replace(/(`+)[\s\S]*?\1|<(pre|code|script|style|svg|math)\b[\s\S]*?<\/\2\s*>|<!--[\s\S]*?-->|<\/?[a-z][a-z0-9:-]*(?:\s[^<>]*?)?\/?>|\\\$|\]\([^\n]*?\)/gi, hold);
  result=result.replace(/\$\$\s*([\s\S]*?)\s*\$\$/g,(_,tex)=>hold(`<div class="article-math" tabindex="0">${math(tex,true)}</div>`));
  result=result.replace(/(?<![\w$])\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g,(_,tex)=>hold(math(tex,false)));
  return result.replace(/\u0001(\d+)\u0002/g,(_,i)=>saved[Number(i)]).replace(/\u0001(\d+)\u0002/g,(_,i)=>saved[Number(i)]);
}

export async function renderMarkdown(source, {file=''} = {}) {
  const header=/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(source);
  const front=header?.[0] || '';
  const lines=source.slice(front.length).split('\n');
  let out='',plain='',index=0;
  const flush=()=>{out+=renderMath(plain);plain='';};
  for (let i=0;i<lines.length;i++) {
    const open=/^ {0,3}(`{3,}|~{3,})([^\n]*)$/.exec(lines[i]);
    if (!open) {plain+=`${lines[i]}${i<lines.length-1?'\n':''}`;continue;}
    flush();
    const start=i, marker=open[1], descriptor=open[2].trim();
    const type=descriptor.split(/\s/,1)[0];
    const body=[];
    for(i++;i<lines.length;i++) {
      const close=/^ {0,3}(`{3,}|~{3,})\s*$/.exec(lines[i]);
      if(close && close[1][0]===marker[0] && close[1].length>=marker.length) break;
      body.push(lines[i]);
    }
    if (!supported.has(type)) {out+=lines.slice(start,Math.min(i+1,lines.length)).join('\n')+'\n';continue;}
    if(i===lines.length) throw new Error(`${file}:${start+1} ${type} 组件未闭合`);
    try {out+=`\n${await renderBlock(type,descriptor.slice(type.length),body.join('\n'),{file,index:index++})}\n\n`;}
    catch(error) {throw new Error(`${file}:${start+1} ${type}: ${error.message}`);}
  }
  flush();
  return front+out;
}

export async function compileArticles(root) {
  let count=0;
  for(const collection of ['_posts','_ai_articles','_references']) {
    let entries=[];
    try {entries=await fs.readdir(path.join(root,collection),{recursive:true});} catch(error) {if(error.code!=='ENOENT')throw error;}
    for(const entry of entries.filter(name=>/\.(md|markdown)$/i.test(name))) {
      const filename=path.join(root,collection,entry);
      const input=await fs.readFile(filename,'utf8');
      const output=await renderMarkdown(input,{file:`${collection}/${entry}`});
      if(output!==input){await fs.writeFile(filename,output);count++;}
    }
  }
  const vendor=path.join(root,'assets/vendor/katex');
  await fs.mkdir(vendor,{recursive:true});
  const dist=path.join(path.dirname(require.resolve('katex/package.json')),'dist');
  await fs.copyFile(path.join(dist,'katex.min.css'),path.join(vendor,'katex.min.css'));
  await fs.cp(path.join(dist,'fonts'),path.join(vendor,'fonts'),{recursive:true});
  await fs.copyFile(path.join(dist,'../LICENSE'),path.join(vendor,'LICENSE'));
  return count;
}

export async function closeRenderer(){if(browser){await browser.close();browser=undefined;}}
if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
  try {console.log(`Compiled ${await compileArticles(path.resolve(process.argv[2] || '.'))} articles`);}
  catch(error){console.error(error.message);process.exitCode=1;}
  finally{await closeRenderer();}
}
