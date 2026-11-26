# 个人作文、题图与 AI 分析

## 网页入口

首页的「录入题目与作文」进入个人工作区。题目与作答分开管理，同一道题可对应多次作答和分析历史。

- 题目支持文字、图片或图文同时提供。最多5张PNG、JPEG或WebP，每张原文件不超过5 MB。
- 正文必须输入文字，也可读取TXT或Markdown文件。正文上限30000字符。
- Task 1支持数据图、地图、流程图、混合图与其他。Task 2支持同意反对、讨论双方、利弊权衡、积极消极、双问题与其他。
- 列表按任务、题型、主题搜索和草稿／已保存／已分析状态筛选。
- 题图提供缩略图和放大查看。它们随题目保存在当前浏览器的IndexedDB中，导出工作区时内嵌到JSON。
- 「同题再写一次」复用已保存题目。「复制为新作答」保留已有原文与分析。已分析正文保持只读。

保存草稿可以暂缺题目或正文。保存作答和AI分析要求同时有题目证据以及文字正文。未配置接口也可保存、导出、继续编辑。

## API 配置

当前支持Chat Completions兼容协议，使用非流式JSON请求。接口地址按输入内容原样使用，不自动拼接路径。模型ID由服务商提供。

| 字段           | 含义                                                                |
| -------------- | ------------------------------------------------------------------- |
| protocol       | 当前为 `chat-completions`                                           |
| endpoint       | 完整请求URL，远程使用HTTPS，本地回环可使用HTTP                      |
| model          | 准确的模型ID                                                        |
| authMode       | `bearer` 使用会话中的Key，`none`用于无需鉴权的服务                  |
| vision         | 所选模型是否支持图片输入，有题图时必须启用                          |
| temperature    | 可选，留空时不发送                                                  |
| tokenParameter | `none`、`max_tokens`或`max_completion_tokens`，按服务商支持情况选择 |
| maxTokens      | 选择上限参数后填写数值                                              |
| timeoutSeconds | 10—600秒，默认120秒                                                 |
| jsonMode       | 服务商支持时发送 `response_format: {"type":"json_object"}`          |
| promptOverride | 可选的自定义批改提示词，空字符串使用随项目提供的版本                |

API Key通过网页密码框提供，保留在当前页面会话内。保存、导出配置时只保留表中的字段。配置文件不接受 `apiKey` 等额外字段。请求URL不允许携带账号、密码、查询参数或片段。

默认配置不填入任何服务商地址或模型，避免把资料发送到未选择的服务。点击分析后才发送当前题目的文字、选定题图和作文。不会把整个私人资料库随请求发送。

浏览器直接调用服务商接口，需要服务商允许网页来源和Authorization请求头。如果被跨域策略拦截，可以使用终端入口。项目没有转发Key的公共代理服务。

协议和图片请求格式参考服务商文档。OpenAI兼容图片内容采用 `type: "image_url"` 与内嵌data URL。不同服务商支持的模型、图片和参数可能不同。[API参考](https://developers.openai.com/api/reference/resources/chat)，[图片输入说明](https://developers.openai.com/api/docs/guides/images-vision)。

## 批改提示词与输出

`prompts/writing-review.md` 是网页和终端共用的默认提示词。它要求保留原文、依据四维度提供估分、区分错误与可选提升、核对图示证据，并将保留框架的修正版与重构参考稿分开。

`data/analysis.schema.json` 定义结果。四项评分顺序为Task 1的TA/CC/LR/GRA，或Task 2的TR/CC/LR/GRA。缺少可评估证据时可用null，并给出评价边界。

结果导入前检查引用原句是否逐字存在于正文、评分维度是否匹配，以及词汇定位是否真实存在。JSON损坏、响应截断、引用原句不匹配时不写入新的分析记录。失败后仍保留已保存的作文。

可以导出完整批改请求交给外部AI工具，再将符合schema的纯JSON结果通过「导入AI结果」导入。导出的请求包含题目、图片和作文，应按私人学习资料保管。

## 终端入口

需要Python 3.10+和Node.js 18+，其余功能使用标准库，无需安装运行时依赖。

```sh
python scripts/writing_cli.py init
python scripts/writing_cli.py add --title "练习题" --task "Task 1" --kind chart --image local/question.png --question-text-file local/question.txt --essay-file local/essay.txt
python scripts/writing_cli.py list
```

图片和题目文字参数可以分别省略其中一种，不能全部缺少。`--image`可重复指定。对已有题目增加作答时，使用list返回的准确questionId。

```sh
python scripts/writing_cli.py add --question-id QUESTION_ID --essay-file local/second-essay.txt
```

复制 `data/api-config.example.json` 到 `local/api-config.json`，填写配置后运行。

```sh
python scripts/writing_cli.py analyze ATTEMPT_ID --config local/api-config.json
```

将占位符替换为list中真实的ID。Key从隐藏输入读取，也可从 `WRITING_LAB_API_KEY` 环境变量读取。不要把Key放入命令参数或配置文件。

```sh
python scripts/writing_cli.py import local/browser-workspace.json
python scripts/writing_cli.py export --output local/export.json
python scripts/writing_cli.py prompt ATTEMPT_ID --output local/request.json
python scripts/writing_cli.py build-private
python -m http.server 8000 --bind 127.0.0.1 --directory local/site
```

默认资料、私人构建和请求导出放在被Git忽略的local目录。私人构建输出默认位于 `local/site`，不会替换公开的生成页面。终端读取的题图使用原始文件内容，发送前应检查文件本身是否含私人信息。

## 工作区格式与同步

```json
{ "format": "writing-lab-workspace-v1", "questions": [], "attempts": [] }
```

题目字段为 `id`、`title`、`task`、`kind`、`topic`、`promptText`、`images`、`createdAt`、`updatedAt`。图片只有 `id` 和 `dataUrl`。

作答字段为 `id`、`questionId`、`essay`、`status`、`analyses`、`createdAt`、`updatedAt`。分析历史每项包含 `id`、`createdAt`、`model`、`endpointOrigin`和 `result`。

网页和终端通过导出、导入JSON同步。相同ID且内容一致的重复导入可以安全跳过，冲突内容会拒绝覆盖。修改已分析的正文时应创建新的作答。

浏览器资料按网站来源隔离。GitHub Pages、离线文件和本地服务器可能各有独立资料库，迁移时使用导入导出。网页不会自动把个人工作区提交到GitHub。

## 验证

```sh
python scripts/build.py
python scripts/check.py
node --test tests/shared.test.js
python -m unittest discover -s tests -p test_cli.py -v
```

测试使用本地模拟服务验证协议与保存流程，不使用真实Key或产生付费模型调用。真实服务的模型质量、额度和浏览器跨域支持需使用者在配置后确认。
