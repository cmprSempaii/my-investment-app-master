import apiClient from './api';
import { Employee, ObjectType, Department, TaskStatus } from '../types';

// Employees
export const getEmployees = () => apiClient.get<Employee[]>('/employees');
export const createEmployee = (data: Omit<Employee, 'id'>) => apiClient.post<Employee>('/employees', data);
export const updateEmployee = (id: number, data: Partial<Employee>) => apiClient.patch<Employee>(`/employees/${id}`, data);
export const deleteEmployee = (id: number) => apiClient.delete(`/employees/${id}`);
export const checkEmployeeUsed = async (id: number) => {
  const [projects, objects, tasks] = await Promise.all([
    apiClient.get(`/projects?managerId=${id}`),
    apiClient.get(`/investmentObjects?responsibleId=${id}`),
    apiClient.get(`/tasks?executorId=${id}`)
  ]);
  return projects.data.length + objects.data.length + tasks.data.length > 0;
};

// ObjectTypes
export const getObjectTypes = () => apiClient.get<ObjectType[]>('/objectTypes');
export const createObjectType = (data: Omit<ObjectType, 'id'>) => apiClient.post<ObjectType>('/objectTypes', data);
export const updateObjectType = (id: number, data: Partial<ObjectType>) => apiClient.patch<ObjectType>(`/objectTypes/${id}`, data);
export const deleteObjectType = (id: number) => apiClient.delete(`/objectTypes/${id}`);
export const checkObjectTypeUsed = async (id: number) => {
  const res = await apiClient.get(`/investmentObjects?objectTypeId=${id}`);
  return res.data.length > 0;
};

// Departments
export const getDepartments = () => apiClient.get<Department[]>('/departments');
export const createDepartment = (data: Omit<Department, 'id'>) => apiClient.post<Department>('/departments', data);
export const updateDepartment = (id: number, data: Partial<Department>) => apiClient.patch<Department>(`/departments/${id}`, data);
export const deleteDepartment = (id: number) => apiClient.delete(`/departments/${id}`);
export const checkDepartmentUsed = async (id: number) => {
  const res = await apiClient.get(`/investmentObjects?departmentId=${id}`);
  return res.data.length > 0;
};

// TaskStatuses
export const getTaskStatuses = () => apiClient.get<TaskStatus[]>('/taskStatuses');
export const createTaskStatus = (data: Omit<TaskStatus, 'id'>) => apiClient.post<TaskStatus>('/taskStatuses', data);
export const updateTaskStatus = (id: number, data: Partial<TaskStatus>) => apiClient.patch<TaskStatus>(`/taskStatuses/${id}`, data);
export const deleteTaskStatus = (id: number) => apiClient.delete(`/taskStatuses/${id}`);
export const checkTaskStatusUsed = async (id: number) => {
  const res = await apiClient.get(`/tasks?statusId=${id}`);
  return res.data.length > 0;
};