# @lonyi/lloom-cli

lloom 命令行工具，用于在终端检查、大纲查看、SVG 渲染及生成局部补丁提案。需要 Node.js 22 或更新版本。

## 用法

```text
lloom <check|outline|render|propose> <file> [--target path] [--state id] [--width n] [--height n] [--viewport visible|design] [--operations file]
```

从源码仓库执行 `pnpm install --frozen-lockfile` 和 `pnpm run build`，然后使用 `node dist/cli.cjs …`。CLI 解析 `.lloom` 文件中的相对路径导入，以及 npm 包公开的 `.lloom` 路径。

CLI 从输入文件所在目录向上查找最近的 `lloom.design.json`。当 Region 省略宽高时，CLI 根据 `@page` 和 `@viewport` 取得工程视窗尺寸。

## 命令说明

| 命令 | 说明 |
| --- | --- |
| `check <file>` | 检查语法、引用与诊断问题，输出 JSON 格式的 `revision` 和诊断列表 `rows`。 |
| `outline <file>` | 输出文档树状大纲（含对象 `target` 路径、类型、坐标及 `revision`）。 |
| `render <file>` | 将指定入口或目标渲染为 SVG 并输出到 stdout。 |
| `propose <file> --operations <edit.json>` | 根据操作文件生成规范补丁提案并输出 JSON（不直接写回原文件）。 |

### 常用选项

- `--target <path>`：限定检查、大纲或渲染的目标路径（如 `Demo.Actions.submit`），不可与 `propose` 同时使用。
- `--state <id>`：用于 `check` 和 `render`，指定要检查或渲染的 Region 状态 ID。
- `--width <n>` 和 `--height <n>` 可用于 `check` 和 `render`，以指定的正数作为目标所在 Region 的画布宽高，重新计算响应式坐标。未指定的轴使用声明尺寸。指定尺寸时，`check` 检查该 Region 及其内部实例，省略目标则从入口开始。超出 `minSize` 或 `maxSize` 的实例会收到警告。
- `--viewport <visible|design>`：仅用于 `render`。`visible`（默认）按可见内容范围取景；`design` 按设计稿画布尺寸裁剪。
- `--operations <file>`：仅用于 `propose`，指定包含 `baseRevision` 与 `operations` 数组的 JSON 文件。

## 示例

示例文件来自 [lloom-lang](https://github.com/longyi-0x0/lloom-lang/tree/main/examples)。按它们在本机的路径替换命令中的 `examples/`。

```sh
node dist/cli.cjs check examples/02-buttons.lloom
node dist/cli.cjs check examples/design-project/trails.lloom
node dist/cli.cjs outline examples/02-buttons.lloom
node dist/cli.cjs render examples/02-buttons.lloom > buttons.svg
node dist/cli.cjs render examples/05-selector.lloom --state Expanded > open.svg
node dist/cli.cjs render examples/06-trip.lloom --viewport design > cropped.svg
node dist/cli.cjs check examples/07-responsive.lloom --width 400
node dist/cli.cjs render examples/07-responsive.lloom --width 920 > wide.svg
node dist/cli.cjs render examples/08-schedule.lloom --height 620 > tall.svg
```

版本包含源码及本次读取的导入文件和工程配置。依赖变化后请重新检查。生成补丁提案时，把 `outline` 返回的 `revision` 用作操作文件的 `baseRevision`。例如操作 `{"op":"update","target":"Demo.Actions.submit","dx":4}` 会把提交按钮向右移动 4 个坐标单位：

```sh
node dist/cli.cjs propose examples/02-buttons.lloom --operations edit.json
```

## 输出绘制协议

```sh
lloom render example.lloom --format drawing > example.drawing.json
lloom check-drawing example.drawing.json
```

`--format drawing` 支持 `--target`、`--state`、`--width`、`--height` 和 `--viewport`。`--font path/to/font.ttf` 可嵌入文字所需的字体。默认导出与 `--format svg` 使用相同的 SVG 渲染入口，支持内嵌 SVG。指定 `--format svg --font` 时改用绘制协议，该路径不支持内嵌 SVG。

参见 [Drawing Protocol v1](../../spec/drawing/v1/README.md)。

## 组件验收

在带有 `lloom.package.json` 的实现工程中运行 `lloom preview`，CLI 会打印本机快照画廊链接。可以附加设计地址直接进入该组件，或用 `--open` 打开默认浏览器。从其他目录调用时，用 `--package <目录>` 指定实现工程。包括 `list` 在内的实现工程命令可以启动该工程配置的 Runner。

| 命令 | 输出 |
| --- | --- |
| `lloom preview list --missing --group '基础控件/操作'` | 按组查看缺失的实现或状态映射 |
| `lloom preview inspect './controls.lloom#Button'` | 组件的设计输入、状态和实现映射 JSON |
| `lloom preview render './controls.lloom#Button' --state Disabled --format png > button.png` | 单状态的 PNG，可用 `--output button.png` 直接写文件 |
| `lloom preview render './controls.lloom#Button' --all-states --output shots/` | 将各状态的 PNG 写入指定目录 |
| `lloom preview compare './controls.lloom#Button' --output comparison.png` | 并排对照 PNG。指定目录可保存对照产物与验收报告 |
| `lloom preview check --json` | 严格验收 JSON。缺失、失败或待复核时返回非零退出码 |
| `lloom preview live './controls.lloom#Button' --open` | 启动 Runner 提供的实时组件预览 |
| `lloom preview build --single-file --output gallery.html` | 生成离线画廊。退出码表示画廊是否生成成功，报告中的 `passed` 保留验收结果 |
| `lloom design pack --root ./design` | 生成可随设计包分发的 `lloom.catalog.json`，可用 `--output` 指定位置 |

用 `--props '{"label":"保存"}'` 覆盖设计参数，用 `--width`、`--height` 指定外框尺寸。需要机器读取报告时使用 `--json`。

原有 `preview dev`、`preview export`、`preview run`、`preview pack` 以及用 `--target` 或 `--evidence` 选定实现的验收命令仍可使用。安装、参数及 React、Vue、Swift 示例见[逐组件验收](https://github.com/longyi-0x0/lloom-preview/blob/main/docs/gallery/preview.md)。
