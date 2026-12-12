# 生成博客里的 Mermaid 图

安装 Hugo Extended、Node.js 22，在仓库根目录运行以下命令：

```sh
npm ci
npm run diagrams
hugo server
```

`npm run diagrams` 用 Hugo 收集文章里的 Mermaid 代码块，在无头 Chromium 中按博客主题排版，把明暗两份 SVG 写到 `assets/mermaid-generated/`。新增或修改图表、调整配色与字体后，重新运行这条命令。含草稿的预览可用 `npm run diagrams -- --buildDrafts` 和 `hugo server --buildDrafts`。

现有 SVG 随仓库保存。日常预览安装过 npm 依赖后可以直接运行 `hugo server`。本地运行 `npm run build` 即可生成包括 SVG 在内的完整站点。GitHub Pages 每次发布也使用这条命令，从文章源码重新生成，读者浏览时直接显示已排好的图。

本地默认使用 Playwright 的 Chromium，也支持已安装的 Google Chrome。首次运行若缺少浏览器，执行 `npx playwright-core install chromium --only-shell`，或把环境变量 `MERMAID_CHROME_PATH` 设为浏览器可执行文件路径。Linux 上需要支持中文的字体，例如 `fonts-noto-cjk`。
