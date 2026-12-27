export type ContractStatus = 'ACTIVE' | 'COMPLETED';

export interface ContractDinasSummary {
  id: string;
  fullName: string;
  username: string;
  email?: string;
  companyOrAgency?: string | null;
}

export interface ContractCreatorSummary {
  id: string;
  fullName: string;
  username: string;
}

export interface ContractItem {
  id: string;
  name: string;
  activityType: string;
  spkNumber: string;
  spmkNumber: string;
  startDate: string;
  endDate: string;
  contractValue: string | number;
  fundingSource: string;
  description: string | null;
  status: ContractStatus;
  dinasId: string | null;
  dinas?: ContractDinasSummary | null;
  createdById?: string | null;
  createdBy?: ContractCreatorSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateContractPayload {
  name: string;
  activityType: string;
  spkNumber: string;
  spmkNumber: string;
  startDate: string;
  endDate: string;
  contractValue: number;
  fundingSource: string;
  description?: string;
  status?: ContractStatus;
  dinasId: string;
}

export type UpdateContractPayload = Partial<CreateContractPayload>;

export interface DinasOption {
  id: string;
  fullName: string;
  username: string;
  email: string;
  companyOrAgency?: string | null;
}

export interface ContractAiBrief {
  executiveBrief: string;
  missingOrWeakFields: string[];
  reviewNotes: string[];
  contractId: string;
  generatedAt: string;
}

export interface QueryContractsParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: ContractStatus;
}
