import apiClient from './api';
import type { ExpertReview, ProjectApproval, ProjectBudgetItem, ProcurementItem } from '../types';

const getByProject = <T extends { projectId: number }>(items: T[], projectId: number) =>
  items.filter(item => Number(item.projectId) === Number(projectId));

export const getProjectBudget = async (projectId?: number) => {
  const response = await apiClient.get<ProjectBudgetItem[]>('/projectBudgets');
  response.data = (projectId === undefined ? response.data : getByProject(response.data, projectId))
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate));
  return response;
};

export const createBudgetItem = (data: Omit<ProjectBudgetItem, 'id'>) =>
  apiClient.post<ProjectBudgetItem>('/projectBudgets', data);

export const updateBudgetItem = (id: number, data: Partial<ProjectBudgetItem>) =>
  apiClient.patch<ProjectBudgetItem>(`/projectBudgets/${id}`, data);

export const deleteBudgetItem = (id: number) =>
  apiClient.delete(`/projectBudgets/${id}`);

export const getProcurementItems = async (projectId?: number) => {
  const response = await apiClient.get<ProcurementItem[]>('/procurementItems');
  if (projectId !== undefined) response.data = getByProject(response.data, projectId);
  return response;
};

export const createProcurementItem = (data: Omit<ProcurementItem, 'id'>) =>
  apiClient.post<ProcurementItem>('/procurementItems', data);

export const updateProcurementItem = (id: number, data: Partial<ProcurementItem>) =>
  apiClient.patch<ProcurementItem>(`/procurementItems/${id}`, data);

export const deleteProcurementItem = (id: number) =>
  apiClient.delete(`/procurementItems/${id}`);

export const getExpertReviews = async (projectId: number) => {
  const response = await apiClient.get<ExpertReview[]>('/expertReviews');
  response.data = getByProject(response.data, projectId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return response;
};

export const createExpertReview = (data: Omit<ExpertReview, 'id'>) =>
  apiClient.post<ExpertReview>('/expertReviews', data);

export const updateExpertReview = (id: number, data: Partial<ExpertReview>) =>
  apiClient.patch<ExpertReview>(`/expertReviews/${id}`, data);

export const getProjectApprovals = async (projectId: number) => {
  const response = await apiClient.get<ProjectApproval[]>('/projectApprovals');
  response.data = getByProject(response.data, projectId)
    .sort((a, b) => a.requestedAt.localeCompare(b.requestedAt));
  return response;
};

export const createProjectApproval = (data: Omit<ProjectApproval, 'id'>) =>
  apiClient.post<ProjectApproval>('/projectApprovals', data);

export const updateProjectApproval = (id: number, data: Partial<ProjectApproval>) =>
  apiClient.patch<ProjectApproval>(`/projectApprovals/${id}`, data);
