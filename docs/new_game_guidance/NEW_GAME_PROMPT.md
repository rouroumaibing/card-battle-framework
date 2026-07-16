# 新游戏生成 Prompt 模板（NEW_GAME_PROMPT）

> 填空模板：填完参数后整段复制给 AI，即可在已就绪的 card-battle-framework 骨架上生成一个新游戏包。

---

## 1. 使用说明

```
1. 把下方「参数填空区」的 <...> 占位符全部替换为你的游戏参数
2. 把「可复制提示词」段整段复制，交给 AI（如 Claude/GPT）
3. AI 会生成 card-games/<game_id>/ 下的全部文件
4. 按 DEVELOPMENT_GUIDE.md Step 12 验证
```

---

## 2. 参数填空区

### 2.1 游戏标识

| 参数 | 说明 | 示例 |
|------|------|------|
| `<game_id>` | 游戏目录名 / meta.id / store 命名空间（英文小写、无空格） | `crimsonfront` |
| `<game_name>` | 中文显示名 | `赤焦前线` |
| `<game_title>` | 浏览器标题 / 主页 logo | `赤焦前线` |
| `<game_version>` | 版本号 | `v0.1.0` |

### 2.2 世界观

| 参数 | 说明 |
|------|------|
| `<world_description>` | 世界观简述（1-3 句，供 AI 理解卡牌风格与阵营定位） |

### 2.3 阵营

| 参数 | 说明 | 示例 |
|------|------|------|
| `<faction_1_name>` | 阵营 1 显示名 | `同盟军` |
| `<faction_1_id>` | 阵营 1 id（英文小写） | `coalition` |
| `<faction_1_color>` | 阵营 1 主题色（hex） | `#3b82f6` |
| `<faction_2_name>` | 阵营 2 显示名 | `灵能族` |
| `<faction_2_id>` | 阵营 2 id | `psion` |
| `<faction_2_color>` | 阵营 2 主题色 | `#a855f7` |
| ... | 可继续加阵营 | |
| `<faction_N_name>` | 阵营 N 显示名 | `帝国军` |
| `<faction_N_id>` | 阵营 N id | `empire` |
| `<faction_N_color>` | 阵营 N 主题色 | `#7A5ABB` |

> 注：`neutral`（中立）阵营为框架约定，无需在此填——中立色默认 `#8A8A8A`。

### 2.4 卡池

| 参数 | 说明 | 示例 |
|------|------|------|
| `<card_count>` | 卡池总卡数 | `18` |
| `<card_definitions>` | 卡定义概要（每卡一行：id / name / faction / type / cost / attack? / health? / keywords? / text?） | 见下 |

卡定义概要格式（每卡一行）：

```
<card_id_1> | <卡名1> | <faction_id> | minion | cost=2 atk=2 hp=2 | keywords= | <描述>
<card_id_2> | <卡名2> | <faction_id> | spell  | cost=1          | keywords= | <描述>
<card_id_3> | <卡名3> | <faction_id> | building| cost=3 hp=4     | keywords= | <描述>
...
```

### 2.5 规则 flags

| 参数 | 说明 | 示例 |
|------|------|------|
| `<base_health>` | 双方基地初始血量 | `20` |
| `<max_power>` | 法力上限 | `10` |
| `<max_turns>` | 最大回合数（超时判平） | `50` |
| `<start_hand>` | 初始手牌数 | `3` |
| `<start_power>` | 初始法力（MAIN 阶段引擎会置 1） | `0` |
| `<attack_rule>` | 攻击规则：`clear-board`（清场后可攻基地）或 `taunt`（有嘲讽不可直击） | `taunt` |
| `<death_timing>` | 死亡结算时机：`attack-only` 或 `after-every-command` | `after-every-command` |
| `<has_rarity>` | 是否有稀有度：`true` / `false` | `false` |

### 2.6 主题 token

| 参数 | 说明 | 示例 |
|------|------|------|
| `<bg_0>` | 最底层背景色 | `#0a0813` |
| `<bg_1>` | 次层背景色 | `#161227` |
| `<text_0>` | 主文字色 | `#f2ecff` |
| `<text_1>` | 次文字色 | `#9585b3` |
| `<accent>` | 强调色 | `#c084fc` |
| `<accent_contrast>` | 强调色对比色（按钮文字） | `#0a0813` |
| `<accent_2>` | 次强调色（可选） | `#ffcf4d` |
| `<glow>` | 辉光色（可选） | `#c084fcaa` |
| `<danger>` | 危险色 | `#ff5a6e` |
| `<ok>` | 成功色 | `#46d68a` |
| `<neutral>` | 中性色 | `#6f6690` |

### 2.7 FX 方式

| 参数 | 说明 |
|------|------|
| `<fx_mode>` | `procedural`（程序化粒子/音效）或 `video`（加密视频覆盖） |

---

## 3. 可复制提示词

> 填完上方参数后，整段复制以下代码块交给 AI。

```
在已就绪的 card-battle-framework 框架骨架之上，生成 <game_id> 游戏包。

前置：framework/ 骨架已按 docs/prompts/FRAMEWORK_DESIGN_PROMPT.md 就绪。
约束：只动 card-games/<game_id>/，framework/ 一行不改。

产出文件清单：
  card-games/<game_id>/config/{meta.js, cards.js, effects.js, rules.js, index.js, theme.mjs, presetDecks.mjs, battleFx.mjs}
  card-games/<game_id>/run.js
  card-games/<game_id>/web/index.html

接口契约：遵 docs/prompts/FRAMEWORK_DESIGN_PROMPT.md §3/§4/§5/§7，本包只填 <game_id> 值。

游戏设定：
  名称=<game_title>；世界观=<world_description>
  阵营=<faction_1_name>(<faction_1_id>,<faction_1_color>) <faction_2_name>(<faction_2_id>,<faction_2_color>) ... <faction_N_name>(<faction_N_id>,<faction_N_color>)
  卡数=<card_count>
  卡定义概要：
<card_definitions>
  规则：base_health=<base_health> max_power=<max_power> max_turns=<max_turns> start_hand=<start_hand> start_power=<start_power> attack_rule=<attack_rule> death_timing=<death_timing> has_rarity=<has_rarity>
  主题：bg=<bg_0>/<bg_1> text=<text_0>/<text_1> accent=<accent> accent_contrast=<accent_contrast> accent_2=<accent_2> glow=<glow> danger=<danger> ok=<ok> neutral=<neutral>
  FX=<fx_mode>

要求：
  1. meta.js (CJS) 导出 { id:'<game_id>', name:'<game_name>', productName, theme:{factionColors:{...}} }
  2. cards.js (CJS) 导出 { allCards, getCardById, getCardsByFaction, buildDeckFromCardIds, validateDeck }；每卡必填 id/name/faction/type/cost，minion 加 attack/health，building 加 health
  3. effects.js (CJS) 导出 { registerAllEffects(registry) }；仅用 6 个活触发器：battlecry/onPlay/onBuild/deathrattle/onTurnStart/onTurnEnd；触发器函数签名 (state,self,context)=>state
  4. rules.js (CJS) 导出 { flags:{...}, hooks:{...} }；flags 键 ∈ {baseHealth,maxPower,maxTurns,startHand,startPower,attackRule,deathTiming,hasRarity}；hooks 键 ∈ {getEffectiveCost,filterAttackTargets,canAttackTarget,onCreatePlayer,afterCommand}
  5. index.js (CJS) 聚合 require meta/cards/effects/rules，导出 { meta, cards, rules, registerEffects }
  6. theme.mjs (ESM) export default { meta, tokens(全量9), fonts, factions, tabs, home, gallery, deck, settings, profile, battle, match }
  7. presetDecks.mjs (ESM) export default [ { id, name, shortName, cardIds:[...] } ]；cardIds 须满足 validateDeck 约束
  8. battleFx.mjs (ESM) 导出 createBattleFx(services) => { playAttack, playSpell, sfxFor }；services={particles,sound,getState,getRects,reducedMotion}
  9. run.js (CJS) CLI 冒烟：loadGamePack('<game_id>') → createGame → 双方空 MULLIGAN → while(winner===null) runAITurn 对轰；exit 0=分出胜负，exit 1=guard 耗尽
  10. web/index.html 不写 <title>；import theme/cards.data/presetDecks + bootShell + dist/{meta,rules,effects,cards} + battleFx；bootShell(theme, cards, presets, runtime)
  11. package.json scripts 追加 3 条（构建脚本本身不用改，已自动发现 + CLI 参数过滤）：
      "<game_id>": "node card-games/<game_id>/run.js"
      "build:esm:<game_id>": "node tooling/build/convert-to-esm.mjs <game_id>"
      "gen:cards:<game_id>": "node tooling/build/gen-card-data.mjs <game_id>"

请生成上述全部文件。
```

---

## 删除游戏

参见 `DEVELOPMENT_GUIDE.md` §6「删除/清理游戏」章节（已简化：共享 UI 测试通过 `discoverGames()` 自动发现游戏，删除游戏后无需手改共享测试）。

---

## 4. 框架契约引用

以下章节指针指向 `docs/prompts/FRAMEWORK_DESIGN_PROMPT.md`，给一句话摘要：

| 章节 | 摘要 |
|------|------|
| **§3 配置装载 + game-pack 契约** | game-pack 的 CJS 接口 shape（meta/cards/effects/rules/index）、schema 白名单校验、三层扩展性模型、仅 6 个触发器被引擎调度 |
| **§4 UI 外壳 + 主题** | 外壳八件套职责、边界铁律（3 条 grep）、theme 描述符 shape（tokens/fonts/factions/tabs/home/gallery/deck/settings/profile/battle/match）、boot 序列、store 工厂 API |
| **§5 对战屏 + 引擎桥 + FX** | EngineBridge 门面、BattleScreen FSM 六态、presenter 注入契约 `createBattleFx(services) → {playAttack, playSpell, sfxFor}`、`getRects` / `computeResolutionFacts` 富化契约 |
| **§7 游戏入口接线** | `run.js` CLI 冒烟 exit 契约、`index.html` 唯一耦合点结构、两份卡牌来源（纯数据 `cards.data.mjs` vs 带方法 `dist/cards.mjs`）别喂反 |
