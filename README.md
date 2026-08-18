# dsh-quota-pill

[![npm version](https://img.shields.io/npm/v/dsh-quota-pill)](https://www.npmjs.com/package/dsh-quota-pill)
[![npm downloads](https://img.shields.io/npm/dm/dsh-quota-pill)](https://www.npmjs.com/package/dsh-quota-pill)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> DeepSeek Harness Web GUI 的余额（额度）折叠胶囊插件 —— **默认收起、可拖动、零配置**。
> 基于 [dsh-deepseek-quota](https://github.com/yingjunnan/dsh-deepseek-quota)（MIT）的分支增强版。

安装后，右下角会出现一个紧凑的小胶囊 `● ¥95.20`，**不再遮挡输入框**。点击展开完整额度卡片，拖动到任意位置，双击复位。

## 截图

**收起状态 —— 小胶囊（默认）**

![dsh-quota-pill 收起状态](https://raw.githubusercontent.com/SongYuanKun/dsh-quota-pill/main/docs/screenshot-collapsed.png)

**展开状态 —— 完整额度卡片**

![dsh-quota-pill 展开状态](https://raw.githubusercontent.com/SongYuanKun/dsh-quota-pill/main/docs/screenshot-expanded.png)

## 特性

### 🖱️ 交互

- 🟢 **默认收起**：只占一个紧凑胶囊（状态点 + 余额），不遮挡输入框/发送按钮；
- 📌 **可拖动**：按住胶囊或卡片拖到任意位置；距屏幕四边 <24px 自动贴边吸附；位置持久化到 localStorage；
- 🖱️ **双击复位**：双击胶囊/卡片回到默认右下角；
- 🔽 **箭头随状态变化**：收起时胶囊右侧 ▲（点击展开），展开时标题栏 ▼（点击收起）；
- 🎬 **展开/收起动画**：淡入 + 轻微上移过渡，无额外依赖；
- ⌨️ **Esc 收起**，带 `aria-expanded` 无障碍状态。

### 💰 额度信息

- **总余额 + 可用状态**：自动读取 Harness 已配置的 `DEEPSEEK_API_KEY`，每 60s 自动刷新，另有手动刷新按钮；
- 📉 **余额增减箭头**：每次刷新对比上次余额，显示 ▲/▼ 变化量（充值/消费一目了然）；
- **今日消费**：官方平台接口优先（配置 `DEEPSEEK_PLATFORM_TOKEN`），否则余额差值估算（`≈` 前缀）；含较上次刷新的增量；
- **当前对话费用**：按消息时刻官方价格表回放计价（含峰谷），每 5s 刷新；
- 🧮 **费用公式提示**：悬停 ⓘ 查看「输入/缓存命中/输出 tokens × 单价 = 小计」实时计算明细；提示方向随卡片位置自动翻转；
- 赠送/充值拆分、更新时间显示。

### ⛰️ 计费提示

- **峰谷标记**：DeepSeek 峰时（北京时间 9:00-12:00 / 14:00-18:00）显示橙色「峰」徽标，悬停查看时段说明；
- 🚨 **低余额警示**（零配置）：余额 <¥5 变橙、<¥1 变红，状态点呼吸脉冲动画。

### 🔒 安全与主题

- **本地安全**：API Key 只留在本机，浏览器只访问本地路由（`/api/deepseek-balance`、`/api/deepseek-session-cost`）；
- 🌗 跟随 `--dsw-*` 主题 token，自动适配亮/暗模式。

## 安装

需要 DSH CLI 与 [pnpm](https://pnpm.io/installation)。

```sh
dsh plugin --profile web add dsh-quota-pill
```

然后重启 `dsh web`（bundle 层在启动时读取），打开 http://127.0.0.1:3080 刷新页面即可看到右下角胶囊。

<details>
<summary>手动安装（不通过 dsh plugin）</summary>

将本包放入 `~/.dsh/profiles/web/node_modules`，并在 `~/.dsh/profiles/web/cordis.patch.yml` 追加：

```yaml
- insert:
    - id: quota-pill
      name: dsh-quota-pill
```
</details>

## 配置

**零配置**。插件自动复用 Harness 已配置的 `DEEPSEEK_API_KEY`（`~/.dsh/.credentials.yaml` 或 设置 → 模型）。

可选：配置 `DEEPSEEK_PLATFORM_TOKEN`（登录 platform.deepseek.com 后从 DevTools Console 执行 `JSON.parse(localStorage.getItem('userToken')).value` 获取），"今日已消费"将使用官方平台接口数据；未配置时用余额差值估算（显示 `≈` 前缀）。

## 与上游 dsh-deepseek-quota 的差异

| 功能 | 上游 | 本插件 |
| --- | --- | --- |
| 默认形态 | 完整卡片（右下角，遮挡输入区） | 小胶囊，点击展开 |
| 拖动 | 无 | ✅ 任意位置拖动 + 边缘吸附 + localStorage 持久化 |
| 双击复位 | 无 | ✅ 双击回到默认右下角 |
| 收起/展开箭头 | 无 | ✅ ▲（收起态）/ ▼（展开态） |
| 展开/收起动画 | 无 | ✅ 淡入 + 上移过渡 |
| 余额增减箭头 | 无 | ✅ 每次刷新对比上次余额 ▲/▼ |
| 峰谷标记 | 无 | ✅ 峰时橙色「峰」徽标 |
| 低余额警示 | 无 | ✅ <¥5 橙 / <¥1 红 + 呼吸点 |
| Esc 收起 | 无 | ✅ |
| 公式提示方向 | 固定向上 | ✅ 随卡片位置自动翻转 |

## FAQ

**Q: 胶囊拖动后消失了？** 可能被拖到屏幕边缘吸附（`left/top = 8px`）。双击胶囊即可复位；也可以清掉 `localStorage` 的 `dsh-quota-pill-pos` 键。

**Q: 余额显示「⚠」？** 说明未配置 `DEEPSEEK_API_KEY` 或接口请求失败。展开卡片查看具体错误信息；在 设置 → 模型 里配置 API Key。

**Q: 为什么「今日已消费」带 ≈？** 未配置 `DEEPSEEK_PLATFORM_TOKEN`，插件用余额差值估算当日消费，`≈` 表示估算值而非官方数据。

**Q: 独立窗口（PWA）里看不到胶囊？** DSH web 无 service worker，插件清单写死在首屏 HTML。在独立窗口硬刷新（Cmd+Shift+R）或关闭重开即可拉到最新清单。

**Q: 会影响 Harness 其他功能吗？** 不会。插件只注册 `shell.overlay` 槽位和两个本地 GET 路由，纯叠加式；卸载（`dsh plugin --profile web remove dsh-quota-pill`）即完全移除。

## 架构

```
浏览器（client.js）
  ├─ shell.overlay 槽位 → 胶囊/卡片 UI（折叠、拖动、动画、箭头）
  ├─ GET /api/deepseek-balance         → 余额 + 今日消费
  └─ GET /api/deepseek-session-cost    → 当前对话费用（会话日志回放计价）
本机 Host（index.js）
  ├─ credentials seam → DEEPSEEK_API_KEY（不出本机）
  ├─ api.deepseek.com /user/balance
  └─ platform.deepseek.com 用量接口（可选 DEEPSEEK_PLATFORM_TOKEN）
```



## 变更记录

### v0.2.3 (2026-08-18)

**修复：窗口缩放后胶囊位置异常（位置系统重构为视口相对百分比）**

- **定位改为 `position: fixed`**：原 `absolute` 相对滚动容器定位，窗口小于容器时胶囊被推到视口外（仅最大化可见）。
- **位置持久化从绝对像素改为视口百分比**（`{xPct, yPct}`，0~1）：窗口任意缩放，胶囊按比例跟随；旧版本像素数据自动迁移。
- **渲染时按实际元素尺寸重新 clamp**：右下角贴边后缩小窗口不再溢出（百分比锚定左上角，右/下边缘随视口收缩会溢出，现收敛回视口内）。
- **拖动过程统一百分比格式**：修复拖动中 `pos` 混入像素格式导致 `NaN`、胶囊跑飞的问题；渲染端增加防御分支。
- **新增 `resize` 监听**：窗口尺寸变化触发重渲染，位置实时跟随。
- **tip 方向判断改用百分比**（`yPct < 0.5`）。

## 开发

```sh
# 本地联调：装到 web profile
dsh plugin --profile web add "file:/path/to/dsh-quota-pill"

# 语法检查
node --check lib/client.js
node --check lib/index.js
```

- Host 半（`lib/index.js`）：注册 `GET /api/deepseek-balance` 与 `GET /api/deepseek-session-cost`，改动后需重启 `dsh web`；
- Client 半（`lib/client.js`）：折叠/拖动/箭头逻辑全在这里，改完刷新页面即生效。

## License

MIT。基于 [dsh-deepseek-quota](https://github.com/yingjunnan/dsh-deepseek-quota)（MIT, © 2026 yingjunnan）分叉，价格引擎移植自 [dsh-web-billing](https://github.com/bpc-oss/dsh-web-billing)（MIT）。