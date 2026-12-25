import { watch } from 'vue'
import { formatNowTimestamp, useCrmStore } from '../../shared/crmSharedStore'
import type { AdminAccountItem, AdminAuditLogItem, OperationActionType, OperationTargetEntity } from './adminTypes'

type History = { accounts: AdminAccountItem[]; auditLogs: AdminAuditLogItem[] }

export function classifyAction(text: string, category: string): OperationActionType {
  if (/导出/.test(text)) return '导出数据'
  if (/导入/.test(text)) return '导入数据'
  if (/密码|安全手机/.test(text)) return '修改密码/安全手机'
  if (category === '账号权限变更') return '修改权限'
  if (category === '部门与账号管理') return '账号与部门变更'
  if (category === '黑名单风控加解锁') return '黑名单风控'
  if (/字段|回收规则|AI模型/.test(category)) return '系统与AI配置'
  if (/转化|线索转客户/.test(text)) return '线索转客户'
  if (/合并|归并/.test(text)) return '合并档案'
  if (/删除/.test(text)) return '删除记录'
  if (/转移|转交|指派|交接|分配/.test(text)) return '转移/指派'
  if (/公海|认领/.test(text)) return '认领/退回公海'
  if (/订单|核销|会员周期/.test(text)) return '订单与会员核销'
  if (/日程|邮件|回访|客群/.test(text)) return '邮件与日程协同'
  if (/添加|新增|创建|新建/.test(text)) return '添加线索/客户'
  return '编辑资料'
}

export function classifyEntity(log: AdminAuditLogItem): OperationTargetEntity {
  if (log.targetEntity) return log.targetEntity
  if (log.actionCategory === '账号权限变更') return '权限策略'
  if (/账号|登录/.test(log.actionCategory)) return '员工账号'
  if (/订单/.test(log.summary)) return '平台订单'
  if (log.moduleCode.startsWith('05')) return '线索'
  if (log.moduleCode.startsWith('06') || log.companyId) return '公司客户'
  if (/^0[13]/.test(log.moduleCode)) return '邮件与日程'
  return '系统规则'
}

// 将共享事件写入本地历史。只观察归属、转换和主档增删，不复制客户联系方式。
export function observeOperations(history: History) {
  const store = useCrmStore()
  const state = store.state
  const snapshot = () => ({
    events: [...store.busActivityLog.value],
    companies: state.companies,
    leads: state.leads,
    records: [
      ...state.companies.map(c => ({ id: c.id, name: c.name, owner: c.ownerName, company: true, converted: '' })),
      ...state.leads.map(l => ({ id: l.id, name: l.name, owner: l.ownerName, company: false, converted: l.convertedCompanyId })),
    ],
  })
  watch(snapshot, (now, prev) => {
    const events = now.events.filter(e => !prev?.events.some(old => old.id === e.id))
    const batch: AdminAuditLogItem[] = []
    for (const e of events) {
      if (e.sourceModule.startsWith('07') || history.auditLogs.some(l => l.id === e.id)) continue
      const actor = history.accounts.find(a => a.name === e.actor)
      const company = state.companies.find(c => e.summary.includes(c.name))
      const action = classifyAction(e.summary, '')
      batch.push({
        id: e.id, occurredAt: e.time, actorName: e.actor, actorId: actor?.id,
        actorDept: actor?.department, actorRole: actor?.roleLabel || '跨模块操作',
        moduleCode: e.sourceModule, actionCategory: /^0[13]/.test(e.sourceModule) ? '数据导入导出与指派' : '线索与客户操作',
        actionType: action, companyId: company?.id, targetLabel: company?.name || e.targetModules,
        riskLevel: /删除|合并|导出|转移/.test(action) ? 'sensitive' : 'normal',
        summary: e.summary, ipAddress: '—', resultStatus: '成功',
      })
    }
    // 重置整个沙盒、07 内已经审计过的批量交接和改名不再拆成逐条日志。
    if (prev && !(prev.companies !== now.companies && prev.leads !== now.leads) &&
        !events.some(e => e.sourceModule.startsWith('07'))) {
      const before = new Map(prev.records.map(r => [r.id,r]))
      const after = new Map(now.records.map(r => [r.id,r]))
      for (const id of new Set([...before.keys(), ...after.keys()])) {
        const old = before.get(id)
        const next = after.get(id)
        const record = next || old!
        const entity = record.company ? '公司客户' : '线索'
        const moduleCode = record.company ? '06 公司客户' : '05 线索库'
        let action: OperationActionType
        if (!old) action = '添加线索/客户'
        else if (!next) action = '删除记录'
        else if (next.converted && !old.converted) action = '线索转客户'
        else if (next.owner !== old.owner) action = next.owner && old.owner ? '转移/指派' : '认领/退回公海'
        else if (next.name !== old.name) action = '编辑资料'
        else continue
        if (batch.some(l => l.summary.includes(record.name) ||
          (l.moduleCode === moduleCode && /导入|合并/.test(l.actionType || '')))) continue
        const user = store.currentUser.value
        batch.push({
          id: 'record-' + Date.now() + '-' + id + '-' + Math.random().toString(36).slice(2,7),
          occurredAt: formatNowTimestamp(), actorId: user.id, actorName: user.name,
          actorDept: user.department, actorRole: user.roleLabel, moduleCode,
          actionCategory: '线索与客户操作', actionType: action, targetEntity: entity,
          companyId: record.company && next ? id : next?.converted, targetLabel: record.name,
          summary: action + ' · ' + entity + '「' + record.name + '」',
          beforeSnapshot: old && old.name + ' · ' + (old.owner || '公海'),
          afterSnapshot: next && next.name + ' · ' + (next.owner || '公海'),
          riskLevel: /删除|转移/.test(action) ? 'sensitive' : 'normal', resultStatus: '成功', ipAddress: '—',
        })
      }
    }
    if (batch.length) history.auditLogs.unshift(...batch)
  }, { immediate: true })
}
