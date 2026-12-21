export type UserRole = 'ADMIN' | 'KONSULTAN' | 'DINAS';

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  fullName: string;
  name?: string;
  phone?: string | null;
  companyOrAgency?: string | null;
  role: UserRole | string;
  isActive?: boolean;
  avatarUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface CreateUserPayload {
  username: string;
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  companyOrAgency?: string;
  role: UserRole;
  isActive?: boolean;
}

export interface UpdateUserPayload {
  username?: string;
  email?: string;
  password?: string;
  fullName?: string;
  phone?: string;
  companyOrAgency?: string;
  role?: UserRole;
  isActive?: boolean;
}

export interface UpdateProfilePayload {
  fullName?: string;
  email?: string;
  phone?: string;
  companyOrAgency?: string;
  avatarUrl?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface AuthResponseData {
  user: UserProfile;
  token: string;
  accessToken?: string;
}
