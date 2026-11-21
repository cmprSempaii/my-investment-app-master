import apiClient from './api';
import { Project } from '../types';

export const getProjects = (isArchived?: boolean) =>
  apiClient.get<Project[]>(`/projects${isArchived === undefined ? '' : `?isArchived=${isArchived}`}`);

export const getProjectById = (id: number) =>
  apiClient.get<Project>(`/projects/${id}`);

export const createProject = (data: Omit<Project, 'id'>) =>
  apiClient.post<Project>('/projects', data);

export const updateProject = (id: number, data: Partial<Project>) =>
  apiClient.patch<Project>(`/projects/${id}`, data);

export const archiveProject = (id: number, archived: boolean) =>
  apiClient.patch(`/projects/${id}`, { isArchived: archived });