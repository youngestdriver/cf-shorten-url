import { escapeHtml } from "./utils.js";

const BASE_STYLES = `
:root {
  color-scheme: light dark;
  --bg: #f6f8fa;
  --card: #ffffff;
  --text: #1f2328;
  --muted: #656d76;
  --border: #d0d7de;
  --primary: #0969da;
  --primary-hover: #0550ae;
  --danger: #cf222e;
  --danger-bg: #ffebe9;
  --ok: #1a7f37;
  --ok-bg: #dafbe1;
  --input-bg: #ffffff;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0d1117;
    --card: #161b22;
    --text: #e6edf3;
    --muted: #8b949e;
    --border: #30363d;
    --primary: #2f81f7;
    --primary-hover: #58a6ff;
    --danger: #f85149;
    --danger-bg: rgba(248, 81, 73, 0.14);
    --ok: #3fb950;
    --ok-bg: rgba(63, 185, 80, 0.14);
    --input-bg: #0d1117;
  }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.5;
}
.container { max-width: 880px; margin: 0 auto; padding: 32px 16px 64px; }
header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 24px; flex-wrap: wrap; }
h1 { margin: 0; font-size: 1.5rem; font-weight: 700; }
.subtitle { margin: 4px 0 0; font-size: 0.9rem; color: var(--muted); }
.card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 20px;
  margin-bottom: 20px;
}
.card h2 { margin: 0 0 14px; font-size: 1.08rem; }
.row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.col { flex: 1 1 220px; }
label { display: block; font-size: 0.85rem; color: var(--muted); margin-bottom: 6px; }
input[type="text"], input[type="url"], input[type="password"], input[type="search"] {
  width: 100%;
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--input-bg);
  color: var(--text);
  font-size: 0.95rem;
}
input:focus { outline: 2px solid var(--primary); outline-offset: -1px; }
button {
  padding: 9px 16px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: var(--primary);
  color: #fff;
  font-size: 0.92rem;
  font-weight: 600;
  cursor: pointer;
}
button:hover { background: var(--primary-hover); }
button.secondary {
  background: transparent;
  color: var(--text);
  border-color: var(--border);
}
button.secondary:hover { background: rgba(127, 127, 127, 0.1); }
button.danger {
  background: transparent;
  color: var(--danger);
  border-color: var(--border);
  padding: 5px 10px;
  font-size: 0.82rem;
}
button.danger:hover { background: var(--danger-bg); }
button.small { padding: 5px 10px; font-size: 0.82rem; }
.checkbox-row { display: flex; align-items: center; gap: 8px; font-size: 0.88rem; color: var(--muted); margin-top: 10px; }
.checkbox-row input { width: auto; }
.banner {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 8px;
  font-size: 0.92rem;
  display: none;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.banner.show { display: flex; }
.banner.ok { background: var(--ok-bg); color: var(--ok); }
.banner.err { background: var(--danger-bg); color: var(--danger); }
.banner a { color: inherit; font-weight: 600; word-break: break-all; }
table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 0.9rem; }
th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--border); vertical-align: middle; }
th { color: var(--muted); font-weight: 600; font-size: 0.82rem; }
.url-cell { max-width: 380px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.actions-cell { display: flex; gap: 6px; white-space: nowrap; }
.empty { color: var(--muted); font-size: 0.9rem; padding: 14px 0; text-align: center; }
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 50;
}
.modal-backdrop.show { display: flex; }
.modal {
  width: 100%;
  max-width: 520px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 20px;
}
.modal h2 { margin: 0 0 14px; font-size: 1.08rem; }
.modal-field { margin-bottom: 12px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
.hint { font-size: 0.8rem; color: var(--muted); margin-top: 4px; }
`;

export function renderIndexPage(config) {
  const clientConfig = JSON.stringify({
    customLink: Boolean(config.customLink),
    loadKv: Boolean(config.loadKv),
    visitCount: Boolean(config.visitCount),
    allowUnauthenticated: Boolean(config.allowUnauthenticated),
  });

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>URL Shortener</title>
  <style>${BASE_STYLES}</style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>URL Shortener</h1>
        <p class="subtitle">Cloudflare Workers + KV 短链管理台</p>
      </div>
      <div id="auth-status" class="subtitle"></div>
    </header>

    <section class="card" id="auth-card">
      <h2>API 鉴权</h2>
      <div class="row">
        <div class="col">
          <input id="token-input" type="password" placeholder="输入 API_TOKEN" autocomplete="current-password">
        </div>
        <button id="connect-btn" type="button">连接</button>
        <button id="logout-btn" type="button" class="secondary">清除令牌</button>
      </div>
      <label class="checkbox-row">
        <input id="remember-token" type="checkbox">
        <span>在当前浏览器持久化记住令牌（否则仅保留在当前标签页会话）</span>
      </label>
      <div id="auth-banner" class="banner"></div>
    </section>

    <section class="card">
      <h2>创建短链</h2>
      <form id="create-form">
        <div class="row">
          <div class="col" style="flex: 2 1 320px;">
            <label for="url-input">目标长链接（http/https）</label>
            <input id="url-input" type="url" required placeholder="https://example.com/very/long/path">
          </div>
          <div class="col" id="custom-key-wrap">
            <label for="key-input">自定义短码（可选）</label>
            <input id="key-input" type="text" placeholder="留空则自动生成">
          </div>
        </div>
        <div class="row" style="margin-top: 12px; justify-content: space-between;">
          <label class="checkbox-row" style="margin-top: 0;" id="overwrite-wrap">
            <input id="overwrite-input" type="checkbox">
            <span>若短码已存在则覆盖</span>
          </label>
          <button type="submit">生成短链</button>
        </div>
      </form>
      <div id="create-banner" class="banner">
        <span id="create-msg"></span>
        <button id="copy-created-btn" type="button" class="small secondary" style="display:none;">复制短链</button>
      </div>
    </section>

    <section class="card" id="list-card">
      <div class="row" style="justify-content: space-between; margin-bottom: 10px;">
        <h2 style="margin:0;">短链列表</h2>
        <div class="row">
          <input id="search-input" type="search" placeholder="搜索短码或目标链接..." style="width: 220px;">
          <button id="refresh-btn" type="button" class="secondary">刷新</button>
        </div>
      </div>
      <div id="list-banner" class="banner"></div>
      <div id="table-wrap">
        <p class="empty">连接后点击“刷新”加载短链列表。</p>
      </div>
    </section>
  </div>

  <div id="edit-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="edit-modal-title">
    <div class="modal">
      <h2 id="edit-modal-title">修改短链</h2>
      <form id="edit-form">
        <div class="modal-field">
          <label for="edit-key-input">短码</label>
          <input id="edit-key-input" type="text" required>
          <div id="edit-key-hint" class="hint">修改短码会自动迁移访问统计。</div>
        </div>
        <div class="modal-field">
          <label for="edit-url-input">目标长链接（http/https）</label>
          <input id="edit-url-input" type="url" required placeholder="https://example.com/new/target">
        </div>
        <div id="edit-banner" class="banner"></div>
        <div class="modal-actions">
          <button id="edit-cancel-btn" type="button" class="secondary">取消</button>
          <button type="submit">保存修改</button>
        </div>
      </form>
    </div>
  </div>

  <script>
    (() => {
      const APP_CONFIG = ${clientConfig};
      const TOKEN_KEY = "cf_shortener_api_token";

      const tokenInput = document.getElementById("token-input");
      const rememberCheck = document.getElementById("remember-token");
      const connectBtn = document.getElementById("connect-btn");
      const logoutBtn = document.getElementById("logout-btn");
      const authStatus = document.getElementById("auth-status");
      const authBanner = document.getElementById("auth-banner");
      const authCard = document.getElementById("auth-card");

      const createForm = document.getElementById("create-form");
      const urlInput = document.getElementById("url-input");
      const keyInput = document.getElementById("key-input");
      const customKeyWrap = document.getElementById("custom-key-wrap");
      const overwriteInput = document.getElementById("overwrite-input");
      const overwriteWrap = document.getElementById("overwrite-wrap");
      const createBanner = document.getElementById("create-banner");
      const createMsg = document.getElementById("create-msg");
      const copyCreatedBtn = document.getElementById("copy-created-btn");

      const listCard = document.getElementById("list-card");
      const searchInput = document.getElementById("search-input");
      const refreshBtn = document.getElementById("refresh-btn");
      const listBanner = document.getElementById("list-banner");
      const tableWrap = document.getElementById("table-wrap");

      const editModal = document.getElementById("edit-modal");
      const editForm = document.getElementById("edit-form");
      const editKeyInput = document.getElementById("edit-key-input");
      const editKeyHint = document.getElementById("edit-key-hint");
      const editUrlInput = document.getElementById("edit-url-input");
      const editBanner = document.getElementById("edit-banner");
      const editCancelBtn = document.getElementById("edit-cancel-btn");

      let allLinks = [];
      let lastCreatedShortUrl = "";
      let editingOldKey = "";

      if (!APP_CONFIG.customLink) {
        customKeyWrap.style.display = "none";
        overwriteWrap.style.display = "none";
        editKeyInput.readOnly = true;
        editKeyHint.textContent = "当前配置禁用了自定义短码，仅可修改目标链接。";
      }
      if (!APP_CONFIG.loadKv) {
        listCard.style.display = "none";
      }
      if (APP_CONFIG.allowUnauthenticated) {
        authCard.style.display = "none";
      }

      function getSavedToken() {
        return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || "";
      }

      function saveToken(token, persistent) {
        localStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(TOKEN_KEY);
        if (!token) return;
        if (persistent) {
          localStorage.setItem(TOKEN_KEY, token);
        } else {
          sessionStorage.setItem(TOKEN_KEY, token);
        }
      }

      function showBanner(el, type, text) {
        el.className = "banner show " + type;
        el.textContent = text;
      }

      function hideBanner(el) {
        el.className = "banner";
        el.textContent = "";
      }

      async function callApi(payload) {
        const headers = { "Content-Type": "application/json" };
        const token = tokenInput.value.trim();
        if (token) {
          headers["Authorization"] = "Bearer " + token;
        }
        const resp = await fetch("/api", {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok || data.status !== 200) {
          throw new Error(data.error || ("HTTP " + resp.status));
        }
        return data;
      }

      function renderTable() {
        const keyword = searchInput.value.trim().toLowerCase();
        const filtered = allLinks.filter((item) => {
          if (!keyword) return true;
          return (
            item.key.toLowerCase().includes(keyword) ||
            String(item.value || "").toLowerCase().includes(keyword)
          );
        });

        tableWrap.replaceChildren();
        if (filtered.length === 0) {
          const empty = document.createElement("p");
          empty.className = "empty";
          empty.textContent = allLinks.length === 0 ? "暂无短链数据。" : "没有匹配的短链。";
          tableWrap.appendChild(empty);
          return;
        }

        const table = document.createElement("table");
        const thead = document.createElement("thead");
        const headRow = document.createElement("tr");
        const headers = ["短码", "目标链接"];
        if (APP_CONFIG.visitCount) headers.push("访问量");
        headers.push("操作");
        for (const label of headers) {
          const th = document.createElement("th");
          th.textContent = label;
          headRow.appendChild(th);
        }
        thead.appendChild(headRow);
        table.appendChild(thead);

        const tbody = document.createElement("tbody");
        for (const item of filtered) {
          const tr = document.createElement("tr");
          const shortUrl = window.location.origin + "/" + encodeURIComponent(item.key);

          const keyTd = document.createElement("td");
          const keyLink = document.createElement("a");
          keyLink.href = shortUrl;
          keyLink.target = "_blank";
          keyLink.rel = "noopener noreferrer";
          keyLink.textContent = "/" + item.key;
          keyTd.appendChild(keyLink);
          tr.appendChild(keyTd);

          const urlTd = document.createElement("td");
          urlTd.className = "url-cell";
          urlTd.title = item.value;
          urlTd.textContent = item.value;
          tr.appendChild(urlTd);

          if (APP_CONFIG.visitCount) {
            const countTd = document.createElement("td");
            countTd.textContent = String(item.count ?? 0);
            tr.appendChild(countTd);
          }

          const actTd = document.createElement("td");
          actTd.className = "actions-cell";

          const copyBtn = document.createElement("button");
          copyBtn.type = "button";
          copyBtn.className = "small secondary";
          copyBtn.textContent = "复制";
          copyBtn.addEventListener("click", async () => {
            await navigator.clipboard.writeText(shortUrl);
            copyBtn.textContent = "已复制";
            setTimeout(() => { copyBtn.textContent = "复制"; }, 1200);
          });

          const editBtn = document.createElement("button");
          editBtn.type = "button";
          editBtn.className = "small secondary";
          editBtn.textContent = "修改";
          editBtn.addEventListener("click", () => {
            editingOldKey = item.key;
            editKeyInput.value = item.key;
            editUrlInput.value = item.value;
            hideBanner(editBanner);
            editModal.classList.add("show");
            editUrlInput.focus();
          });

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "danger";
          delBtn.textContent = "删除";
          delBtn.addEventListener("click", async () => {
            if (!confirm("确认删除短链 /" + item.key + " ？")) return;
            try {
              await callApi({ cmd: "del", key: item.key });
              allLinks = allLinks.filter((entry) => entry.key !== item.key);
              renderTable();
            } catch (err) {
              showBanner(listBanner, "err", err.message);
            }
          });

          actTd.appendChild(copyBtn);
          actTd.appendChild(editBtn);
          actTd.appendChild(delBtn);
          tr.appendChild(actTd);
          tbody.appendChild(tr);
        }

        table.appendChild(tbody);
        tableWrap.appendChild(table);
      }

      async function loadLinks() {
        if (!APP_CONFIG.loadKv) return;
        hideBanner(listBanner);
        try {
          const data = await callApi({ cmd: "qryall" });
          allLinks = Array.isArray(data.kvlist) ? data.kvlist : [];
          authStatus.textContent = "已连接 · " + allLinks.length + " 条短链";
          hideBanner(authBanner);
          renderTable();
        } catch (err) {
          authStatus.textContent = "未连接";
          showBanner(listBanner, "err", err.message);
          throw err;
        }
      }

      connectBtn.addEventListener("click", async () => {
        const token = tokenInput.value.trim();
        if (!token && !APP_CONFIG.allowUnauthenticated) {
          showBanner(authBanner, "err", "请输入 API_TOKEN。");
          return;
        }
        saveToken(token, rememberCheck.checked);
        try {
          await loadLinks();
          showBanner(authBanner, "ok", "鉴权成功。");
        } catch (err) {
          showBanner(authBanner, "err", err.message);
        }
      });

      logoutBtn.addEventListener("click", () => {
        tokenInput.value = "";
        saveToken("", false);
        allLinks = [];
        authStatus.textContent = "";
        renderTable();
        showBanner(authBanner, "ok", "已清除本地令牌。");
      });

      createForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        copyCreatedBtn.style.display = "none";
        createBanner.className = "banner";
        try {
          const payload = {
            cmd: "add",
            url: urlInput.value.trim(),
            key: keyInput.value.trim(),
            overwrite: overwriteInput.checked,
          };
          const data = await callApi(payload);
          lastCreatedShortUrl = window.location.origin + "/" + encodeURIComponent(data.key);
          createBanner.className = "banner show ok";
          createMsg.replaceChildren("生成成功：");
          const link = document.createElement("a");
          link.href = lastCreatedShortUrl;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = lastCreatedShortUrl;
          createMsg.appendChild(link);
          copyCreatedBtn.style.display = "inline-block";
          urlInput.value = "";
          keyInput.value = "";
          if (APP_CONFIG.loadKv) {
            loadLinks().catch(() => {});
          }
        } catch (err) {
          createBanner.className = "banner show err";
          createMsg.textContent = err.message;
        }
      });

      copyCreatedBtn.addEventListener("click", async () => {
        if (!lastCreatedShortUrl) return;
        await navigator.clipboard.writeText(lastCreatedShortUrl);
        copyCreatedBtn.textContent = "已复制";
        setTimeout(() => { copyCreatedBtn.textContent = "复制短链"; }, 1200);
      });

      refreshBtn.addEventListener("click", () => {
        loadLinks().catch(() => {});
      });
      searchInput.addEventListener("input", renderTable);

      function closeEditModal() {
        editModal.classList.remove("show");
        editingOldKey = "";
        hideBanner(editBanner);
      }

      editCancelBtn.addEventListener("click", closeEditModal);
      editModal.addEventListener("click", (e) => {
        if (e.target === editModal) {
          closeEditModal();
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && editModal.classList.contains("show")) {
          closeEditModal();
        }
      });

      editForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!editingOldKey) return;
        hideBanner(editBanner);
        try {
          const newKey = editKeyInput.value.trim();
          const newUrl = editUrlInput.value.trim();
          const data = await callApi({
            cmd: "update",
            key: editingOldKey,
            new_key: newKey,
            url: newUrl,
          });
          closeEditModal();
          await loadLinks();
          showBanner(listBanner, "ok", "已更新短链 /" + data.key);
        } catch (err) {
          showBanner(editBanner, "err", err.message);
        }
      });

      const saved = getSavedToken();
      if (saved) {
        tokenInput.value = saved;
        rememberCheck.checked = Boolean(localStorage.getItem(TOKEN_KEY));
        loadLinks().catch(() => {});
      } else if (APP_CONFIG.allowUnauthenticated) {
        loadLinks().catch(() => {});
      }
    })();
  </script>
</body>
</html>`;
}

export function render404Page() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>404 Not Found</title>
  <style>${BASE_STYLES}</style>
</head>
<body>
  <div class="container">
    <div class="card">
      <h1>404 Not Found</h1>
      <p class="subtitle">你访问的短链不存在或已被删除。</p>
      <p><a href="/">返回首页</a></p>
    </div>
  </div>
</body>
</html>`;
}

export function renderResultPage(targetUrl) {
  const safeUrl = escapeHtml(targetUrl);
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>跳转提示</title>
  <style>${BASE_STYLES}</style>
</head>
<body>
  <div class="container">
    <div class="card">
      <h1>即将离开当前站点</h1>
      <p class="subtitle">目标地址：</p>
      <p style="word-break: break-all;"><code>${safeUrl}</code></p>
      <p><a href="${safeUrl}" rel="noopener noreferrer"><button type="button">继续访问</button></a></p>
    </div>
  </div>
</body>
</html>`;
}
