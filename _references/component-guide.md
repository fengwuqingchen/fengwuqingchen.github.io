---
layout: post
title: 文章组件示例
date: 2026-11-30
reference_only: true
search_exclude: true
render_with_liquid: false
permalink: /references/component-guide/
---

这是一份组件效果说明，不是研究文章。页面中的数字都是明确标注的演示数据；本页不会进入首页、分类或全文搜索。

## 公式与解释

行内公式 $y = ax + b$ 与正文一起阅读。长公式独立排版，过宽时可以在公式区域内横向滚动。

$$
L(\theta) = \frac{1}{n}\sum_{i=1}^{n}(y_i-f_\theta(x_i))^2
$$

## 结构与流程

```mermaid title="从原始文章到静态页面" note="构建流程示意；不修改原始 Markdown。"
flowchart TD
  A["Markdown 与本地附件"] --> B["校验与构建副本"]
  B --> C["组件渲染"]
  C --> D["静态页面"]
```

```sketch title="静态阅读与交互增强" note="示意图根据网站主题切换颜色。"
<svg viewBox="0 0 704 140"><rect class="panel" x="0" y="0" width="704" height="140" rx="8"/><rect class="node teal" x="24" y="32" width="280" height="76" rx="6"/><text class="mid" x="164" y="70" font-size="18">正文、公式与静态图</text><path class="edge" d="M320 70H376"/><rect class="node blue" x="392" y="32" width="288" height="76" rx="6"/><text class="mid" x="536" y="70" font-size="18">按需加载隔离交互</text></svg>
<svg viewBox="0 0 340 240"><rect class="panel" x="0" y="0" width="340" height="240" rx="8"/><rect class="node teal" x="20" y="20" width="300" height="76" rx="6"/><text class="mid" x="170" y="58" font-size="18">正文、公式与静态图</text><path class="edge" d="M170 108V132"/><rect class="node blue" x="20" y="144" width="300" height="76" rx="6"/><text class="mid" x="170" y="182" font-size="18">按需加载隔离交互</text></svg>
```

## 数据与指标

```stats title="演示指标" note="仅用于展示版式，不是网站真实统计。"
样本数 | 120 | 演示
完成率 | 80% | 96 / 120
```

```data title="演示对照表" note="精确数值适合使用表格。"
方案 | 次数 | 单位
基线 | 12 | 次
调整后 | 8 | 次
```

```echarts title="演示趋势" note="虚构的三点数据，仅用于组件展示。" height="280"
{"xAxis":{"type":"category","data":["第一步","第二步","第三步"]},"yAxis":{"type":"value","name":"耗时（ms）"},"series":[{"type":"line","data":[12,8,6]}]}
```

```plot title="演示散点图" note="虚构数据，展示横纵轴与点的对应关系。" height="280"
{"x":{"label":"输入"},"y":{"label":"输出"},"marks":[{"type":"dot","data":[{"x":1,"y":2},{"x":2,"y":3},{"x":3,"y":5}],"x":"x","y":"y"}]}
```

## 隔离交互

点击按钮才运行。没有 JavaScript、加载失败或停止运行时，可以继续阅读静态预览。请不要在交互附件中输入敏感信息。

```widget src="/assets/html-data/21781bf34957117de45f6dc71ec52e68cd7c31402f93ce4aebd24a41c98ad334.json" title="可调参数演示" note="演示交互；不请求外部网络。"
/assets/component-preview.svg | 参数滑块的静态预览
```

## 普通代码不参与执行

```js
const formula = "$not_math$";
console.log(formula);
```

文末的修改记录来自本文件真实的 Git 提交；组件语法和使用方式见仓库中的 docs/article-components.md。
