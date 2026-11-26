# 复盘资料库格式

`data/review-library.json` 是可运行的完整示例。字段名区分大小写，按下面的结构添加条目。

参考范文记录额外使用 `contentKind: "reference"`。此模式中，兼容字段 `original` 存放参考正文，界面标题显示为参考范文。`cards` 是段落阅读提示，`scores` 为空数组，`revision` 为空。此字段并不代表导入了私人作答。

## 顶层字段

| 字段          | 类型   | 用途                         |
| ------------- | ------ | ---------------------------- |
| records       | 数组   | 至少一条作文记录             |
| images        | 对象   | 图片名与内嵌 data URL 的映射 |
| updated       | 字符串 | 资料更新日期                 |
| missingImages | 数组   | 可选的迁移记录，示例为空数组 |

## 每条作文

| 字段             | 类型     | 用途                                 |
| ---------------- | -------- | ------------------------------------ |
| id               | 字符串   | 唯一且稳定的记录 ID，笔记依此关联    |
| title            | 字符串   | 列表标题                             |
| task             | 字符串   | `Task 1` 或 `Task 2`                 |
| prompt           | 字符串   | 题目，图片引用使用 `![[图片名]]`     |
| original         | 字符串   | 完整原文                             |
| cards            | 数组     | 逐句批改                             |
| revision         | 字符串   | 保留框架的修订稿，可为空             |
| upgrade          | 字符串   | 重构后的参考稿，可为空               |
| scope            | 字符串   | 说明修订范围                         |
| band             | 字符串   | 总估分文字，未知用 `未评分`          |
| scores           | 数组     | 四项评分，可为空数组                 |
| summary          | 字符串   | 整体评价                             |
| strengths        | 二维数组 | 每项由标题与解释两个字符串组成       |
| expressions      | 二维数组 | 每项由标题、表达、说明三个字符串组成 |
| exercise         | 字符串   | 定向复写任务                         |
| synonyms         | 数组     | 近义词条目                           |
| topicPhrases     | 数组     | 话题搭配条目                         |
| raw              | 字符串   | 导出用完整档案，可为空               |
| new              | 布尔值   | 是否出现在近期新增筛选中             |
| recordDate、time | 字符串   | 可选的日期和用时记录                 |

`scores` 的每项为 `["TA", 6, "评分依据"]`，大作文使用 `TR`，其余三个维度为 `CC`、`LR`、`GRA`。评分由记录提供者填写，页面不自行推算缺失评分。

## 批改卡片

每项包含 `original`、`corrected`、`level`、`note`。`original` 必须与作文中的对应文本完全一致。`level` 使用 `red`、`orange`、`blue` 或 `green`。

可选字段 `pattern` 记录句式，`upgrade` 记录额外提升。`marks` 可使用 `[["需要标注的原文", "red"]]`。示例沿用句子级高亮。

近义词项使用 `source` 和 `alternatives`，后者为字符串数组。话题项使用 `source`、`category`、`meaning` 和 `example`。两者的 `source` 均应精确出现在原文中，以便双向定位。

## 图片

示例图片为原创 SVG。`images` 中使用 PNG、JPEG 或 SVG 的 base64 data URL，键名与题目引用保持一致。图片随生成页面内嵌，离线也能显示。

## 旧备份

练习组保留旧版 session 与 localStorage 键，因此同一组的旧 JSON 备份仍可在对应页面恢复。不同域名和文件路径的浏览器存储相互隔离，需要手动导出、导入。

复盘笔记沿用 `ielts-essay-review-notes-v1` 格式。只有作文 ID 一致时，笔记才会显示在相应作文下。公开演示中的 `demo-task-1` 和 `demo-task-2` 与私人历史档案分开。
