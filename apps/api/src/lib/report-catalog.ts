// Allowed entities, group-by fields, numeric fields and filter fields for the custom report builder.
export interface CatalogEntity {
  perm: string; model: string; ownerFields: string[];
  groupBy: [string, string][]; numeric: [string, string][]; filters: [string, string][];
}
export const CATALOG: Record<string, CatalogEntity> = {
  leads: {
    perm: 'leads', model: 'lead', ownerFields: ['ownerId'],
    groupBy: [['status', 'Status'], ['source', 'Source'], ['rating', 'Rating'], ['ownerName', 'Owner'], ['createdAt:month', 'Created (month)']],
    numeric: [['score', 'Score']], filters: [['status', 'Status'], ['source', 'Source'], ['rating', 'Rating'], ['score', 'Score'], ['ownerName', 'Owner']],
  },
  accounts: {
    perm: 'accounts', model: 'account', ownerFields: ['ownerId'],
    groupBy: [['industry', 'Industry'], ['country', 'Country'], ['city', 'City'], ['ownerName', 'Owner'], ['createdAt:month', 'Created (month)']],
    numeric: [['annualRevenue', 'Annual revenue'], ['employeeCount', 'Employees']], filters: [['industry', 'Industry'], ['country', 'Country'], ['city', 'City'], ['annualRevenue', 'Annual revenue']],
  },
  contacts: {
    perm: 'contacts', model: 'contact', ownerFields: ['ownerId'],
    groupBy: [['department', 'Department'], ['jobTitle', 'Job title'], ['accountName', 'Account'], ['ownerName', 'Owner'], ['createdAt:month', 'Created (month)']],
    numeric: [], filters: [['department', 'Department'], ['jobTitle', 'Job title'], ['accountName', 'Account']],
  },
  opportunities: {
    perm: 'opportunities', model: 'opportunity', ownerFields: ['ownerId'],
    groupBy: [['stageName', 'Stage'], ['accountName', 'Account'], ['ownerName', 'Owner'], ['currency', 'Currency'], ['expectedCloseDate:month', 'Expected close (month)'], ['closedAt:month', 'Closed (month)'], ['createdAt:month', 'Created (month)']],
    numeric: [['amountBase', 'Amount (base currency)'], ['probability', 'Probability']],
    filters: [['stageName', 'Stage'], ['accountName', 'Account'], ['ownerName', 'Owner'], ['currency', 'Currency'], ['amountBase', 'Amount (base currency)'], ['probability', 'Probability'], ['isWon', 'Is won'], ['isLost', 'Is lost']],
  },
  activities: {
    perm: 'activities', model: 'activity', ownerFields: ['assigneeId', 'createdById'],
    groupBy: [['type', 'Type'], ['status', 'Status'], ['priority', 'Priority'], ['ownerName', 'Assignee'], ['dueAt:month', 'Due (month)']],
    numeric: [], filters: [['type', 'Type'], ['status', 'Status'], ['priority', 'Priority'], ['ownerName', 'Assignee']],
  },
};
export const FILTER_OPS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'empty', 'notEmpty'];
