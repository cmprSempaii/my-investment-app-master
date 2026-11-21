import { calculateAmortizationSchedule } from './helpers';
import type {
  Department,
  InvestmentObject,
  ProcurementItem,
  Project,
  ProjectBudgetItem,
} from '../types';

export type ReportScope = 'enterprise' | 'department' | 'object';

export interface CashOutflowRow {
  year: number;
  projectName: string;
  departmentName: string;
  objectName: string;
  article: string;
  source: string;
  amount: number;
  entries: number;
}

export interface AssetBalanceRow {
  year: number;
  projectName: string;
  departmentName: string;
  objectName: string;
  openingValue: number;
  depreciation: number;
  closingValue: number;
}

const groupBy = <T>(items: T[], keyOf: (item: T) => string, create: (item: T) => T) => {
  const grouped = new Map<string, T>();
  items.forEach(item => {
    const key = keyOf(item);
    grouped.set(key, grouped.get(key) ?? create(item));
  });
  return grouped;
};

const objectDetails = (objectId: number | null | undefined, objects: InvestmentObject[], departments: Department[]) => {
  const object = objects.find(item => Number(item.id) === Number(objectId));
  return {
    objectName: object?.name ?? 'Без объекта',
    departmentName: departments.find(item => Number(item.id) === Number(object?.departmentId))?.name ?? 'Не распределено',
  };
};

export const buildCashOutflowRows = (
  projects: Project[],
  objects: InvestmentObject[],
  departments: Department[],
  budgets: ProjectBudgetItem[],
  procurementItems: ProcurementItem[],
): CashOutflowRow[] => {
  const projectName = (id: number) => projects.find(project => Number(project.id) === Number(id))?.name ?? 'Проект удалён';
  const sources = [
    ...budgets.map(item => ({
      projectId: item.projectId,
      objectId: item.objectId,
      plannedDate: item.plannedDate,
      article: item.article,
      source: 'Бюджет',
      amount: item.amount,
    })),
    ...procurementItems.map(item => ({
      projectId: item.projectId,
      objectId: item.objectId,
      plannedDate: item.plannedDate,
      article: item.itemName,
      source: item.category === 'equipment' ? 'Закупка оборудования' : 'Закупка материалов',
      amount: item.quantity * item.unitPrice,
    })),
  ];

  const grouped = new Map<string, CashOutflowRow>();
  sources.forEach(item => {
    const year = Number(item.plannedDate.slice(0, 4));
    const { departmentName, objectName } = objectDetails(item.objectId, objects, departments);
    const name = projectName(item.projectId);
    const key = [year, name, departmentName, objectName, item.article, item.source].join(':');
    const row = grouped.get(key) ?? {
      year,
      projectName: name,
      departmentName,
      objectName,
      article: item.article,
      source: item.source,
      amount: 0,
      entries: 0,
    };
    row.amount += item.amount;
    row.entries += 1;
    grouped.set(key, row);
  });

  return Array.from(grouped.values())
    .sort((a, b) => a.year - b.year || a.projectName.localeCompare(b.projectName, 'ru') ||
      a.departmentName.localeCompare(b.departmentName, 'ru') || a.objectName.localeCompare(b.objectName, 'ru') ||
      a.article.localeCompare(b.article, 'ru'));
};

export const aggregateCashOutflows = (rows: CashOutflowRow[], scope: ReportScope): CashOutflowRow[] => {
  const keyOf = (row: CashOutflowRow) => {
    if (scope === 'enterprise') return [row.year, row.article, row.source].join(':');
    if (scope === 'department') return [row.year, row.departmentName, row.article, row.source].join(':');
    return [row.year, row.projectName, row.departmentName, row.objectName, row.article, row.source].join(':');
  };
  const grouped = groupBy(rows, keyOf, row => ({ ...row, amount: 0, entries: 0 }));
  rows.forEach(row => {
    const total = grouped.get(keyOf(row));
    if (total) {
      total.amount += row.amount;
      total.entries += row.entries;
    }
  });
  return Array.from(grouped.values()).sort((a, b) => a.year - b.year ||
    a.departmentName.localeCompare(b.departmentName, 'ru') || a.objectName.localeCompare(b.objectName, 'ru') ||
    a.article.localeCompare(b.article, 'ru'));
};

export const buildAssetBalanceRows = (
  projects: Project[],
  objects: InvestmentObject[],
  departments: Department[],
): AssetBalanceRow[] => {
  const rows: AssetBalanceRow[] = [];
  projects.forEach(project => {
    const projectObjects = objects.filter(object =>
      Number(object.projectId) === Number(project.id) && !object.isArchived,
    );
    const assets = projectObjects.length
      ? projectObjects.map(object => ({
        object,
        cost: object.plannedTotalCost,
        salvageValue: object.salvageValue ?? 0,
        usefulLifeYears: object.usefulLifeYears ?? project.usefulLifeYears ?? 0,
        startDate: object.plannedStart,
      }))
      : [{
        object: null,
        cost: project.initialInvestment ?? 0,
        salvageValue: project.salvageValue ?? 0,
        usefulLifeYears: project.usefulLifeYears ?? 0,
        startDate: project.plannedStart,
      }];

    assets.forEach(asset => {
      const schedule = calculateAmortizationSchedule(asset.cost, asset.salvageValue, asset.usefulLifeYears);
      if (!schedule.length) return;
      const startYear = Number(asset.startDate.slice(0, 4));
      const departmentName = asset.object
        ? departments.find(department => Number(department.id) === Number(asset.object?.departmentId))?.name ?? 'Не распределено'
        : 'Не распределено';
      schedule.forEach(period => rows.push({
        year: startYear + period.year - 1,
        projectName: project.name,
        departmentName,
        objectName: asset.object?.name ?? 'Инвестиции проекта',
        openingValue: period.openingValue,
        depreciation: period.depreciation,
        closingValue: period.closingValue,
      }));
    });
  });
  return rows.sort((a, b) => a.year - b.year ||
    a.projectName.localeCompare(b.projectName, 'ru') || a.departmentName.localeCompare(b.departmentName, 'ru') ||
    a.objectName.localeCompare(b.objectName, 'ru'));
};

export const aggregateAssetBalances = (rows: AssetBalanceRow[], scope: ReportScope): AssetBalanceRow[] => {
  const keyOf = (row: AssetBalanceRow) => {
    if (scope === 'enterprise') return String(row.year);
    if (scope === 'department') return [row.year, row.departmentName].join(':');
    return [row.year, row.projectName, row.departmentName, row.objectName].join(':');
  };
  const grouped = groupBy(rows, keyOf, row => ({
    ...row,
    openingValue: 0,
    depreciation: 0,
    closingValue: 0,
  }));
  rows.forEach(row => {
    const total = grouped.get(keyOf(row));
    if (total) {
      total.openingValue += row.openingValue;
      total.depreciation += row.depreciation;
      total.closingValue += row.closingValue;
    }
  });
  return Array.from(grouped.values()).sort((a, b) => a.year - b.year ||
    a.departmentName.localeCompare(b.departmentName, 'ru') || a.objectName.localeCompare(b.objectName, 'ru'));
};
