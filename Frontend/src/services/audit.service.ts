import apiClient from './api.client';
import { ApiResponse } from '../types/api.types';

export interface AuditLogChange {
  parameter: string;
  oldValue: string;
  newValue: string;
}

export interface AuditLogItem {
  id: string;
  actorId?: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  title: string;
  description: string;
  changes: AuditLogChange[];
  metadata: Record<string, unknown>;
  ipAddress?: string | null;
  createdAt: string;
}

export interface AuditLogAiSummary {
  summary: string;
  notablePatterns: string[];
  recommendations: string[];
  totalLogsAnalyzed: number;
  generatedAt: string;
}

export interface QueryAuditLogsParams {
  page?: number;
  limit?: number;
  action?: string;
  entityType?: string;
  search?: string;
}

export const auditService = {
  list: (params?: QueryAuditLogsParams): Promise<ApiResponse<AuditLogItem[]>> =>
    apiClient.get('/audit-logs', { params }),

  summarizeAi: (): Promise<ApiResponse<AuditLogAiSummary>> =>
    apiClient.post('/ai/audit-logs/summary'),
};

export default auditService;
