# IELTS Writing Lab · 雅思写作练习与复盘

一个可离线使用的静态写作工具，包含题目与参考范文库、彩色作文复盘示例和四组专项训练。

当前资料库收录33条历史题目、32篇学习参考稿和17张题图，另有两条原创批改示例。高层公寓题暂缺参考稿，中央图书馆题采用中文题意说明。相同题目的不同参考版本保留独立入口。

训练采用「句式与例句 → 单句尝试 → 提交后对照 → 段落组合 → 换题迁移」。大作文与小作文均有明确中文任务和建议内容量。

## 直接使用

下载或解压项目后，用浏览器打开根目录的 `index.html`。所有页面均已生成，运行时无需安装依赖。

首次打开首页会显示入门说明。关闭后可通过首页「首次使用说明」按钮再次查看，复盘页面底部也有入口。

需要通过本地服务器访问时，在项目根目录执行以下命令，再打开终端显示的地址。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

浏览器的本地存储按来源隔离。双击文件、换文件位置、换浏览器和使用服务器访问可能进入不同的存储空间。迁移前先导出页面中的 JSON 备份，之后在对应练习组导入。

## 功能

- 原文与批改建议双向定位，按错误、表达调整、可选提升和保留项着色。
- 近义词建议、话题搭配、保留框架稿与内容重构稿。
- 复习笔记、Markdown 导出与 JSON 备份恢复。
- 按题号选择历史题目和参考范文，点击段落查看组织提示。
- 四组句式训练，逐句提交后展示参考，组合成段落。
- 每组保留小作文专项，使用原创简图或练习数据。
- 网页录入题目文字和图片，正文使用文字，同题可保留多次作答。
- 自带Key的AI配置入口，复用批改提示词并校验结构化结果。
- 本地终端导入、分析、导出和私人站点构建。

专项训练的提交按钮保留作答并展示参考。「我的作文」可以在不配置API时保存题目、题图和文字正文。填写完整接口地址、准确模型ID和会话中的Key后，可以请求AI批改并打开彩色复盘。原创批改示例包含刻意设置的语言错误，参考范文模式仍提供预先整理的学习资料。

## 录入与AI分析

打开首页的「录入题目与作文」。题目支持文字、PNG/JPEG/WebP图片，或图文同时提供，作文正文必须是文字。同题多次作答按任务、题型、状态和主题搜索管理。

网页使用浏览器IndexedDB保存题图与作答。Key仅保留在当前页面会话，保存和导出的配置不含Key。当前支持Chat Completions兼容接口，有图时需要支持图片输入的模型。

终端入口需要Python 3.10+和Node.js 18+，使用同一份批改提示词、工作区格式与结果校验。详细配置、命令和隐私边界见 [AI工作区说明](docs/ai-workspace.md)。

## 项目结构

```text
index.html                 已生成的主页
workspace.html             题目、图片和文字作文的个人工作区
assets/                    网页与终端共用的数据和校验逻辑
review/index.html          已生成的复盘中心，含内嵌示例图
practice/set-1.html         第一组，学习与迁移
practice/set-2.html         第二组，句式到段落
practice/set-3.html         第三组，衔接与展开
practice/set-4.html         第四组，准确结构与衔接
src/                       可编辑页面、样式及脚本
data/review-library.json    原创示例资料库
data/reference-catalogue.json 题目与参考稿目录
data/question-images/      去除附加元数据后的题图
data/commuters.svg          原创示例图
scripts/build.py           Python 标准库构建脚本
scripts/check.py           链接、数据、隐私标记及脚本语法检查
scripts/writing_cli.py     本地终端管理与AI分析入口
prompts/writing-review.md  共用批改提示词
data/analysis.schema.json  AI分析结果格式
docs/data-format.md        资料库字段说明
.github/workflows/pages.yml GitHub Pages 工作流
```

## 修改与重建

需要 Python 3.10 或更新版本。若已安装 Node.js，检查脚本会同时校验页面中的 JavaScript 语法。

```sh
python scripts/build.py
python scripts/check.py
```

复盘样式在 `src/review/styles.css`，布局在 `src/review/shell.html`。基础渲染与笔记功能在 `core.js`，联动交互在 `interactions.js`，启动入口在 `init.js`。训练内容与逻辑保存在 `src/practice/` 的四个单文件页面中。

编辑源码后重新构建会更新生成页面。部署前应同时提交源码与生成页面，保证离线下载也能直接使用。

## 使用自己的作文

按 `docs/data-format.md` 编辑资料库，或者将自己的资料库放入被忽略的 `local/` 目录。

```sh
python scripts/build.py --data local/my-library.json
```

自定义构建会把选定资料写入 `review/index.html`。上传前检查生成页面，并执行默认构建恢复公开示例。GitHub Pages 部署的是生成页面，浏览器能看到其中的全部作文与图像。

程序读取资料库中的分数，四项缺失时显示空值。添加分数时请保留依据，标明估分来源。作者姓名、真实经历与图片是否公开，应由资料提供者自行决定。

## GitHub Pages

上传项目至仓库，默认分支为 `main` 时工作流可自动运行。在仓库 Settings → Pages 中将 Source 设为 GitHub Actions。其他默认分支请同步调整工作流的 `branches`。

工作流核验已提交页面并发布静态页面，实际线上结果需在仓库启用 Pages 后检查。配置参照 [GitHub 官方文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## 数据与来源

公开包包含程序、四组原创练习、原创示例作文、历史题目、学习参考稿与相应题图。个人原始作文、个人评分、逐句纠错记录、学习笔记、作答备份、操作系统路径及第三方界面截图保留在本地归档。参考稿中沿用的个人经历已改写为通用教学情境。

原有专项练习与复习笔记使用localStorage，个人题目、题图和作文使用IndexedDB。只有点击AI分析时，当前题目与作文才会发送到配置的服务商。资料不会自动提交到GitHub，Key不会写入工作区、备份或生成页面。导出文件可能包含个人信息，公开前请检查内容。网络托管平台仍可能保留正常访问日志。

代码与明确标记的原创练习使用 MIT 许可证，见 `LICENSE`。历史题目、题图和参考资料的来源与授权范围见 `THIRD_PARTY_NOTICES.md`。本项目与 IELTS 考试主办机构无隶属关系。
