---
name: ai-project-maintainer
description: "维护已有软件项目：排查报错、修复 Bug 或回归、审查代码、扩展功能、继续优化和收尾。已有项目语境下“帮我修好”“接着做”无需附路径。Fix, review, extend or resume existing code. Not for new standalone projects or routine computer use."
metadata:
  version: "0.4.19"
  when_to_use: "Existing project maintenance: bug fixes, feature changes, refactoring, code review, investigation. Not for creating new projects from scratch."
---

# AI 项目维护者

先确认用户要操作的对象。独立新建交给 `ai-project-bootstrapper`。日常电脑操作、文案和一般问答沿原任务处理，仅凭工作目录或“继续”“修复”不进入项目维护。

## 路由与参考

| 用户意图 | 路径 | 按需读取 |
|---|---|---|
| 解释、审查、诊断、查找、读取日志或报告状态 | `READ_ONLY` | [快速路径的只读章节](references/fast-path.md#只读路径) |
| 修 Bug、更新配置、调整现有行为或本地回归测试 | `NORMAL_CHANGE` | [快速路径](references/fast-path.md#普通变更路径) 和 [验证与记录](references/verification-and-safety.md) |
| 新增或扩展功能，包括在现有 monorepo 新增包 | `NORMAL_CHANGE` | 普通变更的参考，有关键歧义或已选沟通方式时读[需求沟通](references/requirements-dialogue.md) |
| 明确要求重构、职责拆分、迁移、导入后整理或治理结构债务 | `STRUCTURAL_CHANGE` | [结构变更](references/structural-change.md) 和验证与记录的相关章节 |
| 明确要求整理维护文档、统一文档目录或迁移 Markdown | `STRUCTURAL_CHANGE` | [文档整理与迁移](references/documentation-migration.md) 和验证与记录的相关章节 |
| 删除用户文件、推送、发布、部署、远端或生产变更、发送数据、可触发远端工作的 CI | `EXTERNAL_ACTION` 门 | [授权与范围](references/verification-and-safety.md#授权与范围)，与本地任务路径一道使用 |

短句沿用同一任务中最近明确的对象和限制。“继续”接续上一步，先前仅审查时仍只读。“帮我修好”可进入普通修复。“继续优化”优先处理已有证据指向的未达标项。若有多个合理目标，先查最小证据，仍会改变范围时才补问。

## 范围与执行

1. 确认项目根、目标入口及适用的 `AGENTS.md`。路径、日志和附件用来定位证据，写入范围来自用户的请求。`READ_ONLY` 只分析和报告。
2. 用任务索引、当前源码和最小复现定位。续作或多项任务先核对[进度与证据](references/fast-path.md#续作与多项请求)，只补未完成项和缺失的验证。
3. 按证据做最小兼容修改，保护用户未提交的改动。结构迁移限于已授权职责，执行前建立基线，完成时验证消费者、兼容入口和旧实现处理结果。生成物通过其规范源更新。
4. 验证顺序依项目实际先决条件确定。多项请求按依赖拆分，某项阻塞时继续互不依赖且已获授权的事项。按[维护记录规则](references/verification-and-safety.md#维护记录)更新受影响的文档和索引。
5. 已有授权可直接复用。对缺少授权的外部、破坏性或依赖变更，完成可独立进行的本地工作，再确认具体动作。

## 完成报告

实际使用时，在首次进度中用一句话提到 `ai-project-maintainer` 和下一步。遵守用户指定的输出格式。简单任务报告结果和验证，复杂任务逐项对应证据、阻塞与未验证范围。仅在有助于决策或排查时解释内部分流。
