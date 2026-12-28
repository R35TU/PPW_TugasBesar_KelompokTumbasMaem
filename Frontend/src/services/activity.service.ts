import apiClient from './api.client';
import { ApiResponse } from '../types/api.types';
import {
  ActivitiesListMeta,
  ActivityDetail,
  ActivityItem,
  AiSuggestWorkItemsResponse,
  CreateActivityPayload,
  CreateWorkItemPayload,
  QueryActivitiesParams,
  UpdateActivityPayload,
  UpdateWorkItemPayload,
  WorkItemProgress,
} from '../types/activity.types';

export interface ActivitiesListResponse {
  success: boolean;
  data: ActivityItem[];
  meta: ActivitiesListMeta;
}

export interface WorkItemsListResponse {
  success: boolean;
  data: WorkItemProgress[];
  meta: {
    activityId: string;
    totalWorkItems: number;
    totalValue: number;
    totalWeightPercent: number;
    progressPercent: number;
  };
}

export const activityService = {
  listByContract: (
    contractId: string,
    params?: QueryActivitiesParams,
  ): Promise<ActivitiesListResponse> => {
    const cleanParams: Record<string, string | number> = {};
    if (params?.page) cleanParams.page = params.page;
    if (params?.limit) cleanParams.limit = params.limit;
    if (params?.search) cleanParams.search = params.search;
    if (params?.status) cleanParams.status = params.status;
    return apiClient.get(`/contracts/${contractId}/activities`, {
      params: cleanParams,
    });
  },

  getById: (id: string): Promise<ApiResponse<ActivityDetail>> =>
    apiClient.get(`/activities/${id}`),

  create: (
    contractId: string,
    payload: CreateActivityPayload,
  ): Promise<ApiResponse<ActivityItem>> =>
    apiClient.post(`/contracts/${contractId}/activities`, payload),

  update: (
    id: string,
    payload: UpdateActivityPayload,
  ): Promise<ApiResponse<ActivityItem>> =>
    apiClient.patch(`/activities/${id}`, payload),

  remove: (id: string): Promise<void> => apiClient.delete(`/activities/${id}`),

  listWorkItems: (activityId: string): Promise<WorkItemsListResponse> =>
    apiClient.get(`/activities/${activityId}/work-items`),

  createWorkItem: (
    activityId: string,
    payload: CreateWorkItemPayload,
  ): Promise<ApiResponse<WorkItemProgress>> =>
    apiClient.post(`/activities/${activityId}/work-items`, payload),

  updateWorkItem: (
    id: string,
    payload: UpdateWorkItemPayload,
  ): Promise<ApiResponse<WorkItemProgress>> =>
    apiClient.patch(`/work-items/${id}`, payload),

  removeWorkItem: (id: string): Promise<void> =>
    apiClient.delete(`/work-items/${id}`),

  suggestWorkItems: (
    activityId: string,
    additionalContext?: string,
  ): Promise<ApiResponse<AiSuggestWorkItemsResponse>> =>
    apiClient.post(`/ai/activities/${activityId}/suggest-work-items`, {
      ...(additionalContext?.trim()
        ? { additionalContext: additionalContext.trim() }
        : {}),
    }),
};

export default activityService;
