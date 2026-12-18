import {
  Activity,
  AppWindow,
  BookOpen,
  Boxes,
  CircleHelp,
  FileKey2,
  Globe2,
  Headset,
  KeyRound,
  LayoutDashboard,
  MonitorCog,
  MonitorSmartphone,
  NotebookPen,
  PanelsTopLeft,
  Settings,
  ShieldCheck,
  Terminal,
  Users,
  UsersRound,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { Data, Module } from './model'

export const pages = {
  home: ['Översikt', LayoutDashboard],
  users: ['Användare', Users],
  groups: ['Grupper', UsersRound],
  devices: ['Enheter', MonitorSmartphone],
  licenses: ['Licenser', FileKey2],
  services: ['Driftstatus', Activity],
  tools: ['Verktygslåda', Wrench],
  remote: ['Fjärrsupport', Headset],
  portals: ['Adminportaler', PanelsTopLeft],
  guides: ['Supportguider', BookOpen],
  settings: ['Inställningar', Settings],
  help: ['Hjälp', CircleHelp],
} satisfies Record<string, [string, LucideIcon]>
export type Page = keyof typeof pages
export const singular = {
  users: 'Användare',
  groups: 'Grupp',
  devices: 'Enhet',
  licenses: 'Licens',
  services: 'Tjänst',
}
export type Item = Data[Module][number] & { source?: 'ad' | 'cloud' }

export const guides = [
  {
    id: 'password',
    title: 'Återställ lösenord',
    icon: KeyRound,
    color: 'blue',
    portal: 'Entra ID',
    intro: 'Hjälp en användare som inte kommer in på sitt arbetskonto.',
    steps: [
      'Verifiera användarens identitet enligt organisationens rutin. Kontrollera sedan kontonamn och organisation.',
      'Ta reda på om kontot hanteras lokalt eller i molnet. Följ den lokala rutinen för synkroniserade konton utan återställning till Active Directory.',
      'Öppna Entra ID, välj Användare och rätt konto. Använd Återställ lösenord om din roll tillåter det.',
      'Följ organisationens rutin för säker överlämning. Låt användaren bekräfta att inloggningen fungerar. Spara inga lösenord i ärendet.',
    ],
  },
  {
    id: 'mfa',
    title: 'Hantera MFA',
    icon: ShieldCheck,
    color: 'purple',
    portal: 'Entra ID',
    intro: 'Felsök multifaktorautentisering vid exempelvis telefonbyte.',
    steps: [
      'Verifiera identiteten via en godkänd, oberoende kanal. Vid oväntade inloggningsförsök följer du säkerhetsrutinen.',
      'Öppna rätt organisation i Entra ID. Välj Användare, kontot och sedan Autentiseringsmetoder.',
      'Kontrollera vilka metoder som finns. Bekräfta att användaren kan registrera en ny metod innan något tas bort.',
      'Om er rutin kräver omregistrering ska en behörig administratör göra det i Entra. Bekräfta därefter en lyckad inloggning.',
    ],
  },
  {
    id: 'mail',
    title: 'E-post saknas',
    icon: AppWindow,
    color: 'cyan',
    portal: 'Exchange',
    intro: 'Spåra ett meddelande som inte har kommit fram.',
    steps: [
      'Samla avsändare, mottagare, tid och eventuellt meddelande-ID. Undvik att samla in innehållet.',
      'Kontrollera Exchange Online under Driftstatus. Jämför Outlook på webben med klienten.',
      'Öppna Exchange och välj E-postflöde och sedan Meddelandespårning. Avgränsa sökningen till rätt mottagare och tidsperiod.',
      'Kontrollera leveransstatus, skräppost och inkorgsregler. Eskalera misstänkta vidarebefordringar enligt er rutin.',
    ],
  },
  {
    id: 'enrollment',
    title: 'Intune-synk',
    icon: MonitorCog,
    color: 'orange',
    portal: 'Intune',
    intro: 'Undersök en Windows-enhet som saknar uppdaterade policyer.',
    steps: [
      'Sök under Enheter och kontrollera serienummer, registrerad användare, efterlevnad och tidpunkt för senaste synkronisering.',
      'Be användaren kontrollera nätverk, tid och datum på enheten.',
      'Kontrollera registreringen under Inställningar, Konton och Åtkomst till arbete eller skola. Välj det anslutna kontot och Info för att se synkronisering.',
      'Följ upp status i Intune. Dokumentera felkoder och kontrollera tilldelade policyer innan ärendet eskaleras.',
    ],
  },
]
export const shortcuts = [
  ...guides.slice(0, 2),
  { id: 'devices', title: 'Enhetskontroll', icon: MonitorCog, color: 'cyan' },
  { id: 'remote', title: 'Fjärrsupport', icon: Headset, color: 'orange' },
  { id: 'dns', title: 'DNS-kontroll', icon: Globe2, color: 'green' },
  { id: 'commands', title: 'PowerShell', icon: Terminal, color: 'indigo' },
  { id: 'notes', title: 'Ny anteckning', icon: NotebookPen, color: 'blue' },
  { id: 'portals', title: 'Adminportaler', icon: Boxes, color: 'purple' },
  ...guides.slice(2),
]
export const defaultShortcuts = shortcuts.slice(0, 6).map((action) => action.id)

export const portals = [
  ['Microsoft 365', 'admin.microsoft.com', 'Användare, licenser och tjänststatus'],
  ['Entra ID', 'entra.microsoft.com', 'Identiteter, grupper och autentisering'],
  ['Intune', 'intune.microsoft.com', 'Enheter, appar och policyer'],
  ['Exchange', 'admin.exchange.microsoft.com', 'Postlådor och meddelandespårning'],
  ['Teams', 'admin.teams.microsoft.com', 'Möten, telefoni och team'],
  ['Defender', 'security.microsoft.com', 'Incidenter och säkerhetsaviseringar'],
  ['Azure', 'portal.azure.com', 'Resurser och prenumerationer'],
  ['Purview', 'purview.microsoft.com', 'Dataskydd och regelefterlevnad'],
  ['Power Platform', 'admin.powerplatform.microsoft.com', 'Miljöer, appar och flöden'],
  ['Outlook', 'outlook.office.com', 'E-post och kalender på webben'],
]
export function portalUrl(name: string) {
  return 'https://' + (portals.find((row) => row[0] === name) || portals[0])[1] + '/'
}
export function normalize(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}
export function matches(item: Item, query: string) {
  return (
    !query ||
    normalize(
      Object.values(item)
        .filter((field) => typeof field === 'string')
        .join(' '),
    ).includes(normalize(query))
  )
}
export function description(item: Item) {
  if ('email' in item) return item.email || ('type' in item ? item.type : item.jobTitle)
  if ('user' in item) return item.user || item.os
  if ('sku' in item) return item.sku
  return health(item.status).label
}
export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase()
}
export function health(status: string) {
  switch (status) {
    case 'serviceOperational':
    case 'serviceRestored':
    case 'postIncidentReviewPublished':
      return { label: 'I drift', tone: 'good' }
    case 'serviceDegradation':
      return { label: 'Nedsatt prestanda', tone: 'warning' }
    case 'serviceInterruption':
      return { label: 'Avbrott', tone: 'bad' }
    case 'investigating':
      return { label: 'Utreds', tone: 'warning' }
    case 'restoringService':
    case 'verifyingService':
      return { label: 'Återställs', tone: 'warning' }
    case 'extendedRecovery':
      return { label: 'Förlängd återställning', tone: 'warning' }
    case 'falsePositive':
      return { label: 'Falsklarm', tone: 'neutral' }
    case 'investigationSuspended':
      return { label: 'Utredning pausad', tone: 'warning' }
    case 'mitigatedExternal':
    case 'mitigated':
      return { label: 'Påverkan begränsad', tone: 'neutral' }
    case 'resolved':
      return { label: 'Åtgärdat', tone: 'good' }
    default:
      return { label: status || 'Okänd', tone: 'neutral' }
  }
}
export function stateOf(item: Item) {
  if ('locked' in item && item.locked && item.enabled) return { label: 'Utelåst', tone: 'warning' }
  if ('enabled' in item)
    return item.enabled === null
      ? { label: 'Okänd', tone: 'neutral' }
      : item.enabled
        ? { label: 'Aktiv', tone: 'good' }
        : { label: 'Inaktiverad', tone: 'bad' }
  if ('compliance' in item)
    return item.compliance === 'compliant'
      ? { label: 'Godkänd', tone: 'good' }
      : item.compliance === 'noncompliant'
        ? { label: 'Avvikelse', tone: 'warning' }
        : { label: item.compliance === 'unknown' ? 'Okänd' : item.compliance || 'Okänd', tone: 'neutral' }
  if ('total' in item)
    return {
      label:
        item.used > item.total
          ? item.used - item.total + ' över gränsen'
          : item.total - item.used + ' lediga',
      tone: item.total > item.used ? 'good' : 'warning',
    }
  if ('type' in item) return { label: item.type, tone: 'neutral' }
  return health(item.status)
}
export const isIssue = (s: Data['services'][number]) => ['warning', 'bad'].includes(health(s.status).tone)

export function relative(when: number) {
  const n = Math.max(0, Math.floor((Date.now() - when) / 60000))
  if (n < 1) return 'Just nu'
  if (n < 60) return n + ' min sedan'
  if (n < 1440) return Math.floor(n / 60) + ' tim sedan'
  return new Date(when).toLocaleDateString('sv-SE')
}
