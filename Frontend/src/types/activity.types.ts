export type ActivityStatus = 'ACTIVE' | 'COMPLETED';

export interface ActivityContractSummary {
  id: string;
  name: string;
  spkNumber: string;
  activityType: string;
  startDate: string;
  endDate: string;
  status: string;
  dinasId: string | null;
  dinas?: {
    id: string;
    fullName: string;
    companyOrAgency?: string | null;
  } | null;
}

export interface WorkItemProgress {
  id: string;
  activityId?: string;
  divisionName: string | null;
  paymentCode: string | null;
  description: string;
  unit: string;
  targetVolume: number;
  unitPrice: number;
  itemValue: number;
  weightPercent: number;
  realizedVolume: number;
  remainingVolume: number;
  rawCompletionPercent: number;
  effectiveCompletionPercent: number;
  progressContribution: number;
  isOverTarget: boolean;
  overTargetVolume: number;
}

export interface ActivityItem {
  id: string;
  contractId: string;
  name: string;
  location: string;
  contractorName: string;
  startDate: string;
  endDate: string;
  contractValue: number;
  status: ActivityStatus;
  createdAt: string;
  updatedAt: string;
  contract: ActivityContractSummary;
  workItemsCount: number;
  dailyReportsCount: number;
  progressPercent: number;
  totalRkkValue: number;
  totalWeightPercent: number;
}

export interface ActivityDetail extends ActivityItem {
  workItems: WorkItemProgress[];
}

export interface CreateActivityPayload {
  name: string;
  location: string;
  contractorName: string;
  startDate: string;
  endDate: string;
  contractValue?: number;
  status?: ActivityStatus;
}

export type UpdateActivityPayload = Partial<CreateActivityPayload>;

export interface QueryActivitiesParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: ActivityStatus;
}

export interface ActivitiesListMeta {
  currentPage: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
  contractId: string;
  contractProgressPercent: number;
}

export interface CreateWorkItemPayload {
  divisionName?: string;
  paymentCode?: string;
  description: string;
  unit: string;
  targetVolume: number;
  unitPrice: number;
}

export type UpdateWorkItemPayload = Partial<CreateWorkItemPayload>;

export interface WorkItemSuggestion {
  divisionName: string;
  description: string;
  unit: string;
}

export interface AiSuggestWorkItemsResponse {
  activityId: string;
  suggestions: WorkItemSuggestion[];
  disclaimer: string;
  generatedAt: string;
}
