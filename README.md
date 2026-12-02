# 本地文件加密 Demo

[![demo](https://img.shields.io/badge/demo-live-4ce0c3)](https://zhangzicong72-cloud.github.io/crypto-demo/)
[![tests](https://img.shields.io/badge/self--test-5%2F5-4ce0c3)](#运行)

浏览器里完成的文件加密：选文件、设口令、下载 `.encx` 容器。**文件不经过任何服务器**，
接收方用同一口令解密即可还原原文件名。

**在线试用：https://zhangzicong72-cloud.github.io/crypto-demo/**

<p align="center">
  <img src="docs/screenshots/01-overview.png" width="720" alt="加密与解密">
</p>

<p align="center">
  <img src="docs/screenshots/02-selftest.png" width="720" alt="自检">
</p>

## 为什么值得看

内部场景里，「把文件加密后发出去」经常卡在两件事上：装不装客户端、对方能不能打开。

这个 demo 的做法是：**只产出一个文件**（`.encx`，本质是 JSON），对方打开同一个网页就能解，
不需要安装任何东西；加密与解密都在本机内存里完成，页面没有任何网络请求。

## 安全设计

| 项 | 选择 | 原因 |
|---|---|---|
| 对称加密 | AES-256-GCM | 带完整性校验，篡改或口令错误都会直接失败，不会解出半截内容 |
| 口令派生 | PBKDF2-HMAC-SHA256，200,000 次，16 字节随机盐 | 抵抗离线爆破；同一口令每次生成的盐不同 |
| 随机数 | 每条消息独立 12 字节 IV | 复用 IV 会让 GCM 彻底失效 |
| 存储 | 单文件 JSON 容器，含原文件名与 MIME | 解密后能还原文件，不用手动改名 |
| 网络 | 零请求 | 文件不出浏览器，适合敏感资料 |

容器结构：

```json
{
  "v": 1,
  "alg": "AES-256-GCM",
  "kdf": { "name": "PBKDF2", "hash": "SHA-256", "iters": 200000, "salt": "<base64>" },
  "iv": "<base64>",
  "name": "季度材料.txt",
  "type": "text/plain",
  "size": 48,
  "data": "<base64 密文>"
}
```

## 运行

没有构建、没有依赖，直接打开即可：

```bash
# 方式一：直接双击 index.html
# 方式二：起个静态服务（推荐，避免某些浏览器对 file:// 的限制）
python -m http.server 8020
# 打开 http://127.0.0.1:8020
```

页面里内置**自检**：点「运行自检」会依次验证往返一致、错误口令失败、篡改被发现、
盐/IV 不重复、中文文件名保留——全绿说明当前浏览器实现没问题。

## 目录

```
crypto-demo/
├─ index.html          两个面板：加密 / 解密 + 自检 + 原理说明
├─ app.js             WebCrypto 实现与全部交互（约 200 行）
├─ style.css          单文件样式
└─ docs/screenshots/
```

## 在线试用

已部署在 GitHub Pages：**https://zhangzicong72-cloud.github.io/crypto-demo/**

自己部署也很简单（纯静态，无需构建）：

1. 仓库 **Settings → Pages** → Source 选 **Deploy from a branch**；
2. 分支选 `main`，目录选 `/ (root)`，保存；
3. 约 30 秒后可从 `https://<账号>.github.io/crypto-demo/` 访问。

页面用的是相对路径，放在 `/crypto-demo/` 这类子路径下也能正常工作（已实测）。
`.nojekyll` 用于跳过 Jekyll 处理，避免带下划线的文件被忽略。

## 已知限制（重要）

- **这是演示实现**：口令强度、密钥轮换、多接收方、大文件流式处理都没有做。
- 容器把密文 base64 内嵌在 JSON 里，超过几十 MB 的文件会很吃内存；生产应改为二进制分块格式。
- 页面能打开就能解密，所以**分发 `.encx` 时口令必须走另一个信道**（当面/电话），不要和文件一起发。
- 没有做防暴力破解节流：`iters` 只能拖慢速度，不能阻止攻击者离线尝试。
- 生产环境更推荐成熟的 age / GPG / 系统级加密容器，而不是自己写一套格式。

## License

MIT
