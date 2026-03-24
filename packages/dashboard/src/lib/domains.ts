export const DOMAIN_ORDER = [
  'backend',
  'frontend',
  'api',
  'database',
  'infrastructure',
  'ui-ux',
  'mobile',
  'architecture',
  'security',
  'performance',
  'testing',
  'documentation',
  'product',
  'business',
] as const

export type Domain = (typeof DOMAIN_ORDER)[number]

export const DOMAIN_LABEL: Record<string, string> = {
  backend: 'Backend',
  frontend: 'Frontend',
  api: 'API',
  database: 'Database',
  infrastructure: 'Infrastructure',
  'ui-ux': 'UI / UX',
  mobile: 'Mobile',
  architecture: 'Architecture',
  security: 'Security',
  performance: 'Performance',
  testing: 'Testing',
  documentation: 'Documentation',
  product: 'Product',
  business: 'Business',
  other: 'Other',
}

export function isDomain(value: string): value is Domain {
  return (DOMAIN_ORDER as readonly string[]).includes(value)
}
