---
name: ai-project-maintainer
description: "维护已有项目：修复、排查、异常、报错、回归、刷新后又出现、修复这个BUG、现有产品行为与期望行为差异、继续未完成工作、收尾、验证归档、更新维护文档；无需项目名。Use for bug fix, review, diagnose, regression, explain, extend or refactor existing projects. Not for new standalone projects."
metadata:
  version: "0.4.19"
  when_to_use: "Existing project maintenance: bug fixes, feature changes, refactoring, code review, investigation. Not for creating new projects from scratch."
---

# AI 项目维护者

维护现有项目。按用户的操作意图确认授权范围，使用最相关的局部证据定位、修改和验证。

## 路由与参考

| 用户意图 | 路径 | 按需读取 |
|---|---|---|
| 解释、审查、诊断、查找、读取日志或报告状态 | `READ_ONLY` | [快速路径的只读章节](references/fast-path.md#只读路径) |
| 修 Bug、更新配置、调整现有行为或本地回归测试 | `NORMAL_CHANGE` | [快速路径](references/fast-path.md#普通变更路径) 和 [验证与记录](references/verification-and-safety.md) |
| 新增或扩展功能，包括在现有 monorepo 新增包 | `NORMAL_CHANGE` | [需求沟通](references/requirements-dialogue.md) 及普通变更的参考 |
| 明确要求重构、职责拆分、迁移、导入后整理或治理结构债务 | `STRUCTURAL_CHANGE` | [结构变更](references/structural-change.md) 和验证与记录的相关章节 |
| 明确要求整理维护文档、统一文档目录或迁移 Markdown | `STRUCTURAL_CHANGE` | [文档整理与迁移](references/documentation-migration.md) 和验证与记录的相关章节 |
| 删除用户文件、推送、发布、部署、远端或生产变更、发送数据、可触发远端工作的 CI | `EXTERNAL_ACTION` 门 | [授权与范围](references/verification-and-safety.md#授权与范围)，与本地任务路径一道使用 |

新建独立项目交给 `ai-project-bootstrapper`。实际加载本 Skill 后，在确认路径后的首次面向用户的工作更新中写出“已触发 ai-project-maintainer”和当前路径。

## 范围与执行

1. 确认项目根、目标入口及适用的 `AGENTS.md`。路径、日志和附件用来定位证据，写入范围来自用户的请求。`READ_ONLY` 只分析和报告。
2. 用现有任务索引、当前源码和最小复现定位。若用户要求继续，先核对已有改动、产物和最近的验证结果，从未完成项接续。
3. 按证据做最小兼容修改，保护用户未提交的改动。结构迁移限于已授权职责，执行前建立基线，完成时验证消费者、兼容入口和旧实现处理结果。生成物通过其规范源更新。
4. 验证顺序依项目实际先决条件确定。多项请求按依赖拆分，某项阻塞时继续互不依赖且已获授权的事项。按[维护记录规则](references/verification-and-safety.md#维护记录)更新受影响的文档和索引。
5. 已有授权可直接复用。对缺少授权的外部、破坏性或依赖变更，完成可独立进行的本地工作，再确认具体动作。

## 完成报告

简短任务直接给出结论、改动与证据。复杂任务逐项列出用户要求、状态和验证证据，标明实际阻塞、未运行检查及受影响的结构和记录。
