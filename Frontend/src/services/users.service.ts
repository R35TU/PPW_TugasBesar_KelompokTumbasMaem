import apiClient from './api.client';
import { ApiResponse } from '../types/api.types';
import { CreateUserPayload, UpdateUserPayload, UserProfile } from '../types/auth.types';

export interface QueryUsersParams {
  page?: number;
  limit?: number;
  role?: string;
  search?: string;
  isActive?: boolean;
}

export const usersService = {
  list: (params?: QueryUsersParams): Promise<ApiResponse<UserProfile[]>> =>
    apiClient.get('/users', { params }),

  getById: (id: string): Promise<ApiResponse<UserProfile>> =>
    apiClient.get(`/users/${id}`),

  create: (payload: CreateUserPayload): Promise<ApiResponse<UserProfile>> =>
    apiClient.post('/users', payload),

  update: (id: string, payload: UpdateUserPayload): Promise<ApiResponse<UserProfile>> =>
    apiClient.patch(`/users/${id}`, payload),

  remove: (id: string): Promise<ApiResponse<{ id: string }>> =>
    apiClient.delete(`/users/${id}`),
};

export default usersService;
