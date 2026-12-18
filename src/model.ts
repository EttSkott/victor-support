export interface Connection {
  domain: string
  clientId: string
}

interface DirectoryObject {
  source?: 'ad' | 'cloud'
  distinguishedName?: string
}

interface SyncedObject extends DirectoryObject {
  onPremisesSyncEnabled?: boolean | null
  lastSynced?: string
}

export interface User extends SyncedObject {
  id: string
  name: string
  email: string
  upn?: string
  department: string
  jobTitle: string
  phone: string
  enabled: boolean | null
  locked?: boolean
  lastLogon?: string
  passwordSet?: string
  licenseIds: string[]
}

export interface Group extends SyncedObject {
  id: string
  name: string
  email: string
  description: string
  type: string
}

export interface Device extends DirectoryObject {
  id: string
  name: string
  user: string
  os: string
  version: string
  compliance: string
  lastSync: string
  serial: string
  model: string
  enabled?: boolean | null
  lastLogon?: string
}

export interface License {
  id: string
  name: string
  sku: string
  total: number
  used: number
}

export interface Service {
  id: string
  name: string
  status: string
}

export interface Data {
  users: User[]
  groups: Group[]
  devices: Device[]
  licenses: License[]
  services: Service[]
}

export type Module = keyof Data
export type DirectoryModule = 'users' | 'devices' | 'groups'
export type OverviewModule = Exclude<Module, DirectoryModule>

export interface Session {
  name: string
  email: string
  tenantId: string
  load<K extends OverviewModule>(key: K, interactive?: boolean): Promise<Data[K]>
  search<K extends DirectoryModule>(key: K, q: string, interactive?: boolean): Promise<Data[K]>
  members(groupId: string, interactive?: boolean): Promise<User[]>
  logout(): Promise<void>
}
