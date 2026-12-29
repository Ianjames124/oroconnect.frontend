/**
 * The seven sections of the admin panel and the pages inside each one.
 * `count` names a number from useCounts.js. Every page keeps the address it always had.
 */
export const ADMIN_SECTIONS = [
  { key: 'today', label: 'Today', icon: 'sun', tabs: [{ to: '/dashboard', label: 'Today' }] },
  {
    key: 'documents',
    label: 'Documents',
    icon: 'doc',
    tabs: [
      { to: '/documents', label: 'Request board', count: 'documents' },
      { to: '/payments', label: 'Payments', count: 'payments' },
      { to: '/document-types', label: 'Types and fees' },
    ],
  },
  {
    key: 'residents',
    label: 'Residents',
    icon: 'users',
    tabs: [
      { to: '/residents', label: 'Masterlist' },
      { to: '/verification-queue', label: 'ID verification', count: 'verification' },
      { to: '/linked-accounts', label: 'Linked accounts' },
    ],
  },
  {
    key: 'appointments',
    label: 'Appointments',
    short: 'Visits',
    icon: 'cal',
    tabs: [
      { to: '/appointments', label: 'Calendar', count: 'appointments' },
      { to: '/appointment-settings', label: 'Office hours' },
      { to: '/appointment-announcements', label: 'Closures and notices' },
      { to: '/barangay-officials', label: 'Officials' },
    ],
  },
  {
    key: 'complaints',
    label: 'Complaints',
    icon: 'chat',
    tabs: [{ to: '/complaints', label: 'Complaints', count: 'complaints' }],
  },
  {
    key: 'messages',
    label: 'Messages',
    icon: 'horn',
    tabs: [
      { to: '/announcements', label: 'Announcements' },
      { to: '/notifications', label: 'Delivery log' },
      { to: '/sms', label: 'SMS' },
      { to: '/scheduled-notifications', label: 'Scheduled' },
    ],
  },
  {
    key: 'reports',
    label: 'Reports',
    icon: 'list',
    tabs: [
      { to: '/activity-logs', label: 'Activity log' },
      { to: '/ocr', label: 'ID scanning' },
      { to: '/identity-verification', label: 'Verification results' },
    ],
  },
]

export const ADMIN_PAGES = ADMIN_SECTIONS.flatMap((section) =>
  section.tabs.map((tab) => ({ ...tab, icon: section.icon, section: section.label })))

/** A page below a tab, such as /residents/import, belongs to that tab. */
export const inTab = (tab, pathname) => pathname === tab.to || pathname.startsWith(`${tab.to}/`)

export const sectionOf = (pathname) =>
  ADMIN_SECTIONS.find((section) => section.tabs.some((tab) => inTab(tab, pathname))) ?? null

/** Total for a section; null when none of its numbers are known, so a failure never reads as zero. */
export function sectionCount(section, counts) {
  const known = section.tabs.map((tab) => counts[tab.count]).filter((value) => value != null)
  return known.length ? known.reduce((sum, value) => sum + value, 0) : null
}

/** "New" menu and search actions. `intent` tells the page what to open when it arrives. */
export const ADMIN_ACTIONS = [
  { label: 'Walk-in request', icon: 'doc', to: '/documents', intent: { open: 'new' } },
  { label: 'Book a visit', icon: 'cal', to: '/appointments', intent: { open: 'new' } },
  { label: 'Add resident', icon: 'users', to: '/residents', intent: { open: 'new' } },
  { label: 'Record a complaint', icon: 'chat', to: '/complaints', intent: { open: 'new' } },
  { label: 'Announcement', icon: 'horn', to: '/announcements', intent: { open: 'new' } },
]
