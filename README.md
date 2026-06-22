# KylinSentinel X 麒麟哨兵 X

面向麒麟 Linux 的可信安全智能运维 Agent 平台。Agent 生成的运维计划必须经过 MCP 工具注册表、策略引擎、最小权限、dry-run、人工确认、回滚计划和哈希链审计，不会直接执行模型生成的 shell 命令。

## 功能

- 系统、进程、端口、网络连接、服务和安全日志的状态感知。
- 带 schema、风险等级、执行模式和审计字段的 MCP 工具注册与调度。
- 高危指令阻断、dry-run 修复、人工确认门和回滚计划。
- SQLite 哈希链审计，支持 trace 查询与 HTML/JSONL 报告。
- React 管理界面，包含总览、Agent、安全策略、工具、审计、报告和系统验证。
- 可选 DeepSeek Planner；未配置或调用失败时回退至内置规则计划器。

## 快速运行

需要 Python 3.11+ 和 Node.js 20+。

后端：

```powershell
python -m pip install -r apps/api/requirements.txt
Set-Location apps/api
python -m pytest
uvicorn app.main:app --reload --port 8000
```

前端（新终端）：

```powershell
Set-Location apps/web
npm ci
Copy-Item .env.example .env
npm run dev
```

前端默认通过 `http://127.0.0.1:8000` 连接后端。也可在项目根目录运行 `docker compose up --build`。

## 可选模型配置

复制 `.env.example` 为 `.env`，或在后端进程中设置：

```bash
export MODEL_PROVIDER=deepseek
export DEEPSEEK_API_KEY=<your-key>
export DEEPSEEK_MODEL=deepseek-v4-flash
export DEEPSEEK_BASE_URL=https://api.deepseek.com
```

API Key 只允许存放在本地环境变量或未跟踪的 `.env` 文件中。前端不接收、存储或返回模型密钥。

## 运行模式

| 模式 | 数据来源 | 允许动作 |
|---|---|---|
| `demo_mode` | 可复现的示例数据 | 策略检查、dry-run、审计报告 |
| `real_readonly_mode` | Linux/Kylin 只读采集器 | 只读采集、dry-run 计划、审计写入 |
| `real_write_mode` | 默认无真实写执行器 | 策略拒绝，仅展示确认门和回滚计划 |

启动真实只读模式：

```bash
export KYLIN_SENTINEL_MODE=real_readonly_mode
cd apps/api
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

在 Windows 或非 Kylin Linux 上，只读采集器会明确返回 `unsupported`、`unavailable` 或 `permission_denied`，不会伪造平台检测结果。

## 项目结构

- `apps/api`：FastAPI 服务与 API 测试。
- `apps/web`：React + Vite 管理界面与 Playwright 测试。
- `packages`：采集器、策略引擎、MCP 工具、Agent Planner 和审计链。
- `data/sample_logs`：脱敏的示例数据。
- `scripts`：本地检查、演示与验证脚本。
- `tests`：核心策略引擎测试。

## 安全说明

仓库不包含真实凭据、运行日志、数据库、主机信息、截图、打包产物或个人设计文档。请勿将任何密钥提交到 Git；如果密钥曾经泄露，应立即在服务商处轮换。

## License

[MIT](LICENSE)
