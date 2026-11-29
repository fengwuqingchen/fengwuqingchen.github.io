(() => {
  const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  const variables = ['--bg', '--fg', '--strong', '--panel', '--surface', '--text', '--muted', '--accent', '--line', '--mono', '--display', '--blue', '--teal', '--orange', '--violet', '--clay'];
  const theme = () => {
    const style = getComputedStyle(document.documentElement);
    const values = Object.fromEntries(variables.map(key => [key, style.getPropertyValue(key)]));
    values['--text'] ||= values['--fg'];
    values['--surface'] ||= values['--panel'];
    return { theme: document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'), variables: values };
  };
  document.querySelectorAll('.article-widget').forEach(figure => {
    const load = figure.querySelector('[data-widget-load]');
    const stop = figure.querySelector('[data-widget-stop]');
    const stage = figure.querySelector('[data-widget-stage]');
    const status = figure.querySelector('[data-widget-status]');
    const fallback = figure.querySelector('[data-widget-fallback]');
    const payloadNode = figure.matches('[data-widget-payload]') ? figure : figure.querySelector('[data-widget-payload]');
    if (!load || !stop || !stage || !status || !payloadNode) return;
    let frame, generation = 0, observer;
    const token = crypto.randomUUID();
    const sendTheme = () => frame?.contentWindow?.postMessage({ type: 'blog-widget-theme', token, ...theme() }, '*');
    const reset = message => {
      generation += 1;
      observer?.disconnect();
      stage.replaceChildren();
      frame = null;
      if (fallback) fallback.hidden = false;
      stop.hidden = true;
      load.hidden = false;
      load.disabled = false;
      status.textContent = message;
    };
    stop.addEventListener('click', () => reset('已停止运行。'));
    window.addEventListener('message', event => {
      if (!frame || event.source !== frame.contentWindow || event.data?.token !== token) return;
      if (event.data.type === 'blog-widget-height' && Number.isFinite(event.data.height)) frame.style.height = Math.min(1600, Math.max(180, event.data.height)) + 'px';
      if (event.data.type === 'blog-widget-ready') {
        if (fallback) fallback.hidden = true;
        status.textContent = '交互已加载；可随时停止运行。';
        sendTheme();
      }
      if (event.data.type === 'blog-widget-error') {
        if (fallback) fallback.hidden = false;
        status.textContent = '交互运行失败，保留静态图。';
      }
    });
    load.addEventListener('click', async () => {
      const current = ++generation;
      load.disabled = true;
      status.textContent = '正在加载隔离交互…';
      try {
        const url = new URL(payloadNode.dataset.widgetPayload, location.href);
        if (url.origin !== location.origin || !/\/assets\/html-data\/[a-f0-9]{64}\.json$/.test(url.pathname)) throw new Error('invalid payload');
        const response = await fetch(url, { credentials: 'omit', redirect: 'error' });
        if (!response.ok) throw new Error('unavailable');
        const payload = await response.json();
        if (payload.version !== 1 || typeof payload.html !== 'string') throw new Error('invalid payload');
        if (current !== generation) return;
        frame = document.createElement('iframe');
        frame.title = figure.querySelector('figcaption')?.textContent || '文章交互演示';
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.setAttribute('referrerpolicy', 'no-referrer');
        frame.setAttribute('allow', "camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'; payment 'none'; usb 'none'");
        const bootstrap = `(() => {const token=${JSON.stringify(token)};const initial=${JSON.stringify(theme()).replace(/</g, '\\u003c')};const apply=d=>{document.documentElement.dataset.theme=d.theme;document.documentElement.style.colorScheme=d.theme;for(const [k,v]of Object.entries(d.variables||{}))if(k.startsWith('--'))document.documentElement.style.setProperty(k,v);};apply(initial);addEventListener('message',e=>{if(e.source===parent&&e.data?.token===token&&e.data.type==='blog-widget-theme')apply(e.data)});let failed=false;const reportError=()=>{failed=true;parent.postMessage({type:'blog-widget-error',token},'*')};addEventListener('error',reportError);addEventListener('unhandledrejection',reportError);addEventListener('DOMContentLoaded',()=>{new ResizeObserver(()=>parent.postMessage({type:'blog-widget-height',token,height:document.body.scrollHeight+24},'*')).observe(document.body);setTimeout(()=>{if(!failed)parent.postMessage({type:'blog-widget-ready',token},'*')},50)});})();`;
        frame.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + policy + '"><meta name="referrer" content="no-referrer"><style>:root{color-scheme:light dark}body{margin:12px;background:var(--bg);color:var(--text);font-family:system-ui,sans-serif}img,svg,canvas{max-width:100%}button,input,select{font:inherit}*:focus-visible{outline:2px solid var(--accent);outline-offset:3px}@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}</style><script>' + bootstrap + '</script></head><body>' + payload.html + '</body></html>';
        stage.replaceChildren(frame);
        load.hidden = true;
        stop.hidden = false;
        observer = new MutationObserver(sendTheme);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });
      } catch (_) {
        if (current === generation) reset('加载失败，静态内容仍可阅读；请稍后重试。');
      }
    });
  });
})();
