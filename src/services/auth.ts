import apiClient from './api';
import type { AuthUser, UserRole } from '../types';

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface CreateUserPayload {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
}

export const getAuthStatus = () =>
  apiClient.get<{ configured: boolean }>('/auth/status');

export const getCurrentUser = () =>
  apiClient.get<{ user: AuthUser }>('/auth/me');

export const updateProfile = (data: { username: string; displayName: string; password?: string }) =>
  apiClient.patch<{ user: AuthUser }>('/auth/profile', data);

export const setupAdmin = (data: { username: string; displayName: string; password: string }) =>
  apiClient.post<AuthResponse>('/auth/setup', data);

export const login = (data: { username: string; password: string }) =>
  apiClient.post<AuthResponse>('/auth/login', data);

export const logout = () =>
  apiClient.post('/auth/logout');

export const getUsers = () =>
  apiClient.get<AuthUser[]>('/users');

export const createUser = (data: CreateUserPayload) =>
  apiClient.post<AuthUser>('/users', data);

export const updateUser = (id: number, data: Partial<Pick<AuthUser, 'displayName' | 'role' | 'isActive'>> & { password?: string }) =>
  apiClient.patch<AuthUser>(`/users?id=${id}`, data);
