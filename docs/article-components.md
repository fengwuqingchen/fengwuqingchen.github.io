# 文章组件

现有 Markdown、YAML、分类和文章 URL 保持不变。扩展组件在构建用的副本中转换，源笔记不改写。下面语法由本博客独立实现；它不是对其它博客全部私有语法的兼容声明。

所有组件都使用围栏代码块，属性写成 `title="标题"`，不使用未加引号的属性。`title` 必填，`note` 可选；图注中的数值口径、数据来源和“示意／实测”由作者明确。标准语言代码块保持原样。

## 数学公式

行内使用 `$x^2$`，独立公式使用单独成行的 `$$` 包围 TeX。构建时生成 KaTeX HTML 和无障碍 MathML，自托管字体，不向读者请求第三方公式服务。代码块和行内代码不会被解析。正文中的货币符号写作 `\$`，不支持的 TeX 会使构建失败，而不是静默丢失。

```text
行内公式 $x^2 + y^2 = 1$。

$$
\frac{\partial L}{\partial W} = X^\top G
$$
```

脚注沿用 Kramdown 标准语法 `结论[^source]` 与文末 `[^source]: 来源说明和链接`，读者可以在正文和脚注之间跳转。

## 示意图 sketch

````markdown
```sketch title="请求的两个阶段" note="流程示意，不代表测量结果。"
<svg viewBox="0 0 704 120">
  <rect class="panel" x="0" y="0" width="704" height="120" rx="8"/>
  <rect class="node teal" x="24" y="32" width="180" height="56" rx="6"/>
  <text class="mid" x="114" y="60">读取输入</text>
  <path class="edge" d="M204 60H280"/>
  <text x="300" y="65">生成结果</text>
</svg>
```
````

可连续提供第二个 `<svg viewBox="0 0 340 …">` 作为手机版本；640px 及以下切换，不把桌面文字强行缩小。只有一个 SVG 时按容器宽度缩放，请保证窄屏字号仍可读。

共用样式：`panel`、`node`、`edge`、`dash`、`mid`、`small`、`caps`、`b`；语义描边色 `blue`、`teal`、`violet`、`orange`、`clay` 跟随明暗主题。`mid` 是水平与垂直居中标签。图片只允许已上传的 `/assets/…` 路径，构建自动给 SVG ID 加作用域，避免多图箭头和裁剪路径冲突。

公式标签可写 `<tex x="114" y="60" class="mid" font-size="14">x^2</tex>`，构建用 MathJax 转为 SVG 路径。脚本、事件属性、`foreignObject`、外部链接和任意 SVG 样式块不接受；普通文字和完整推导优先放在正文。

## 流程图 mermaid

````markdown
```mermaid title="发布路径" note="构建失败时不会发布新版本。"
flowchart TD
  A[导入文章] --> B[构建检查]
  B -->|通过| C[发布]
  B -->|失败| D[保留旧站点]
```
````

构建时渲染浅色、深色版本，读者无需加载 Mermaid。使用严格模式，不接受图中脚本或点击动作；复杂宽图需作者改成竖向流程，移动端不会自动重排原始语义。

## ECharts 数据图

````markdown
```echarts title="两组样本的数量" height="280" note="示例数据。"
{"xAxis":{"type":"category","data":["A","B"]},"yAxis":{"type":"value","name":"样本数"},"series":[{"type":"bar","data":[12,18]}]}
```
````

内容必须为 JSON，而不是 JavaScript；函数、在线数据请求和外部图片不受支持。构建时按 704px / 340px 和明暗主题生成四份静态 SVG，页面只显示合适的一份。图高 `height` 为160–1200px，默认320。这里的 ECharts 图是静态阅读图，**没有悬浮提示或动画**；真正需要交互时用 `widget`。

## 科研数据图 plot

````markdown
```plot title="实验点" height="280" note="示例数据；横轴为步数，纵轴为损失。"
{"x":{"label":"步数"},"y":{"label":"损失"},"marks":[{"type":"line","data":[{"step":1,"loss":0.8},{"step":2,"loss":0.6}],"x":"step","y":"loss"},{"type":"dot","data":[{"step":1,"loss":0.8},{"step":2,"loss":0.6}],"x":"step","y":"loss"}]}
```
````

采用 Observable Plot 的声明式 JSON 子集。每个 mark 使用 `type`、`data` 及字段名选项，支持 `line`、`lineX`、`lineY`、`dot`、`barX`、`barY`、`areaX`、`areaY`、`rectY`、`ruleX`、`ruleY`、`text`、`cell`。支持 Plot 的 JSON 可表达坐标轴选项，如 `"y":{"type":"log"}`；不运行表达式、函数或任意 Plot JavaScript。明暗和宽窄版本在构建时分别生成。

## 简单图 chart

````markdown
```chart title="样本量" type="bar" note="示例数据。"
A | 12
B | 18
```
````

每行 `标签 | 数值`。默认柱状图，可用 `type="line"`。更复杂的配置使用 `echarts`。

## 指标 stats 与表格 data

````markdown
```stats title="实验概览" note="示例数据。"
样本数 | 120 | 去重后
准确率 | 82% | 分母120
```

```data title="配置对照" note="示例数据。"
配置 | 样本数 | 说明
A | 120 | 基线
B | 120 | 同一测试集
```
````

`stats` 每行 `标签 | 数值 | 可选说明`，可用 `## 组名` 分组。`data` 第一行是表头，各行列数须一致。表格在窄屏横向滚动并支持键盘聚焦，不压缩到无法阅读；组件内容按纯文本处理，不执行其中的 HTML。当前不支持在单元格内嵌管道符。

## 隔离交互 widget

文章中引用本地 HTML 或 ES module，先经过上传脚本：

````markdown
```widget src="./demo/index.html" title="调整阈值" note="演示数据，不是在线模型推理。"
./demo/preview.png | 默认状态的静态预览
./demo/preview-narrow.png | 手机版静态预览
```
````

可选第二张为640px及以下的预览图；未启用 JavaScript、加载失败或停止运行时保留预览。没有预览图则显示文字说明。上传后 `src` 变成 `/assets/html-data/<内容哈希>.json`，**不要手写或猜测哈希**。源 HTML、模块和依赖的打包规则见 README 上传章节及上传脚本报错。

读者点击加载后才执行。交互处于 `sandbox="allow-scripts"` 的 iframe 中，没有博客同源权限；外部网络、弹窗、存储访问和导航能力受限。不能依赖博客 DOM 或父页面全局变量。当前使用显式“加载／停止”按钮，而不是后台自动运行，以保留既有安全边界。

## 修改记录

文章末尾按该源文件的 Git 历史展示日期、提交摘要与链接，构建需要完整历史。记录反映仓库提交，并不代表 Obsidian 的每次自动保存；发布前未提交的编辑不会各自形成记录。提交说明应描述实际修订，避免只写“update”。

## 验证

本地准备构建副本后再运行 Jekyll，不能把组件编译命令直接指向唯一的原始仓库。常规构建由工作流完成。组件单元检查：`node --test test/article_components_test.mjs`；包含 Mermaid 的完整检查需要 Playwright Chromium。宽窄图、公式、交互预览和表格都应检查浅色／深色与390px视口；自动渲染不保证作者手工图的文字布局一定合格。
