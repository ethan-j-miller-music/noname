# 通过数据接口操作玩家席位

这套接口把浏览器客户端当前玩家可见的局面和候选操作交给外部 agent。agent 自己决定动作，客户端沿原有 `ui.click` 交互处理器提交，由游戏引擎继续校验和结算。它没有替换内置 AI，也不调用模型。对手仍可使用内置 AI。

## 启动

需要仓库现有的 Node.js 和本地依赖；尚未安装依赖时在根目录执行 `pnpm install`。下列路径均相对于仓库根目录。

Windows 双击仓库根目录的 `start-agent.cmd`。也可在根目录执行 `pnpm agent:dev`。启动器同时运行游戏网页（8081）、联机大厅（8082）、文件服务（8089）和玩家接口（8091）。保持启动窗口开启，按 Ctrl+C 可停止这次启动的服务。

两个窗口都打开 `http://127.0.0.1:8081`，在「联机」中填入 `ws://127.0.0.1:8082`。房主选择模式、创建房间，agent 用独立浏览器配置文件加入，再按下节接入数据接口。如果已有联机大厅，使用 `pnpm agent:dev --no-lobby`。如果游戏网页和文件服务也已运行，可以只启动 `node packages/extension/agent-player/server.mjs`。

启动器的联机大厅和玩家接口监听 `127.0.0.1`。玩家接口默认允许来源 `http://127.0.0.1:8081`。可用 `AGENT_PORT` 和 `GAME_ORIGIN` 修改桥接配置。

连接令牌保存在忽略提交的 `output/agent-player/connection.json`，每次启动桥接服务都会更新。日志写入同目录下带时间戳的子目录。不要把连接令牌提交到 Git。

## 将接口连接到游戏页面

在浏览器打开 `http://127.0.0.1:8081`。首次进入时处理许可提示和更新说明；这些属于启动设置。首轮验证使用标准身份模式、两人、标准武将与标准牌，关闭自动确认和托管。

首次启动的 GPL 许可提示是 JavaScript `confirm()`。自动化导航或快照若超时，先检查是否有对话框；确认接受许可后，用 ego-browser 的 `page.acceptDialog()` 关闭，再等待游戏加载。更新说明是页面内控件，使用其「确定」按钮。游戏已在音频播放调用处处理拒绝；旧版本若反复弹出自动播放错误，可在导航前通过 CDP `Page.addScriptToEvaluateOnNewDocument` 临时包装 `HTMLMediaElement.prototype.play`，仅处理 `NotAllowedError`，并保留其他错误供诊断。

浏览器自动化工具应先在 Node 侧读取连接配置，再执行以下页面脚本。`ROOT` 是当前仓库根目录的绝对路径，使用正斜杠；由工具动态解析，不能固定为开发者的机器路径。

```js
// Node 侧；将 connection 与 root 作为一个参数传给页面 evaluate。
const connection = JSON.parse(await fs.readFile(path.join(root, "output/agent-player/connection.json"), "utf8"));

// 页面侧；游戏完成加载、出现选将或其他等待选择后执行。
async ({ root, connection }) => {
    const module = await import(`/@fs/${root.replaceAll("\\", "/")}/packages/extension/agent-player/src/index.js`);
    return module.connect(connection);
}
```

这里使用 Vite 的开发模块加载能力，当前交付是开发环境中的扩展源码，尚未打包为游戏扩展管理器中的可安装 ZIP。只需连接一次；页面刷新后重新连接。停止连接可调用 `globalThis.nonameAgentPlayer.disconnect()`。断开不会自动交给 AI。

已有页面中的启动设置可通过游戏选项完成。不要为设置测试局清空整个浏览器资料。第一次实际验证保存了修改前配置到 `output/agent-player/config-before.json`。

## 命令行操作

```sh
node packages/extension/agent-player/client.mjs state
node packages/extension/agent-player/client.mjs brief
node packages/extension/agent-player/client.mjs play n10 n2
node packages/extension/agent-player/client.mjs control 结束回合
```

这里的 `n10`、`n2` 仅为例子，实际 ID 必须从当次局面读取。`state` 包含自己的手牌和规则说明、其他玩家的公开状态、当前提示与动态候选操作；`brief` 省略重复说明。对手手牌只提供数量，不提供牌名。

`play CARD_ID [PLAYER_ID]` 依次选择指定牌、指定目标（如果提供），并在同一选择事件出现确定按钮时确认。复杂技能使用 `control SKILL_NAME`、`select card:ID`、`select target:ID`、`select button:ID` 分步操作，最后 `control ok`。

`recast CARD_ID` 走游戏原生重铸流程。也可在未选牌的出牌阶段先执行 `control _recasting`（重铸），再选牌和确认。普通选牌会进入用牌流程，此时重铸技能入口会收起；先取消选牌，再进入重铸。

`play` 和 `recast` 返回 `{status, receipts, state, reason?}`。`submitted` 表示已提交确认，或原选择事件已经推进（例如自动确认）；以随附局面确认结算进度。`needs_choice` 表示已有成功提交的步骤，还需要按 `state.choice` 继续选择。两种状态都正常退出，`receipts` 保留成功步骤的回执。若局面仍为 `running`，继续读取即可。

## HTTP 协议

所有请求带 `Authorization: Bearer TOKEN`。POST 使用 JSON。

| 请求 | 用途 |
| --- | --- |
| `GET /state` | 返回 `{connected,state}`；断开或超时不可视为有效的新局面 |
| `POST /act` | 提交 `{revision,action}`，返回 `{id}` |
| `GET /receipt/ID` | 返回 `{pending:true}` 或 `{id,ok,error?}` |
| `POST /exchange` | 浏览器连接专用：上传可见局面、提交回执并领取操作 |

`state.status` 为 `running`、`choice` 或 `over`。每当局面或选择变化，`revision` 更新；旧版本提交被拒绝。交付版 revision 是包含连接 UUID 的不透明字符串，原样传回，不要转成数字；重新连接也不会复用旧版本。`choice.id` 区分内容相同的不同选择事件，候选 action ID 在当前选择中才有效。每次只允许一条待执行指令；浏览器按指令 ID 去重。回执表示处理器已执行，不代表整张牌已经结算完成。

结算后 `outcome.win` 是当前席位的胜负，`true` 表示胜，`false` 表示负。联机客机使用房主传来的本席位结果。引擎没有提供布尔胜负时，`win` 为 `null`。

客户端断开后没有自动重试对局或 AI 接管；不要在指令执行状态未知时重复提交。局面中的 `auto` 应始终为 `false`。

## 已验证范围和交接

2026-11-21 实际完成一局两人标准身份局：agent 操作主公曹操，内置 AI 操作反贼吕蒙；第 6 轮曹操以 1 血获胜。全部 65 条操作收到成功回执，过程中托管始终关闭。记录见 `docs/agent-player-evidence/first-game-summary.json` 与 `first-game.jsonl`。

单机对局覆盖了选将、装备、乐不思蜀、普通杀、无中生有、决斗与响应、借刀杀人双目标、奸雄确认、丈八蛇矛多牌转化，以及原生胜负结算。

2026-11-22 完成了两人身份联机对局：真人在 Firefox 开房，agent 在另一个浏览器加入并控制魔曹操，20 条数据接口操作全部收到成功回执。联机客机当时只能读取结束状态，现已补上本席位胜负回调。其他联机模式和复杂自定义对话框仍待验证。

这次对局由 Codex 根据接口输出逐次作出决策，命令行客户端只负责执行；没有额外编写规则策略代替 agent，也没有调用内置 AI 控制自己的席位。原始记录来自接口初版，当时动画等待也可能标为无候选的 `choice`，revision 是数字；交付版将这类状态标为 `running`，并为选择增加事件 ID 和连接版本隔离。

其他 agent 可直接阅读 `packages/extension/agent-player/skill/SKILL.md`。若希望自动发现技能，可把该文件所在目录安装到对应 agent 的技能目录；不需要为本功能修改全局偏好。交接时提供仓库位置、上述启动命令和技能文件即可。接口与具体模型服务解耦，其他 agent 也可直接调用 HTTP 协议。
