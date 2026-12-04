# AI 训练与优化（一）：复盘证据校验、闪光上下文与 tick 对齐

## 基本信息

```text
姓名：待填
功能名称：AI 复盘证据校验 / 闪光上下文 / tick 对齐
交付版本：demo-rules-1.2.1
日期：2026-12-04
```

## 改进内容

### 原来有什么问题

原来的 AI 复盘会把规则引擎提取的 `finding` 直接交给模型，存在三个过度解读风险：

1. AI 可能只引用一条 `blind_0038`，却没有同时查到这颗闪的投掷者、受害者、tick 和 duration。
2. 看到 `self_flash = 0.91s` 就容易写成“闪光使用有问题”，但自闪只能说明玩家被自己的闪光影响，不能单独证明这是坏操作。
3. 死亡时换弹/持道具的截图可能和死亡 tick 有采样延迟。如果不检查 `sampled_tick`，容易把采样瞬间误判成死亡瞬间的真实状态。

此外，`0.1s` 这类微白记录不应该触发训练建议，但仍应保留在原始证据中供查询。

### 这次改了什么

1. 新增同一颗闪的 blind 分组：
   - 同一 round、同一 attacker、tick 相近的 blind 记录归为一组；
   - finding 的 `evidence_ids` 包含该组所有 blind；
   - observation 同时列出敌人、队友、自己被致盲的 duration。

2. 把自闪从“直接判错”改成“需要回看的上下文”：
   - 同一颗闪同时致盲敌人时，明确提示不能仅凭自闪判定坏操作；
   - 只有自闪、没有敌人致盲时，也要求结合投掷位置、背闪和队友沟通；
   - AI prompt 增加同样的硬约束。

3. 增加有效闪光门槛：
   - `duration >= 0.5s` 才进入 `self_flash` / `team_flash` finding；
   - 更短的微白仍保留在原始 evidence 中，不能生成训练结论。

4. 增加死亡快照 tick 检查：
   - 比较死亡 `tick` 和 `sampled_tick`；
   - 相差超过 8 ticks 时写入数据质量警告；
   - AI 不能直接根据该快照归因“换弹/持道具一定是失误”。

5. 补充测试：
   - 同颗闪的多个 blind 会出现在同一个 finding 的 evidence_ids；
   - `micro_policy` 等微白不会进入 finding；
   - AI prompt 包含自闪和 tick 限制；
   - 兼容性测试保持通过。

### 改完是什么样

现在一条自闪建议会从：

```text
自身被自己的闪光影响 0.91 秒，闪光使用有问题。
```

变成类似：

```text
自身被自己的闪光影响 0.91 秒。
同颗闪记录：
敌人 无记录
队友 Fixture Mate 2.0 秒
自身 1.5 秒
没有记录到敌人被致盲，仍需结合投掷位置、时机和队友沟通判断。
```

当同一颗闪也致盲敌人时，输出会明确写：

```text
同一颗闪也致盲了敌人，不能仅凭自闪/队友闪时长判定坏操作。
```

## 提交材料

### Issue 链接

```text
待创建 GitHub Issue 后填写
```

### Commit 链接

- 闪光分组和并发认领修复：
  `https://github.com/q1527700693-afk/CS_demo_master/commit/866eac0`
- 微白排除修复：
  `https://github.com/q1527700693-afk/CS_demo_master/commit/39e11fb`

> 注意：`39e11fb` 需要先 push 到 GitHub，链接才会生效。

### 功能截图

改前没有保留可用的旧页面截图；按交付模板“没有改前截图可只交改后截图”的规则，提交改后真实报告截图。

截图来源：`http://120.27.206.217/` 的线上真实分析报告，2026-12-04。

![改后：同一颗闪的上下文与全部证据](assets/ai-evidence-after.png)

截图里可以看到：

- 同一颗闪同时致盲敌人、队友和自身；
- 每条 duration 都列出来；
- 明确提示不能仅凭自闪判断坏操作；
- 复盘的 evidence IDs 现在是同一颗闪的整组记录，而不是单条 `blind_*`。

可核对的文本：

```text
before:
evidence_ids = ["blind_0038"]
observation = "被自己的闪光影响 0.91 秒"

after:
evidence_ids = ["blind_0038", "blind_0039", ...]
observation = "敌人/队友/自身 duration + 同一颗闪上下文 + 不要过度解读"
```

### 本人开发照片

![本人开发照片 1](assets/development-photo-1.jpg)

## 进度

```text
已完成：规则实现、AI prompt 约束、相关后端测试
花了：待填
还需要：GitHub Issue、commit 推送
遇到的困难：
- CS2 Demo 的 blind 记录没有稳定的 flash entity_id，同一颗闪只能先用
  round + attacker + tick 窗口做启发式聚合。
- 死亡快照是采样数据，tick 对齐和延迟只能先警告，不能假设完美同步。
接下来做什么：
- 把真实 AI 前后报告截图补进 Issue；
- 继续评估是否需要 parser 提供 flash/grenade entity_id；
- 在生产环境重新生成一份旧报告，确认新规则生效。
```
