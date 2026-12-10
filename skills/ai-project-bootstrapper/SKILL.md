---
name: ai-project-bootstrapper
description: "创建、新建、开发、搭建、从零开始独立项目、初始化新目录或空目录；无需项目名或文件路径。Use to create, build, scaffold, initialize a standalone project from scratch. For existing code or bug fixes, use ai-project-maintainer."
metadata:
  version: "0.4.19"
  when_to_use: "Creating new standalone projects from scratch. Not for modifying, fixing, or reviewing existing code."
---

# AI 项目初始化器

创建独立项目，先交付一条可运行、可验证的工作流。根据用户要求操作的目标分流。

## 路由优先

| 情境 | 路由 |
|---|---|
| 用户要从零新建独立 CLI、应用、服务或自动化工具 | 初始化器，可使用用户提供的规格、素材或指定目标目录 |
| 修改已有实现、修 Bug、重构，或在现有 monorepo 新增包 | `ai-project-maintainer` |
| 解释、评审或诊断现有实现 | `ai-project-maintainer` 的 `READ_ONLY` |

先确认独立目标根和输入文件。仅含规格或素材的目标目录可用于新建。若意图仍不明，先通过目标路径和浅层项目标记判定，再补问必要信息。

## 项目档位

| 档位 | 选择方式 | 适用场景 | 最小交付 |
|---|---|---|---|
| `MICRO` | 需明确要求 | 低风险的一次性工具或单文件工具，无长期维护、服务生命周期、复杂持久化或公共多模块接口 | 可运行实现、输入错误处理和运行说明。保持明确要求的单文件形态。 |
| `STANDARD` | 需明确要求 | 用户同时要求轻量和无需长期 AI 导航 | 清晰入口、集中配置、内聚模块、启动文档和聚焦验证。 |
| `DURABLE` | 默认 | 其余新项目，包括用户只要求先做最小可运行版本的情况 | 根 `AGENTS.md`、`ai-context/INDEX.md` 和必要的架构记录。索引指向职责、首个入口和聚焦测试。 |

涉及安全关键行为、硬件时序、财务、关键数据一致性、长期维护、多人或多 AI 协作、多个稳定工作流时，使用 `DURABLE`。实际加载本 Skill 后，在确认档位后的首次面向用户的工作更新中写出“已触发 ai-project-bootstrapper”和所选档位。

## 按需读取

| 条件 | 参考 |
|---|---|
| 新建任务 | [需求沟通](references/requirements-dialogue.md)，[所选档位的工作流与文档位置](references/workflow.md) |
| `STANDARD` 有实际导航需求或 `DURABLE` 项目 | [导航与预算](references/navigation-and-budgets.md) 的相关部分 |
| `DURABLE` 验收、硬件、依赖、许可证或外部操作 | [验证、例外与授权边界](references/verification-and-exceptions.md) |

## 简短工作流

1. 确认目标、档位和现有约定。沿用用户已选的沟通方式，需求足够时直接开始，只有关键歧义才补问。
2. 定义端到端工作流、输入输出、模块所有权和最小验收。保留已有素材和用户文件，先交付已授权范围内的可运行实现。
3. 按工作流约定添加导航和维护记录。外部或破坏性动作单独核对授权，保护凭证。
4. 按真实依赖顺序运行最小验证和必要的后续检查。报告每项用户要求的交付和验证状态。

## 完成报告

给出项目根、档位、入口和运行方式。多项交付逐项说明证据和限制。`PASS` 仅用于实际运行并通过的检查，未运行、环境不可用和已有失败分别标记。
