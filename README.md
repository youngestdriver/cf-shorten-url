# cf-shorten-url

基于 **Cloudflare Workers (ES Modules) + KV** 的现代化轻量短链服务，内置鉴权与自托管管理面板，并**完全兼容**传统 `Url-Shorten-Worker` 的 KV 数据结构（`<key>` 与 `<key>-count`）及 `POST` JSON 接口。

## 主要改进

- **安全性加固**：
  - 管理接口（`add` / `del` / `qry` / `qryall`）默认**Fail-Closed**，必须配置 `API_TOKEN`（支持 `Authorization: Bearer`、`X-API-Key` 或请求体 `token`），使用恒定时间哈希比对。
  - 移除第三方 GitHub Pages 外链抓取，首页管理台与 404 / 跳转确认页均内置在 Worker 内，零外部 CDN 依赖。
  - 严格校验 `http://` / `https://` 目标 URL，拦截自循环短链、保留路径及未转义 HTML/JSON 注入。
- **稳定性与 Bug 修复**：
  - 迁移为现代 ES Modules 架构，支持 `wrangler.toml`、GitHub 自动部署及本地 `node:test` 单测。
  - 访问计数通过 `ctx.waitUntil()` 异步写入并内置异常隔离，不会拖慢 302 跳转，也不会因 KV 每日写配额耗尽而中断跳转。
  - `HEAD` 探测请求不触发访问计数与阅后即焚删除。
  - 修复随机码碰撞递归漏 `return`、缺失 `key` 时误生成 `"undefined"`、`?a=1?b=2` 参数拼接错误以及 `qryall` 1000 条分页截断问题。

---

## 快速部署

### 1. 绑定 KV 命名空间

编辑 [`wrangler.toml`](wrangler.toml)，将 `REPLACE_WITH_YOUR_KV_NAMESPACE_ID` 替换为你现有的或新建的 Cloudflare KV Namespace ID（`binding` 保持为 `LINKS`）：

```toml
[[kv_namespaces]]
binding = "LINKS"
id = "your-kv-namespace-id"
```

> **从旧版平滑迁移**：直接复用原有的 `LINKS` KV 命名空间即可，历史短链与 `-count` 访问计数无需任何数据迁移。

### 2. 配置 API 密钥并部署

```bash
# 设置管理接口鉴权 Token（切勿明文写入 wrangler.toml）
npx wrangler secret put API_TOKEN

# 部署到 Cloudflare Workers
npx wrangler deploy
```

如果使用 **Cloudflare Workers GitHub 集成自动部署**（公开仓库推荐方式，不在仓库提交真实 KV ID）：
1. 在 Cloudflare Dashboard -> Workers & Pages 中将 Worker（默认名称 `url`）关联本仓库 `main` 分支。
2. 在 **Build configuration** 中配置：
   - **Build command**：`npm run cf:prepare`
   - **Deploy command**：`npx wrangler deploy`（保持默认）
   - **Build variables**：添加 `LINKS_KV_ID`，值为 KV 命名空间的 **32 位十六进制 ID**（可在 Cloudflare Dashboard -> Storage & Databases -> Workers KV 中复制，注意不是显示名称）。
3. 在 Worker 的 **Settings -> Variables and Secrets** 中添加 Secret `API_TOKEN`。

---

## 环境变量说明

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `API_TOKEN` (Secret) | 无 | **必填**。管理 API 鉴权密钥；未设置时管理接口返回 `503` |
| `ALLOW_UNAUTHENTICATED` | `"false"` | 仅限内网/调试，设为 `"true"` 可允许无密钥访问管理接口 |
| `CUSTOM_LINK` | `"true"` | 是否允许自定义短码 |
| `OVERWRITE_KV` | `"false"` | 默认是否允许覆盖已存在的短码（未开启时也可在请求体传 `overwrite: true`） |
| `UNIQUE_LINK` | `"false"` | 开启后相同长链接自动去重并复用已有随机短码 |
| `VISIT_COUNT` | `"true"` | 是否统计访问次数（保存在 `<key>-count`） |
| `SNAPCHAT_MODE` | `"false"` | 阅后即焚模式（首次 `GET` 访问后自动删除短链） |
| `RESULT_PAGE` | `"false"` | 设为 `"true"` 时先展示中间确认页而非直接重定向 |
| `LOAD_KV` | `"true"` | 是否启用 `qryall` 列表接口及首页短链列表 |
| `RANDOM_KEY_LENGTH` | `"6"` | 自动生成短码的长度（范围 `4` ~ `32`） |
| `REDIRECT_STATUS` | `"302"` | 重定向状态码（支持 `301`、`302`、`307`、`308`） |
| `CORS` | `"true"` | 是否启用 CORS 响应头 |
| `CORS_ORIGIN` | `"*"` | `Access-Control-Allow-Origin` 值 |

---

## API 参考

管理接口接受 `POST /` 或 `POST /api`，请求头需携带：

```http
Authorization: Bearer <API_TOKEN>
Content-Type: application/json
```

### 创建短链（`add`）

```bash
curl -X POST https://your-domain.example/api \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"cmd":"add","url":"https://example.com/long","key":"demo"}'
```

### 查询单条短链（`qry`）

```bash
curl -X POST https://your-domain.example/api \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"cmd":"qry","key":"demo"}'
```

### 列出全部短链（`qryall`）

```bash
curl -X POST https://your-domain.example/api \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"cmd":"qryall"}'
```

### 删除短链（`del`）

```bash
curl -X POST https://your-domain.example/api \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"cmd":"del","key":"demo"}'
```

### 修改短链（`update`）

支持仅修改目标长链接，或同时重命名短码（`new_key`，会自动迁移访问计数）：

```bash
curl -X POST https://your-domain.example/api \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"cmd":"update","key":"demo","new_key":"demo-v2","url":"https://example.com/updated"}'
```

---

## 本地开发与测试

需要 Node.js >= 20：

```bash
# 运行零依赖单元测试
npm test

# 本地启动 Wrangler 调试（需先复制 .dev.vars.example 为 .dev.vars）
cp .dev.vars.example .dev.vars
npm run dev
```

## License

[MIT](LICENSE)
