# 验收记录

## 目标与依据

依据：2026-11-30 本聊天中用户确认实施的方案及补充：保留现有外观、地址、分类和上传规则，适配文章 Git 修改记录、公式／图形／表格／隔离交互；创建类似写作、组件、图形表达的三份 Skill，不加入完整研究整理流程。不复制参考站未明确许可的源码或文章。

模式：轻量执行；组件渲染与上传支持分工实施，另一个只读上下文独立审核。不建立后台日程。

## 结果与证据

- 源笔记保持原样；`scripts/prepare-site.rb` 复制构建源，收集真实 Git 历史，运行组件编译和分类生成。
- `scripts/article-components.mjs` 支持八类组件与正文公式、SVG 公式标签；KaTeX、MathJax、图表依赖仅在构建期使用。语法见 `docs/article-components.md`。
- `scripts/widget-bundle.rb`／`.mjs` 打包本地模块与静态依赖，沿用单文件／合计大小校验；`assets/js/article-widgets.js` 提供显式加载、停止、沙箱、主题同步及静态预览。
- `_references/component-guide.md` 是隔离于首页／分类／搜索的效果页，不是普通新文章。
- 本机三个 Skill 位于 `~/.codex/skills/blog-writing`、`blog-components`、`blog-diagrams`，均通过 quick_validate。独立正向案例覆盖短文写作和双版 SVG，不强制研究或发布。
- 本地完整组件检查：10 项通过，包含实际 Chromium Mermaid 渲染；原始六篇 `_posts` 没有变动。
- 独立审核实际发现并推动修复：缩进代码误解析为公式、Mermaid SVG filter 兼容、HTML head module 初始化时序。完整部署及浏览器结果以 GitHub Actions 对应提交和最终交付为准。

## 偏差与待决事项

- 独立实现同类能力，不承诺其它博客全部私有语法逐字兼容；未迁移其 Go 引擎。
- ECharts／Plot 构建为静态 SVG，无悬浮动画。需要动态交互使用 widget；Mermaid 宽图需作者合理组织，不能自动推断语义重排。
- widget 不支持远程依赖、运行时 fetch、动态 import 或博客同源访问；模块图片目前保留原图。HTML 图片和预览图仍可无损优化。
- Git 记录包含首次发布，只反映提交，不反映每次 Obsidian 保存；改名追踪取决于 Git 识别。
- 当前构建含浏览器依赖，首次安装比原先更重；不新增服务器或运行时第三方公式服务。

## 结论

源码、使用文档和三份 Skill 已实现；发布状态、完整 Jekyll 浏览器验证及最终审核结论待部署后汇报，不把本记录当作尚未执行检查的通过证明。
