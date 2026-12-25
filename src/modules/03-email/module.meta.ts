import type { ModuleMeta } from '../../shared/types'

export const moduleMeta: ModuleMeta = {
  id: '03-email',
  code: '03',
  name: '邮件',
  owner: '单林涛',
  ownerRole: '多邮箱收发与分群营销模块',
  status: 'completed',
  progressPercent: 100,
  lastUpdated: '2026-12-25',
  summary: '多个工作邮箱 IMAP/SMTP 统一收发，邮件与 WhatsApp/微信即时会话自动归档至公司和联系人，并调用两类客群执行合规分群营销。',
  handwrittenNotes: [
    '遇到公用邮箱（info@/sales@）或同一人代表多家公司时，须先由人工确认本次沟通归属公司，再向获授权团队成员展示',
    '分群营销直接调用 05 线索客群或 06 公司客群，发送前强制核对退订与整企禁联黑名单范围',
  ],
  pdfReferencePages: '第 1、6、10、17 页',
  sharedDependencies: [
    'useCrmStore().state.companySegments',
    'useCrmStore().state.companies',
    'useCrmStore().recordCompanyFollowUp',
    'useCrmStore().upsertSharedTask',
  ],
  subFeatures: [
    {
      id: '03-1',
      title: '多邮箱绑定',
      subtitle: '收发配置与同步范围测试',
      tag: 'original',
      done: true,
      rules: [
        '支持绑定多个工作邮箱，优先 IMAP 收件 + SMTP 发件（保留 POP3 选项），配置端口、加密、同步时间范围并分别测试收发连通性',
      ],
    },
    {
      id: '03-2',
      title: '邮箱与文件夹',
      subtitle: '上方跨箱汇总与单箱目录',
      tag: 'original',
      done: true,
      rules: [
        '上方跨邮箱汇总查看收件、未读、重要、待跟进、已完成、草稿、已发、已删除及垃圾邮件；单邮箱展示标准目录与 IMAP 自建目录',
      ],
    },
    {
      id: '03-3',
      title: '邮件收发',
      subtitle: '会话串阅读、附件预览与创建跟进',
      tag: 'original',
      done: true,
      rules: [
        '按时间分组展开同一主题往来，支持全文/附件检索；发信默认使用当前选中邮箱，可一键将客户回信转为跟进任务（同步 My工作台）',
      ],
    },
    {
      id: '03-4',
      title: '邮件归档',
      subtitle: '唯一匹配联系人和公司 & 保留历史',
      tag: 'original',
      done: true,
      rules: [
        '完整邮箱唯一匹配时自动归档至联系人与公司（可再关联商机），多公司冲突记录人工确认；邮箱解绑后停止同步但历史原信与附件永久保留',
      ],
    },
    {
      id: '03-5',
      title: '即时会话',
      subtitle: 'WhatsApp / 微信 / 官网咨询按日归档',
      tag: 'suggested_ext',
      done: true,
      rules: [
        '会话窗口绑定具体公司与联系人，按天展开聊天并合并重复同步消息（接入范围以各渠道实际授权能力为准）',
      ],
    },
    {
      id: '03-6',
      title: '分群营销',
      subtitle: '调用线索客群与公司客群批次投递',
      tag: 'original',
      done: true,
      rules: [
        '选用两类客群，核对中英双语模板、客户当地时区发送时段与单箱日限额；批次内按地址去重并拦截退订/禁联，有效回信自动转销售待办',
      ],
    },
  ],
}
