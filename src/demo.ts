import type { Data, Device, User } from './model'

// Nordvik AB is fictional. Only the public Microsoft product identifiers are real.
const products = {
  business: {
    id: 'cbdc14ab-d96c-4c30-b9f4-6ada7cdc1d46',
    sku: 'SPB',
    name: 'Microsoft 365 Business Premium',
    total: 16,
  },
  e3: { id: '05e9a617-0261-4cee-bb44-138d3ef5d965', sku: 'SPE_E3', name: 'Microsoft 365 E3', total: 8 },
  bi: { id: 'f8a1db68-be16-40ed-86d5-cb42ce701560', sku: 'POWER_BI_PRO', name: 'Power BI Pro', total: 6 },
  teams: {
    id: '6432c818-bcef-43b6-9290-aec052964950',
    sku: 'M365_TEAMS_PREMIUM',
    name: 'Microsoft Teams Premium',
    total: 5,
  },
}

type Employee = [
  name: string,
  department: string,
  title: string,
  plans: (keyof typeof products)[],
  enabled?: boolean,
]
const employees: Employee[] = [
  ['Elsa Lindberg', 'Marknad', 'Marknadschef', ['business', 'teams']],
  ['Johan Andersson', 'IT', 'Supporttekniker', ['e3']],
  ['Sara Berg', 'Ekonomi', 'Ekonomichef', ['e3', 'bi']],
  ['Amir Nordin', 'Försäljning', 'Kundansvarig', ['business', 'teams']],
  ['Linnea Öst', 'HR', 'HR-specialist', ['business']],
  ['Oscar Sjöberg', 'Ekonomi', 'Controller', ['business', 'bi']],
  ['Nora Khalil', 'IT', 'Systemförvaltare', ['e3']],
  ['Hugo Lundqvist', 'Kundservice', 'Kundrådgivare', ['business']],
  ['Alva Ekström', 'Marknad', 'Kommunikatör', ['business']],
  ['Viktor Blom', 'Försäljning', 'Försäljningschef', ['e3', 'bi', 'teams']],
  ['Fatima Hassan', 'Kundservice', 'Teamledare', ['business', 'bi']],
  ['Erik Wik', 'HR', 'Rekryterare', [], false],
  ['Maja Holm', 'Ekonomi', 'Ekonomiassistent', ['business']],
  ['Noah Svensson', 'Kundservice', 'Kundrådgivare', ['business']],
  ['Tove Åberg', 'IT', 'IT-chef', ['e3', 'bi']],
  ['Leo Wallin', 'Försäljning', 'Säljare', ['business']],
  ['Ida Dahl', 'Marknad', 'Grafisk formgivare', ['business']],
  ['David Tran', 'IT', 'Drifttekniker', ['e3']],
  ['Elin Larsson', 'HR', 'HR-chef', ['e3', 'teams']],
  ['Simon Lund', 'Försäljning', 'Säljare', ['business']],
  ['Sofia Ek', 'HR', 'Lönespecialist', ['business']],
  ['Adam Nyström', 'Kundservice', 'Kundrådgivare', [], false],
  ['Clara Norén', 'Försäljning', 'Säljkoordinator', ['business']],
  ['August Ström', 'IT', 'Praktikant', []],
]

function address(name: string) {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replaceAll(' ', '.') + '@nordvik.example'
  )
}

const users: User[] = employees.map(([name, department, jobTitle, plans, enabled = true], index) => ({
  id: `user-${index + 1}`,
  name,
  email: address(name),
  department,
  jobTitle,
  phone: `Anknytning ${101 + index}`,
  enabled,
  licenseIds: plans.map((plan) => products[plan].id),
}))

const groups: Data['groups'] = [
  {
    id: 'all',
    name: 'Alla medarbetare',
    email: address('alla'),
    type: 'Distribution',
    description: 'Intern information till alla anställda på Nordvik AB.',
  },
  ...['IT', 'Ekonomi', 'Marknad', 'Försäljning', 'HR', 'Kundservice'].map((name) => ({
    id: 'dept-' + name,
    name,
    email: address(name),
    type: 'Microsoft 365',
    description: `Gemensam e-post, kalender och filer för avdelningen ${name}.`,
  })),
  {
    id: 'pilot',
    name: 'Intune – pilotgrupp',
    email: '',
    type: 'Säkerhet',
    description: 'Test av nya enhetspolicyer före bred utrullning.',
  },
]

export const demoMembers: Record<string, string[]> = Object.fromEntries(
  groups.map((group) => [
    group.id,
    users
      .filter(
        (user) =>
          user.enabled &&
          (group.id === 'all' ||
            (group.id === 'pilot'
              ? ['user-1', 'user-2', 'user-7', 'user-18'].includes(user.id)
              : group.name === user.department)),
      )
      .map((user) => user.id),
  ]),
)

const hardware = {
  lenovo: ['PC', 'Windows', '10.0.26100.4652', 'ThinkPad T14 Gen 5'],
  dell: ['PC', 'Windows', '10.0.26100.4484', 'Latitude 5450'],
  hp: ['PC', 'Windows', '10.0.22631.5472', 'EliteBook 840 G11'],
  mac: ['MAC', 'macOS', '15.5', 'MacBook Air M3'],
  iphone: ['IOS', 'iOS', '18.5', 'iPhone 16'],
  galaxy: ['AND', 'Android', '15', 'Galaxy S24'],
} as const

type InventoryItem = [employee: number, model: keyof typeof hardware, minutesAgo: number, compliance?: string]
const inventory: InventoryItem[] = [
  [1, 'lenovo', 6],
  [2, 'dell', 12, 'noncompliant'],
  [3, 'hp', 18],
  [1, 'iphone', 32],
  [4, 'lenovo', 43],
  [5, 'dell', 57],
  [6, 'hp', 64],
  [7, 'lenovo', 78],
  [8, 'dell', 104],
  [9, 'mac', 153],
  [10, 'galaxy', 202],
  [11, 'hp', 231],
  [13, 'dell', 310],
  [14, 'lenovo', 353],
  [15, 'lenovo', 424],
  [16, 'iphone', 880],
  [17, 'mac', 2834, 'noncompliant'],
  [18, 'hp', 17280, 'unknown'],
]

// Keep the relative sync times useful even when the demo is opened months later.
const now = Date.now()
const devices: Device[] = inventory.map(([employee, kind, minutesAgo, compliance = 'compliant'], index) => {
  const [prefix, os, version, model] = hardware[kind]
  const number = String(index + 1).padStart(3, '0')
  return {
    id: 'device-' + number,
    name: `NV-${prefix}-${number}`,
    serial: 'DEMO-NV-' + number,
    user: users[employee - 1]!.email,
    os,
    version,
    model,
    compliance,
    lastSync: new Date(now - minutesAgo * 60_000).toISOString(),
  }
})

export const demo: Data = {
  users,
  groups,
  devices,
  licenses: Object.values(products).map((product) => ({
    ...product,
    used: users.filter((user) => user.licenseIds.includes(product.id)).length,
  })),
  services: [
    'Exchange Online',
    'Microsoft Teams',
    'SharePoint Online',
    'OneDrive for Business',
    'Microsoft Intune',
    'Microsoft 365 suite',
    'Microsoft Entra',
  ].map((name) => ({
    id: name,
    name,
    status: name === 'Microsoft Teams' ? 'serviceDegradation' : 'serviceOperational',
  })),
}
