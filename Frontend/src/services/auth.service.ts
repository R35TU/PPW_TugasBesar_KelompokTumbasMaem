import apiClient from './api.client';
import { ApiResponse } from '../types/api.types';
import {
  AuthResponseData,
  ChangePasswordPayload,
  CreateUserPayload,
  LoginCredentials,
  UpdateProfilePayload,
  UserProfile,
} from '../types/auth.types';

export const authService = {
  login: async (credentials: LoginCredentials): Promise<ApiResponse<AuthResponseData>> => {
    return apiClient.post<any, ApiResponse<AuthResponseData>>('/auth/login', credentials);
  },

  register: async (payload: CreateUserPayload): Promise<ApiResponse<UserProfile>> => {
    return apiClient.post<any, ApiResponse<UserProfile>>('/auth/register', payload);
  },

  getMe: async (): Promise<ApiResponse<UserProfile>> => {
    return apiClient.get<any, ApiResponse<UserProfile>>('/auth/me');
  },

  updateMe: async (payload: UpdateProfilePayload): Promise<ApiResponse<UserProfile>> => {
    return apiClient.patch<any, ApiResponse<UserProfile>>('/auth/me', payload);
  },

  changePassword: async (payload: ChangePasswordPayload): Promise<ApiResponse<null>> => {
    return apiClient.patch<any, ApiResponse<null>>('/auth/changepassword', payload);
  },

  logout: async (): Promise<void> => {
    localStorage.removeItem('tata_saka_token');
    localStorage.removeItem('tata_saka_user');
  },
};

export default authService;
