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
  usefulLifeYears?: number | null;
  salvageValue?: number;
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

export interface ProjectBudgetItem {
  id: number;
  projectId: number;
  objectId?: number | null;
  article: string;
  plannedDate: string;
  amount: number;
  description: string;
}

export type ProcurementCategory = 'material' | 'equipment';

export interface ProcurementItem {
  id: number;
  projectId: number;
  objectId: number | null;
  itemName: string;
  category: ProcurementCategory;
  quantity: number;
  unit: string;
  unitPrice: number;
  plannedDate: string;
  supplier: string | null;
  description: string;
}

export type ExpertReviewStatus = 'pending' | 'approved' | 'revision';

export interface ExpertReview {
  id: number;
  projectId: number;
  reviewerId: number;
  status: ExpertReviewStatus;
  conclusion: string;
  createdAt: string;
  reviewedAt: string | null;
}

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface ProjectApproval {
  id: number;
  projectId: number;
  approverId: number;
  status: ApprovalStatus;
  requestComment: string;
  decisionComment: string;
  requestedAt: string;
  decidedAt: string | null;
}

export type UserRole = 'admin' | 'user';

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface ManagedUser extends AuthUser {}