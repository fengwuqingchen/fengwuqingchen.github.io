import assert from 'node:assert/strict';

const contrast=(a,b)=>{
  const luminance=color=>{
    const channels=color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
  };
  const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
};

export async function checkAesthetics(browser,base,{screenshots}={}) {
  const context=await browser.newContext();
  const page=await context.newPage();
  await page.route('**/*',route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
  const results=[];
  try {
    for(const width of [1280,390,320]) for(const theme of ['light','dark']) {
      const height=width===1280?800:844;
      await page.setViewportSize({width,height});
      await page.addInitScript(theme=>localStorage.setItem('blog-theme',theme),theme);
      await page.goto(base+'/');
      await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
      assert.equal(await page.locator('.site-atmosphere').count(),1);
      assert.equal(await page.locator('.terminal-line,.intro-status,.brand-mark,.backdrop-label').count(),0);
      assert((await page.locator('link[rel="icon"]').getAttribute('href')).endsWith('favicon-bird.png'));
      const first=await page.locator('.post-card h3').first().boundingBox();
      assert(first.y+first.height<=height,`${width}/${theme}: first article must be visible without scrolling`);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.equal(await page.locator('.post-card h3').first().evaluate(n=>getComputedStyle(n).fontSize).then(parseFloat)<=24,true);
      const homeColor=await page.locator('.post-date').first().evaluate(n=>({color:getComputedStyle(n).color,bg:getComputedStyle(document.documentElement).backgroundColor,size:parseFloat(getComputedStyle(n).fontSize)}));
      assert(homeColor.size>=13.5);assert(contrast(homeColor.color,homeColor.bg)>=4.5);
      if(screenshots) await page.screenshot({path:`${screenshots}/home-${width}-${theme}.png`});
      for(const [slug,long] of [['ctfer-frontend-learning',true],['小记',false]]) {
        await page.goto(base+'/posts/'+encodeURIComponent(slug)+'/');
        await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
        assert.equal(await page.locator('.site-atmosphere,.article-path,.code-window-dots').count(),0);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        const title=await page.locator('.post-header h1').boundingBox();
        assert(title.y+title.height<height,'Article title must precede a long mobile outline');
        if(await page.locator('.prose h2').count()) assert.equal(await page.locator('.prose h2').first().evaluate(n=>getComputedStyle(n,'::before').content),'none');
        if(long) {
          assert.equal(await page.locator('.article-image').count(),6);
          assert.equal(await page.locator('.article-image figcaption').count(),6);
          const frame=page.locator('.article-image-frame').first();
          const original=await frame.getAttribute('href');
          assert.equal(await frame.locator('img').getAttribute('src'),original);
          await frame.locator('img').evaluate(n=>n.decode());
          assert(await frame.locator('img').evaluate(n=>parseFloat(getComputedStyle(n).marginTop)<0));
          if(width<=1120) {
            const mobile=page.locator('[data-article-toc-mobile]');
            assert.equal(await mobile.isVisible(),true);
            assert.equal(await mobile.getAttribute('open'),null);
            assert((await mobile.boundingBox()).y>title.y+title.height);
            await mobile.locator('summary').click();
            const link=mobile.locator('a').first(),href=await link.getAttribute('href');
            await link.click();assert.equal(decodeURIComponent(new URL(page.url()).hash),decodeURIComponent(href));
          } else {
            assert.equal(await page.locator('[data-article-toc]').isVisible(),true);
            const toc=await page.locator('[data-article-toc] a').first().evaluate(n=>({size:parseFloat(getComputedStyle(n).fontSize),color:getComputedStyle(n).color,bg:getComputedStyle(document.documentElement).backgroundColor}));
            assert(toc.size>=13.5);assert(contrast(toc.color,toc.bg)>=4.5);
          }
        } else assert.equal(await page.locator('[data-article-toc-mobile]').isVisible(),false);
        if(screenshots) {
          await page.goto(base+'/posts/'+encodeURIComponent(slug)+'/');
          await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
          await page.screenshot({path:`${screenshots}/${long?'long':'short'}-${width}-${theme}.png`,fullPage:!long});
          if(long) {
            const image=page.locator('.article-image').first();
            await image.scrollIntoViewIfNeeded();
            await image.locator('img').evaluate(n=>n.decode());
            await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
            await image.screenshot({path:`${screenshots}/image-${width}-${theme}.png`});
          }
        }
      }
      results.push({width,theme,firstArticleBottom:Math.round(first.y+first.height)});
    }
    // Preserve functional code examples, without imitating a window chrome.
    await page.goto(base+'/posts/paperclip-design-review/');
    assert(await page.locator('.prose pre code').count()>0);
    assert.equal(await page.locator('.code-window-dots').count(),0);
    assert.equal(await page.locator('.prose pre').first().evaluate(n=>getComputedStyle(n,'::before').content),'none');
    if(screenshots) await page.locator('.code-window').first().screenshot({path:`${screenshots}/code.png`});
    console.log('PASS aesthetics: '+JSON.stringify(results));
    return results;
  } finally {await context.close();}
}
