import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {renderMarkdown,renderBlock,safeSvg,attributes,closeRenderer} from '../scripts/article-components.mjs';
after(closeRenderer);

test('metadata and ordinary fenced/inline code remain literal', async()=>{
  const source='---\ntitle: "$literal$"\n---\n```js\nconst x = "$literal$";\n```\n`$code$` costs \\$5.\n';
  assert.equal(await renderMarkdown(source),source);
  assert.equal(await renderMarkdown('    $value$\n\t$code$\n'),'    $value$\n\t$code$\n');
});
test('math is built as accessible HTML and MathML',async()=>{
  const rendered=await renderMarkdown('Inline $x^2$\n\n$$\n\\frac{1}{2}\n$$\n');
  assert.match(rendered,/class="katex"/);assert.match(rendered,/<math /);assert.match(rendered,/article-math/);
  assert.equal(((await renderMarkdown('$x<y$ and $z>0$')).match(/class="katex"/g)||[]).length,2);
  await assert.rejects(renderMarkdown('$\\unknowncommand{x}$'));
});
test('SVG blocks are scoped and reject active/external markup',async()=>{
  const svg='<svg viewBox="0 0 340 100"><defs><marker id="arrow"><path d="M0 0L2 2"/></marker></defs><path marker-end="url(#arrow)"/><text x="10" y="20">图</text></svg>';
  const rendered=safeSvg(svg,'unique');assert.match(rendered,/id="unique-arrow"/);assert.match(rendered,/url\(#unique-arrow\)/);
  assert.match(safeSvg(svg.replace('url(#arrow)', "url( '#arrow' )"),'unique'), /url\(#unique-arrow\)/);
  assert.throws(()=>safeSvg('<svg viewBox="0 0 1 1"><script>alert(1)</script></svg>'));
  assert.throws(()=>safeSvg('<svg viewBox="0 0 1 1" onload="alert(1)"></svg>'));
  assert.throws(()=>safeSvg('<svg viewBox="0 0 1 1"><image href="https://example.com/image.png"/></svg>'));
  const html=await renderBlock('sketch','title="Safe"',svg+'\n'+svg);
  assert.match(html,/sketch-narrow/);assert.match(html,/figcaption/);
});
test('stats and data escape content and enforce valid rows',async()=>{
  const stats=await renderBlock('stats','title="Metrics"','样本 | 20 | <script>bad</script>');
  assert.match(stats,/&lt;script&gt;/);
  const table=await renderBlock('data','title="Table"','模型 | 数量\nA | 2');assert.match(table,/<th scope="col">模型/);
  await assert.rejects(renderBlock('data','title="Table"','A | B\n2'));
  assert.throws(()=>attributes('title=unquoted'));
});
test('widget only references imported payloads with static fallback',async()=>{
  const html=await renderBlock('widget',`src="/assets/html-data/${'a'.repeat(64)}.json" title="Demo"`,'/assets/posts/a.png | Example');
  assert.match(html,/data-widget-payload/);assert.match(html,/data-widget-fallback/);assert.match(html,/data-widget-load/);
  await assert.rejects(renderBlock('widget','src="https://example.com/demo.html" title="Demo"',''));
});
test('recognized malformed fences fail with article location',async()=>{
  await assert.rejects(renderMarkdown('```stats title="Broken"\nA | 1',{file:'post.md'}),/post.md:1/);
});
test('ECharts is static SVG in four theme and size variants',async()=>{
  const html=await renderBlock('echarts','title="Series"','{"xAxis":{"type":"category","data":["A","B"]},"yAxis":{},"series":[{"type":"bar","data":[1,2]}]}');
  assert.equal((html.match(/class="figure-variant /g)||[]).length,4);assert.match(html,/<svg/);assert.doesNotMatch(html,/<script/);
});
test('simple chart and declarative plot render without executing strings',async()=>{
  assert.match(await renderBlock('chart','title="Counts"','A | 2\nB | 3'),/<svg/);
  assert.match(await renderBlock('plot','title="Dots"','{"marks":[{"type":"dot","data":[{"x":1,"y":2}],"x":"x","y":"y"}]}'),/<svg/);
  await assert.rejects(renderBlock('plot','title="Invalid"','{"marks":[{"type":"eval","data":[]}]}'));
});
test('SVG formula labels become paths rather than literal TeX',async()=>{
  const html=await renderBlock('sketch','title="Formula"','<svg viewBox="0 0 340 100"><tex class="mid" x="170" y="50">\\begin{bmatrix} x^2 &amp; y \\end{bmatrix}</tex></svg>');
  assert.match(html,/data-mml-node/);assert.doesNotMatch(html,/<tex\b/);assert.match(html,/<path/);
});
test('Mermaid compiles locally without reader JavaScript', {skip:!process.env.TEST_MERMAID},async()=>{
  const html=await renderBlock('mermaid','title="Flow"','flowchart LR\nA[输入] --> B[输出]');
  assert.match(html,/<svg/);assert.equal((html.match(/class="figure-variant /g)||[]).length,4);
});
