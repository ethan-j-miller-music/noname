# 第一阶段验证记录

验证日期：2026-11-21，Asia/Shanghai。基线：`4175c09e2`，分支：`codex/agent-player-api`。

- 实际对局：两人标准身份局正常结束，曹操第 6 轮获胜，剩余 1 血。65 条数据接口操作全部成功，150 份局面快照，无托管。原始日志和 SHA-256 在同目录归档。
- 交付版运行检查：重新连接后读取到带连接 UUID 的 revision 和选择事件 ID；通过数据接口选择、取消选择武将候选；旧 revision 提交被拒绝。原始完整对局未使用这些交付后增加的版本字段，不能把这两组证据混为同一次对局。
- 一键启动：实际启动 8081 游戏服务、8089 文件服务、8091 数据桥接；健康检查返回预期状态。无令牌请求返回 401，非允许来源返回 403。
- `pnpm lint`：通过；随后修改的工具代码再次执行定向 ESLint，通过。
- 本次 JavaScript/MJS 和 package.json 的 Prettier 检查：通过。未对文档执行格式检查。
- `pnpm build`：通过。工具包为直接运行的 JavaScript，自己的 build 入口执行语法检查，不生成游戏扩展 ZIP。
- `pnpm -F noname build:types`：失败，退出码 2。错误出现在未修改的核心代码，包括 `noname/ai/basic.js` 缺少 `Button`、`Card`、`Player` 类型，以及 `noname/util/utils.ts` 中的 TS1338。本次没有修改核心引擎或扩大范围修复这些错误。
- 技能检查器已尝试运行，但当前 Python 缺少 PyYAML，无法执行官方 quick_validate。未为此安装系统包；技能名称、前置元数据、描述、代码块和说明结构已人工检查。

完整构建与 lint 输出保存在本机忽略提交的 `output/agent-player/`。首次对局的 `first-game.jsonl` 不包含连接令牌。结束后恢复了启动前被修改的浏览器游戏配置，并关闭了本次创建的浏览器任务空间。
