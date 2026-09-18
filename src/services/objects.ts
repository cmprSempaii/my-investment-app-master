import apiClient from './api';
import { InvestmentObject } from '../types';

export const getObjects = (includeArchived = false) =>
  apiClient.get<InvestmentObject[]>(`/investmentObjects${!includeArchived ? '?isArchived=false' : ''}`);

export const getObjectsByProject = (projectId: number, includeArchived = false) =>
  apiClient.get<InvestmentObject[]>(`/investmentObjects?projectId=${projectId}&${!includeArchived ? 'isArchived=false&' : ''}_sort=id`);

export const createObject = (data: Omit<InvestmentObject, 'id'>) =>
  apiClient.post<InvestmentObject>('/investmentObjects', data);

export const updateObject = (id: number, data: Partial<InvestmentObject>) =>
  apiClient.patch<InvestmentObject>(`/investmentObjects/${id}`, data);

export const archiveObject = (id: number, archived: boolean) =>
  apiClient.patch(`/investmentObjects/${id}`, { isArchived: archived });

export const deleteObject = (id: number) =>
  apiClient.delete(`/investmentObjects/${id}`);