# 安装与使用

本仓库推荐使用安装器或客户端插件安装。**不需要每次复制提示词，也不需要在对话中手动指定 Skill 名称。** 安装完成后直接用自然语言描述任务即可。

## 推荐：一条命令安装

需要 Node.js 和 `npx`：

```bash
npx skills add https://github.com/canglei9527/ai-maintenance-skills
```

只安装某一个 Skill 时，可以使用安装器支持的筛选选项：

```bash
npx skills add https://github.com/canglei9527/ai-maintenance-skills --skill ai-project-maintainer
npx skills add https://github.com/canglei9527/ai-maintenance-skills --skill ai-project-bootstrapper
```

两个 Skill 都包含自己的 `references/requirements-dialogue.md` 和其他运行时参考，单独复制或安装一个 Skill 不需要兄弟目录 `shared/`。仓库中的共享文件只用于维护，修改后运行 `node scripts/sync-skill-references.mjs --write`；日常只读检查使用默认的 `--check`，仓库验证也会检查同步状态。

`npx skills` 是独立的第三方安装器；命令和可用选项以其当前版本为准。安装前可查看帮助：

```bash
npx skills --help
```

发布者或本地开发者可在仓库根目录确认安装器能发现两个 Skill：

```bash
npx skills add . --list
```

## Claude Code

如果客户端支持 Claude 插件 marketplace：

```text
/plugin marketplace add canglei9527/ai-maintenance-skills
/plugin install ai-maintenance-skills@ai-maintenance-skills
```

如果你的 Claude Code 版本使用图形插件管理器，也可以在 marketplace 中搜索 `ai-maintenance-skills` 并安装。插件清单位于 `.claude-plugin/marketplace.json` 和 `.claude-plugin/plugin.json`。

## Codex 和其他插件客户端

在支持插件的客户端中搜索 `ai-maintenance-skills`，或者从本仓库地址安装：

```text
https://github.com/canglei9527/ai-maintenance-skills
```

Codex 插件元数据位于 `.codex-plugin/plugin.json`。不同客户端的插件命令可能不同，因此优先使用客户端自己的 Plugins/Marketplace 界面；如果客户端不识别插件清单，使用上面的 `npx skills` 安装器。

## 安装后怎么用

安装完成后直接说：

```text
搜索结果把漫画显示到了小说筛选页，请修复并验证。
```

或：

```text
从零创建一个 Python + Flask 的书源搜索服务。
```

已有项目先核对目标与约定，按任务索引或报错定位实现和测试。独立新建先确定目标目录和最小验收。直接给出已有项目中的操作目标即可，续作会先核对之前的进度。

`AI修Bug提问模板.md` 只用于复杂问题交接或一次性补充完整复现信息，不是日常使用的必填提示。

## 导入项目和结构整理

导入或接手已有项目时，Skill 默认只做浅层检查，不会自动移动或重命名文件。它会先询问是否要整理成便于维护的项目结构。

只有明确同意后，Skill 才会先运行整理前基线，再分批整理，最后运行同一套测试和启动检查。整理前后结果会被比较，并区分已有失败、整理引入的回归和环境问题。验证失败时会停止或恢复失败批次，不会直接宣称整理完成。

选择不整理时，保持原项目结构，只进行普通 Bug 修复或其他明确请求的维护工作。

## 新项目目录与安装范围

`ai-project-bootstrapper` 默认按 `DURABLE` 交付。以下示例使用独立项目根目录，维护文档放在 `文档/`。已有目录约定时沿用原位置。

```text
workspace/book-source-search/
├── AGENTS.md
├── ai-context/
│   └── INDEX.md
├── 文档/
│   └── ARCHITECTURE.md
├── src/
└── tests/
```

指定目录已有规格或素材时可以保留它们并在该目录新建。低风险的一次性单文件工具按 `MICRO` 交付，无需附加治理目录。用户明确要求轻量且无需长期 AI 导航时可选 `STANDARD`。

- **项目级安装**：只让当前项目使用，适合团队规则或项目专用维护流程。
- **用户级安装**：让当前用户的多个项目使用，适合本仓库提供的通用 Skills。

具体安装范围由安装器或客户端选择。若不确定，先使用默认范围，再在安装器帮助中查看 `--global`、`--agent` 或等价选项。

## 更新和卸载

使用同一个安装器或客户端插件管理器更新和卸载，不要手动删除安装器维护的目录。对于 `npx skills`，先查看当前版本支持的命令：

```bash
npx skills --help
```

如果使用手工复制方式，则重新复制仓库中的 `skills/` 以更新，删除目标项目或用户 Skills 目录中的两个 Skill 文件夹以卸载。

## 手工后备安装

没有 Node.js、插件管理器或安装器时，才使用手工方式。在目标项目根目录执行：

```bash
mkdir -p .agents
cp -R /path/to/ai-maintenance-skills/skills ./.agents/
```

Windows PowerShell：

```powershell
New-Item -ItemType Directory -Force .agents | Out-Null
Copy-Item -Recurse -Force C:\path\to\ai-maintenance-skills\skills .agents\
```

手工安装后，确认两个文件存在：

```text
.agents/skills/ai-project-maintainer/SKILL.md
.agents/skills/ai-project-bootstrapper/SKILL.md
```

## 确认是否生效

1. 在目标工作目录查看客户端的 Skill 列表和启用状态。检查项目、用户和插件提供的同名条目，备份也可能被发现。优先保留一个有效来源，按具体路径停用重复项，备份放到发现目录以外。
2. 对照目标提交检查实际入口和 `references/`。同一版本号可能对应不同提交，必要时比较文件内容。更新后重新加载目录或在新会话中复核。
3. 在隔离样例中用普通请求测试，例如“只审查这个函数的异常情况，不要修改”，核对实际加载的入口、读取范围和结果。仅看到列表条目只能证明客户端发现了它。
