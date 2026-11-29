import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

// Build only: source modules are parsed/bundled, never evaluated here.
const [entry, mode = 'widget'] = process.argv.slice(2);
const root = fs.realpathSync(path.dirname(entry));
const inside = file => file === root || file.startsWith(root + path.sep);
const inputs = new Set();
const allowed = new Set(['.js', '.mjs', '.json', '.css', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.woff', '.woff2']);
const plugin = {
  name: 'local-widget-files',
  setup(b) {
    b.onResolve({ filter: /.*/ }, args => {
      if (args.path === 'widget-entry') return { path: args.path, namespace: 'widget-entry' };
      if (args.kind === 'dynamic-import') throw new Error('widget 不支持动态 import；请使用静态相对 import');
      if (!args.path.startsWith('.') && !path.isAbsolute(args.path)) throw new Error('widget 只允许本地相对 import：' + args.path);
      const candidate = path.resolve(args.resolveDir || root, args.path);
      if (!inside(candidate)) throw new Error('widget 依赖不能越过入口所在文件夹');
      let current = root;
      for (const part of path.relative(root, candidate).split(path.sep)) {
        current = path.join(current, part);
        if (fs.lstatSync(current).isSymbolicLink()) throw new Error('widget 不允许符号链接');
      }
      const real = fs.realpathSync(candidate);
      if (!inside(real) || !allowed.has(path.extname(real).toLowerCase())) throw new Error('widget 文件类型或路径不受支持：' + args.path);
      inputs.add(real);
      return { path: real };
    });
    b.onLoad({ filter: /.*/, namespace: 'widget-entry' }, () => ({
      contents: mode === 'widget'
        ? `import run from ${JSON.stringify('./' + path.basename(entry))}; if(typeof run!=="function") throw new Error("widget must export a default function"); Promise.resolve(run(document.getElementById("widget-root"),{figure:document.body,base:"",theme:document.documentElement.dataset.theme}));`
        : `import ${JSON.stringify('./' + path.basename(entry))};`,
      resolveDir: root,
      loader: 'js'
    }));
  }
};
try {
  const result = await build({ entryPoints: ['widget-entry'], bundle: true, write: false, outfile: 'widget.js', format: 'iife', platform: 'browser', target: 'es2020', plugins: [plugin], logLevel: 'silent', loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.jpeg': 'dataurl', '.webp': 'dataurl', '.gif': 'dataurl', '.svg': 'dataurl', '.woff': 'dataurl', '.woff2': 'dataurl' } });
  console.log(JSON.stringify({ js: result.outputFiles.find(f => f.path.endsWith('.js'))?.text || '', css: result.outputFiles.find(f => f.path.endsWith('.css'))?.text || '', inputs: [...inputs] }));
} catch (e) { console.error(e.message); process.exit(1); }
