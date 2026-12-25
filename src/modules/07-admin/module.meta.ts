import type { ModuleMeta } from '../../shared/types'

export const moduleMeta: ModuleMeta = {
  id: '07-admin',
  code: '07',
  name: '平台管理',
  owner: '刘刚',
  ownerRole: '组织权限、个人安全、订单同步、AI模型路由、字段规则与平台操作日志模块',
  status: 'completed',
  progressPercent: 100,
  lastUpdated: '2026-12-25',
  summary:
    '涵盖个人设置（账号信息验证码核验改绑、登录设备管理与强制退出、电脑系统通知弹框配置、邮箱绑定6维字段表）、部门与成员信息（全量编辑与可选式业务交接）、常用角色预设与按模块细粒度权限管理、会员订单单行筛选与快捷时间段、外部对接（大模型服务配置与AI服务场景设置）、自定义回收规则/白名单/公海领取限制/黑名单列表及系统日志。',
  handwrittenNotes: [
    '手写批注拍板 1：「目前审核类的放在自己现在的平台；CRM 做对应的入口」—— 订单详情等直接提供一键跳转现有 SUNSHINE 后台对应页入口',
    '手写批注标记 2：功能树上「◆ 分配与回收规则」旁标有手写 × 记号 —— 周二早会请与团队最终确认该子项是首期暂缓简化（仅保留手工分配/认领字典）还是保留基础到期提醒配置',
    '销售已提醒客户补件、客户已重新提交、审核员已通过申请，是三个截然不同的状态结果，数据同步须分别独立记录（PDF P14）',
  ],
  pdfReferencePages: '第 1、14、18、22 页',
  sharedDependencies: [
    'useCrmStore().staffList',
    'useCrmStore().currentUser',
    'useCrmStore().state.companies',
    'useCrmStore().state.leads',
    'useCrmStore().state.tasks',
    'useCrmStore().navigateToModule',
    'useCrmStore().pushBusEvent',
  ],
  subFeatures: [
    {
      id: '07-1',
      title: '个人设置、安全手机与工作邮箱状态',
      subtitle: '中英文姓名头像、安全手机验证与跳转 03 邮件绑定',
      tag: 'original',
      done: true,
      rules: [
        '账号信息支持中英文姓名、头像编辑，配备安全手机用于修改密码短信验证及异地/异常登录自动唤起手机验证码核验',
        '邮箱绑定模块清晰展示当前账号已绑定邮箱的正常/异常连通状态，点击新增绑定直接跳转一级类目【03 邮件】邮箱绑定功能',
      ],
    },
    {
      id: '07-2',
      title: '一级部门与员工账号管理',
      subtitle: '中英文名、独立手机号、详细弹窗与 ··· 折叠菜单',
      tag: 'original',
      done: true,
      rules: [
        '员工账号均包含中文姓名与英文姓名，独立列出手机号与所属部门；操作区提供【详细】及【···】折叠菜单，编辑弹窗与个人设置字段完全一致',
        '办理离职或调岗交接时将客户、商机、历史沟通及未结日程同步转交新负责人并保留原承诺日期',
      ],
    },
    {
      id: '07-3',
      title: '按单账号三级类目权限管理',
      subtitle: '01~07 全平台每一个三级类目独立授权',
      tag: 'original',
      done: true,
      rules: [
        '针对每个员工账号单独设置数据可见范围与公海脱敏开关，并细化到全平台 01~07 每一个三级类目的查看、新建/编辑、删除、导入导出与指派权限',
      ],
    },
    {
      id: '07-4',
      title: 'AI 服务单行接入与单功能模型路由',
      subtitle: '一行一模型展示 & 单个功能自由选模型',
      tag: 'suggested_ext',
      done: true,
      rules: [
        'DeepSeek、ChatGPT、Gemini 等模型接入采用清爽的一行一个列表布局，统一管控外部大模型脱敏字段红线',
        '场景权限细化到企业背调、海关合规、信用预评、双语跟进、邮件润色、查重归一化等单个功能，每个功能可独立选择调用不同模型',
      ],
    },
    {
      id: '07-5',
      title: '字段设置、回收规则与黑名单',
      subtitle: '线索/客户字段字典 & 超期回公海与整企禁联',
      tag: 'meeting_note',
      done: true,
      rules: [
        '统一维护线索与公司客户的预设字段、自定义扩展字段与参展场次字典；独立配置超期移除规则与整企黑名单禁联风控',
      ],
    },
    {
      id: '07-6',
      title: '全部订单（含时间筛选与详情）及平台操作日志',
      subtitle: '订单多维时间筛选 + 全账号操作日志多项筛选',
      tag: 'meeting_note',
      done: true,
      rules: [
        '订单管理精简为【全部订单】，提供关键词搜索、等级/状态/支付方式及起止时间筛选，保留独立订单详情页水单核销与会员周期同步',
        '平台日志保留【操作日志】，全面汇总各账号添加/导入/删除/合并/转移线索与客户、修改密码、修改权限等全部记录，支持多维度与多动作组合筛选',
      ],
    },
  ],
}
