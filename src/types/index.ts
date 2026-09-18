export interface Project {
  id: number;
  name: string;
  plannedStart: string;
  plannedEnd: string;
  actualStart: string | null;
  actualEnd: string | null;
  managerId: number;
  initialInvestment?: number;
  annualCashFlow?: number;
  discountRate?: number;
  usefulLifeYears?: number;
  salvageValue?: number;
  isArchived: boolean;
}

export interface InvestmentObject {
  id: number;
  parentId: number | null;
  name: string;
  projectId: number;
  departmentId: number;
  objectTypeId: number;
  plannedTotalCost: number;
  plannedStart: string;
  actualStart: string | null;
  plannedEnd: string;
  actualEnd: string | null;
  responsibleId: number;
  isArchived: boolean;
}

export interface Task {
  id: number;
  parentTaskId: number | null;
  name: string;
  description: string | null;
  document: string | null;
  projectId: number;
  objectId: number | null;
  executorId: number;
  startDate: string;
  endDate: string;
  statusId: number;
  isArchived: boolean;
}

export interface Employee {
  id: number;
  lastName: string;
  firstName: string;
  middleName: string;
  position: string;
}

export interface ObjectType {
  id: number;
  name: string;
}

export interface Department {
  id: number;
  name: string;
}

export interface TaskStatus {
  id: number;
  name: string;
}