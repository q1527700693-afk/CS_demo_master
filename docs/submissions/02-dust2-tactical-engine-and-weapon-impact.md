# AI 训练与优化（二）：Dust2 战术引擎与武器/经济亮点

## 基本信息

```text
姓名：待填
功能名称：Dust2 战术引擎 / AI 战术分析与武器经济亮点
交付版本：Dust2 engine v0.1 + rules-1.2.0
日期：2026-12-04
```

## 改进内容

### 原来有什么问题

原来的 AI 复盘主要回答：

```text
击杀多少
ADR 多少
发生了什么事件
```

它不能回答：

- 我们这回合想打 A 还是 B，实际有没有执行；
- 对手 CT 前几回合怎么站位，A/B 哪边更弱；
- 对手从反向包点转点快不快，反向包点有没有被放空；
- 应该建议打 A 还是 B，风险是什么；
- 输了是因为经济、首死、缺道具，还是没按计划执行；
- 赢了是谁打开的局面；
- 哪个玩家用 R8、沙鹰、双枪、SMG、霰弹枪打出了低成本高影响。

原来的武器亮点还会按单次武器事件拆卡，而不是按玩家聚合。

### 这次改了什么

1. 新增 Dust2 知识库：
   - 19 个区域；
   - 8 个逻辑出生位；
   - 10 个道具意图；
   - 6 个战术模板；
   - 来源、叫法、校验记录和打点建议设计。

2. 新增确定性战术引擎：
   - 识别 A 大快打、B 洞 rush、A 小夹 A、中路默认/假打转点；
   - 识别 CT 常规默认、CT A 大前压；
   - 根据包点、出生位、道具、首接触和回合经济区分战术；
   - 不用“上一把打了这里”这种未来信息做当前回合建议。

3. 新增 CT 防守画像：
   - 初始 A/B/Mid 站位；
   - hold rate；
   - 转点人数、转点时间、转点速度；
   - 反向包点是否放空；
   - 首死是否被换；
   - 样本数和置信度。

4. 新增打点建议和赛后复盘：
   - 使用双方经济、出生位、道具、历史 A/B 尝试和 CT 画像；
   - 输出 `primary_site` / `secondary_site` / tactic / score / reasons / risks；
   - 每回合输出实际包点、是否按计划、首杀、首死、失败原因、胜利贡献和下一步建议；
   - 经济标签显示为手枪局、经济局、强起/半起、长枪局；
   - 出生位显示为“A 大第一身位”等人类可读标签。

5. 新增武器/经济亮点：
   - 按玩家聚合，不按单次武器事件拆卡；
   - 关注 R8、沙鹰、双枪、SMG、霰弹枪；
   - 关注 eco/force/pistol 首杀、多杀和 timing 击杀；
   - 输出 `weapon_highlights`、`player_weapon_impact`、`weapon_transitions`；
   - 普通 AK/M4/AWP 只做简短上下文，不夸大。

6. 新增前端“战术分析”Tab 和后端 additive API：
   - `GET /api/v1/demo-analyses/:id/teams`
   - `GET /api/v1/demo-analyses/:id/dust2-summary`
   - 原有报告、证据、AI 和前端数据契约保持不变。

7. AI 只做叙事，不负责发明战术事实：
   - 规则引擎先生成 evidence-backed facts；
   - AI prompt要求引用 evidence_ids；
   - 样本不足时写“样本较少”；
   - 不把启发式 site score 说成胜率概率；
   - 不把采样到的武器变化说成确定换枪历史。

### 改完是什么样

选择自家队伍后，战术分析页可以展示：

```text
对手 CT 防守画像
A/B 初始站位与 hold rate
转点速度、反向包点是否放空
每回合推荐打点与推荐战术
推荐风险：经济、短枪、出生位、道具
实际执行 vs 推荐计划
首杀/首死/回合胜负原因
低成本高影响玩家卡片
```

一个武器亮点从：

```text
R8 1杀
双枪 1杀
MAC-10 1杀
```

变成按人聚合：

```text
豆腐干号 · 低成本 / 高影响
MAC-10 2 杀
MP9 2 杀
PP-Bizon 1 杀
Dual Berettas 1 杀
Tec-9 1 杀
共 7 杀，2 首杀，2 个多杀回合
```

## 提交材料

### Issue 链接

```text
待创建 GitHub Issue 后填写
```

### Commit 链接

- 知识库：
  `https://github.com/q1527700693-afk/CS_demo_master/commit/f735408`
- 初始规则引擎：
  `https://github.com/q1527700693-afk/CS_demo_master/commit/388eefd`
- 真实 Demo 校准：
  `https://github.com/q1527700693-afk/CS_demo_master/commit/30c101a`
- CT 防守画像与打点建议：
  `https://github.com/q1527700693-afk/CS_demo_master/commit/2337b7c`
- 武器/经济亮点：
  `https://github.com/q1527700693-afk/CS_demo_master/commit/8cade19`
- API/UI 展示：
  `https://github.com/q1527700693-afk/CS_demo_master/commit/1771350`
- 中文标签、转点语义和回合复盘：
  `https://github.com/q1527700693-afk/CS_demo_master/commit/8f888e3`
- 按玩家聚合：
  `https://github.com/q1527700693-afk/CS_demo_master/commit/0801996`

### 功能截图

改前没有保留可用的旧页面截图；按交付模板“没有改前截图可只交改后截图”的规则，提交改后真实页面截图。

![改后：Dust2 战术分析 Tab](assets/dust2-after.png)

完整页面截图：

![改后完整页面](assets/dust2-after-full.png)

截图里可以看到：

- 选择自家队伍 TEAM A（包含 cj9y）；
- 对手 CT 防守画像；
- 初始 A/B 站位、hold rate、转点观察和反向包点放空；
- 后续每回合打点建议、赛后复盘和武器/经济亮点。

### 本人开发照片

![本人开发照片 2](assets/development-photo-2.jpg)

## 进度

```text
已完成：Dust2 知识库、规则引擎、按 5 个真实 Demo 校准、
CT 防守画像、打点建议、回合复盘、武器/经济亮点、API 和前端 Tab
花了：待填
还需要：GitHub Issue、commit 推送
遇到的困难：
- Dust2 区域多边形和出生位半径需要真实 Demo 校准；
- CS2 Demo 中没有稳定的同名战术标记，必须靠区域、出生位、道具、
  首接触、包点和经济组合推断；
- 武器变化来自采样，不是精确的 pickup/drop 事件；
- site score 是启发式分数，不是训练出来的胜率。
接下来做什么：
- 继续用更多真实 Dust2 Demo 校准战术模板和区域；
- 补更多低样本/换边/假打/回防案例；
- 在真实页面截图并填入 Issue。
```
