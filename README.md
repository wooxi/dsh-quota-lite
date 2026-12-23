# dsh-quota-lite

极简 DeepSeek Harness（DSH）额度查询插件：通过 `sidebar.footer.action` 挂在侧栏底部，配合 `dsh-claude-style` 皮肤时直接原生嵌入头像弹层内部（与 `dsh-cost-meter` 同一套机制，不耦合皮肤版本）。零运行时依赖、零计费/价格表设置。

## 功能

- **DeepSeek**：实时账户余额（蓝色徽标 + 悬停查看充值/赠送明细），整张卡片可点击直达官方充值/用量页（`↗`，默认 `https://platform.deepseek.com/usage`，可在设置中修改）。
- **OpenCode Go**：`5h / 周 / 月` 进度条与重置倒计时。
- **Google Antigravity (AGY)**：自动读取 `~/.dsh/agy-accounts/pool.json` 发现多账号并调用官方未修改的 `agy --output-format json --print /usage`；按 `Gemini`（蓝色）/ `Claude`（暖陶土色）分族显示 `周` / `5h` 进度条、剩余百分比与短倒计时，活跃账号带小绿点并自动显示 `PRO` 标签。
- **轻量设置弹窗**：点击卡片右上角 `⚙` 直接弹出居中设置窗口（开关各来源、自动刷新间隔、低额提醒阈值、`PRO` 标签与倒计时显隐、DeepSeek 跳转地址）。
- **原生鉴权**：通过 `ctx.connection.fetch.register` 注册 `/api/dsh/quota-lite`，复用 DSH 登录态，支持局域网与反代域名；凭据只读复用 DSH 凭据库 / 环境变量，不额外落盘密钥。

## 安装

```bash
dsh plugin --profile web add github:wooxi/dsh-quota-lite
```

## 本地配置

常规设置保存在 `~/.dsh/quota-lite.json`（权限 `0600`，不含密钥）。

- **DeepSeek**：读取 `DEEPSEEK_API_KEY`（DSH 凭据库或环境变量）。
- **OpenCode Go**：读取 `OPENCODE_GO_API_KEY`（或 `OPENCODE_API_KEY`）。
- **AGY**：自动探测 `AGY_CLI_BIN`、`PATH`、`~/.local/bin/agy` 等位置并按 `~/.dsh/agy-accounts/pool.json` 遍历账号（隔离账号自动剥离 `DBUS`/`XDG_*` 避免串号）。

## 兼容与协议

- DSH `>=0.3.0-0 <0.4.0-0`
- Node.js `>=22`
- MIT License
