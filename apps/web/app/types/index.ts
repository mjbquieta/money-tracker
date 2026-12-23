export type TransactionType = 'INCOME' | 'EXPENSE';

export type RecurrenceFrequency =
  | 'DAILY'
  | 'WEEKLY'
  | 'BIWEEKLY'
  | 'MONTHLY'
  | 'YEARLY';

export type CurrencyCode =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'PHP'
  | 'JPY'
  | 'AUD'
  | 'CAD'
  | 'SGD';

// User & Settings
export interface Settings {
  id: string;
  currency: string;
  createdAt: string;
  updatedAt: string | null;
}

export interface User {
  id: string;
  email: string;
  name: string | null;
  username: string;
  status: string;
  isTwoFactorEnabled?: boolean;
  createdAt: string;
  updatedAt: string;
  settings: Settings | null;
  categories?: Category[];
}

export interface LoginPayload {
  email?: string;
  username?: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  name: string;
  username: string;
  password: string;
  settings: {
    currency: string;
  };
}

export interface UpdateSettingsPayload {
  currency?: string;
}

export interface UpdateProfilePayload {
  name?: string;
  username?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

// Auth Sessions & 2FA
export interface Session {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  isCurrent: boolean;
}

export interface TwoFactorSetupResponse {
  secret: string;
  qrCodeDataUrl: string;
  otpAuthUrl: string;
}

export interface TwoFactorVerifyResponse {
  enabled: boolean;
  backupCodes: string[];
}

export interface BackupCodesResponse {
  backupCodes: string[];
}

// Categories
export interface CategoryParentSummary {
  id: string;
  name: string;
}

export interface CategorySummary {
  id: string;
  parentId: string | null;
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
  parent?: CategoryParentSummary | null;
}

export interface Category {
  id: string;
  userId: string;
  parentId: string | null;
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
  monthlyLimit: number | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCategoryPayload {
  name: string;
  type: TransactionType;
  parentId?: string | null;
  color?: string;
  icon?: string;
  monthlyLimit?: number | null;
}

export interface UpdateCategoryPayload {
  name?: string;
  parentId?: string | null;
  color?: string;
  icon?: string;
  monthlyLimit?: number | null;
}

// Transactions & Monthly Summary
export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  name: string;
  note: string | null;
  amount: number;
  date: string; // YYYY-MM-DD
  categoryId: string;
  category?: CategorySummary;
  recurringRuleId: string | null;
  occurrenceDate: string | null; // YYYY-MM-DD | null
  createdAt: string;
  updatedAt: string;
}

export interface TransactionPagination {
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface TransactionTotals {
  income: number;
  expenses: number;
  net: number;
}

export interface TransactionListResponse {
  items: Transaction[];
  pagination: TransactionPagination;
  totals: TransactionTotals;
}

export interface ExportTransactionsQuery {
  month?: string;
  startDate?: string;
  endDate?: string;
  type?: TransactionType;
  categoryId?: string;
  search?: string;
}

export interface TransactionQuery extends ExportTransactionsQuery {
  page?: number;
  limit?: number;
}

export interface CreateTransactionPayload {
  type: TransactionType;
  name: string;
  note?: string | null;
  amount: number;
  date: string; // YYYY-MM-DD
  categoryId: string;
}

export interface UpdateTransactionPayload {
  type?: TransactionType;
  name?: string;
  note?: string | null;
  amount?: number;
  date?: string; // YYYY-MM-DD
  categoryId?: string;
}

export interface MonthlyTrendPoint {
  month: string; // YYYY-MM
  label: string;
  income: number;
  expenses: number;
  net: number;
}

export interface CategoryBudgetSummary {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  spent: number;
  prevMonthSpent: number;
  deltaPercent: number | null;
  subcategoryCount: number;
  monthlyLimit: number | null;
  percentUsed: number | null;
  remaining: number | null;
}

export interface CategoryInsightsCategory {
  id: string;
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
  monthlyLimit: number | null;
}

export interface CategoryInsightsTrendPoint {
  month: string; // YYYY-MM
  label: string;
  spent: number;
}

export interface CategoryInsightsBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  isDirectParent: boolean;
  spent: number;
  sharePercent: number;
  transactionCount: number;
}

export interface CategoryInsights {
  category: CategoryInsightsCategory;
  month: string; // YYYY-MM
  totalSpent: number;
  prevMonthSpent: number;
  deltaPercent: number | null;
  monthlyLimit: number | null;
  percentUsed: number | null;
  remaining: number | null;
  trend: CategoryInsightsTrendPoint[];
  breakdown: CategoryInsightsBreakdownItem[];
  transactions: Transaction[];
}

export interface TransactionSuggestion {
  name: string;
  amount: number;
  categoryId: string;
  category: CategorySummary;
  count: number;
}

export interface MonthlySummary {
  month: string; // YYYY-MM
  income: number;
  expenses: number;
  net: number;
  savingsRate: number;
  dailyAvgSpend: number;
  daysElapsed: number;
  daysInMonth: number;
  netDeltaPercent: number | null;
  trend: MonthlyTrendPoint[];
  categories: CategoryBudgetSummary[];
  recentTransactions: Transaction[];
}

export interface CsvImportSkippedRow {
  row: number;
  reason: string;
}

export interface CsvImportResult {
  importedCount: number;
  categoriesCreated: number;
  skippedRows: CsvImportSkippedRow[];
}

// Recurring Rules
export interface RecurringRule {
  id: string;
  userId: string;
  type: TransactionType;
  name: string;
  note: string | null;
  amount: number;
  categoryId: string;
  category?: CategorySummary;
  frequency: RecurrenceFrequency;
  startDate: string; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD | null
  nextRunDate: string; // YYYY-MM-DD
  lastRunDate: string | null; // YYYY-MM-DD | null
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringRuleListResponse {
  items: RecurringRule[];
  monthlyIncomeTotal: number;
  monthlyExpenseTotal: number;
}

export interface CreateRecurringRulePayload {
  type: TransactionType;
  name: string;
  note?: string | null;
  amount: number;
  categoryId: string;
  frequency: RecurrenceFrequency;
  startDate: string; // YYYY-MM-DD
  endDate?: string | null; // YYYY-MM-DD | null
}

export interface UpdateRecurringRulePayload {
  type?: TransactionType;
  name?: string;
  note?: string | null;
  amount?: number;
  categoryId?: string;
  frequency?: RecurrenceFrequency;
  startDate?: string; // YYYY-MM-DD
  endDate?: string | null; // YYYY-MM-DD | null
  isActive?: boolean;
}

// API Envelope & Errors
export interface ApiError {
  statusCode: number;
  message: string | string[];
  error?: string;
}

export interface ApiResponseMeta {
  timestamp: string;
}

export interface ApiEnvelope<T = unknown> {
  data: T;
  meta: ApiResponseMeta;
}

export interface ApiErrorEnvelope {
  error: ApiError;
  meta: ApiResponseMeta;
}

// Roadmap & Feature Requests
export type FeatureRequestStatus =
  | 'REQUESTED'
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'SHIPPED';

export type FeatureRequestArea =
  | 'CORE'
  | 'BUDGETS'
  | 'ANALYTICS'
  | 'RECURRING'
  | 'MOBILE'
  | 'OTHER';

export type RoadmapSortOption = 'votes' | 'newest';

export interface RoadmapItem {
  id: string;
  title: string;
  description: string;
  status: FeatureRequestStatus;
  area: FeatureRequestArea;
  voteCount: number;
  hasVoted: boolean;
  isAuthor: boolean;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoadmapListResponse {
  isAdmin: boolean;
  items: RoadmapItem[];
}

export interface RoadmapQuery {
  status?: FeatureRequestStatus;
  area?: FeatureRequestArea;
  sort?: RoadmapSortOption;
}

export interface CreateRoadmapItemPayload {
  title: string;
  description: string;
  area?: FeatureRequestArea;
  status?: FeatureRequestStatus;
}

export interface UpdateRoadmapItemPayload {
  title?: string;
  description?: string;
  area?: FeatureRequestArea;
  status?: FeatureRequestStatus;
}

export interface ToggleVoteResponse {
  id: string;
  voteCount: number;
  hasVoted: boolean;
}
