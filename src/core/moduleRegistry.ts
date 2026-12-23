import type { Component } from 'vue'
import type { ModuleId, ModuleMeta } from '../shared/types'

import { moduleMeta as meta01 } from '../modules/01-workbench/module.meta'
import WorkbenchModule from '../modules/01-workbench/WorkbenchModule.vue'

import { moduleMeta as meta02 } from '../modules/02-dashboard/module.meta'
import DashboardModule from '../modules/02-dashboard/DashboardModule.vue'

import { moduleMeta as meta03 } from '../modules/03-email/module.meta'
import EmailModule from '../modules/03-email/EmailModule.vue'

import { moduleMeta as meta04 } from '../modules/04-dedup/module.meta'
import DedupModule from '../modules/04-dedup/DedupModule.vue'

import { moduleMeta as meta05 } from '../modules/05-leads/module.meta'
import LeadsModule from '../modules/05-leads/LeadsModule.vue'

import { moduleMeta as meta06 } from '../modules/06-customers/module.meta'
import CustomersModule from '../modules/06-customers/CustomersModule.vue'

import { moduleMeta as meta07 } from '../modules/07-admin/module.meta'
import AdminModule from '../modules/07-admin/AdminModule.vue'

export interface RegisteredCrmModule {
  meta: ModuleMeta
  component: Component
  folderPath: string
}

export const CRM_MODULES: RegisteredCrmModule[] = [
  { meta: meta01, component: WorkbenchModule, folderPath: 'src/modules/01-workbench/' },
  { meta: meta02, component: DashboardModule, folderPath: 'src/modules/02-dashboard/' },
  { meta: meta03, component: EmailModule, folderPath: 'src/modules/03-email/' },
  { meta: meta04, component: DedupModule, folderPath: 'src/modules/04-dedup/' },
  { meta: meta05, component: LeadsModule, folderPath: 'src/modules/05-leads/' },
  { meta: meta06, component: CustomersModule, folderPath: 'src/modules/06-customers/' },
  { meta: meta07, component: AdminModule, folderPath: 'src/modules/07-admin/' },
]

export function getModuleById(id: ModuleId): RegisteredCrmModule {
  return CRM_MODULES.find((m) => m.meta.id === id) || CRM_MODULES[5]
}
