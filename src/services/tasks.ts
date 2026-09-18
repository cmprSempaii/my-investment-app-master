import apiClient from './api';
import { Task } from '../types';

export const getTasks = (includeArchived = false) =>
  apiClient.get<Task[]>(`/tasks${!includeArchived ? '?isArchived=false' : ''}`);

export const getTasksByProject = (projectId: number) =>
  apiClient.get<Task[]>(`/tasks?projectId=${projectId}`);

export const createTask = (data: Omit<Task, 'id'>) =>
  apiClient.post<Task>('/tasks', data);

export const updateTask = (id: number, data: Partial<Task>) =>
  apiClient.patch<Task>(`/tasks/${id}`, data);

export const archiveTask = (id: number, archived: boolean) =>
  apiClient.patch(`/tasks/${id}`, { isArchived: archived });