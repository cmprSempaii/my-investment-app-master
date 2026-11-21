import { useState, useEffect, useMemo } from 'react';
import { Tabs, Table, Button, message, Typography, Select, Space } from 'antd';
import { getProjects } from '@/services/projects';
import { getObjects } from '@/services/objects';
import { getTasks } from '@/services/tasks';
import { getEmployees, getDepartments, getObjectTypes, getTaskStatuses } from '@/services/directories';
import { calculateROI, calculateNPV, calculateIRR, calculatePlannedAmortization, formatCurrency, formatPercent } from '@/utils/helpers';
import { getProjectBudget, getProcurementItems } from '@/services/finance';
import { aggregateAssetBalances, aggregateCashOutflows, buildAssetBalanceRows, buildCashOutflowRows } from '@/utils/financialReports';
import * as XLSX from 'xlsx';
import type { Project, InvestmentObject, Task, Employee, Department, ObjectType, TaskStatus, ProjectBudgetItem, ProcurementItem } from '@/types';
import type { ReportScope } from '@/utils/financialReports';

export default function ReportsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [objects, setObjects] = useState<InvestmentObject[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [objectTypes, setObjectTypes] = useState<ObjectType[]>([]);
  const [statuses, setStatuses] = useState<TaskStatus[]>([]);
  const [budgetItems, setBudgetItems] = useState<ProjectBudgetItem[]>([]);
  const [procurementItems, setProcurementItems] = useState<ProcurementItem[]>([]);
  const [reportScope, setReportScope] = useState<ReportScope>('enterprise');

  useEffect(() => {
    Promise.all([
      getProjects(false),
      getObjects(true),
      getTasks(false),
      getEmployees(),
      getDepartments(),
      getObjectTypes(),
      getTaskStatuses(),
      getProjectBudget(),
      getProcurementItems(),
    ]).then(([p, o, t, e, d, ot, ts, budgets, procurement]) => {
      setProjects(p.data);
      setObjects(o.data);
      setTasks(t.data);
      setEmployees(e.data);
      setDepartments(d.data);
      setObjectTypes(ot.data);
      setStatuses(ts.data);
      setBudgetItems(budgets.data);
      setProcurementItems(procurement.data);
    });
  }, []);

  const cashOutflowRows = useMemo(
    () => aggregateCashOutflows(
      buildCashOutflowRows(projects, objects, departments, budgetItems, procurementItems),
      reportScope,
    ),
    [projects, objects, departments, budgetItems, procurementItems, reportScope],
  );
  const assetBalanceRows = useMemo(
    () => aggregateAssetBalances(buildAssetBalanceRows(projects, objects, departments), reportScope),
    [projects, objects, departments, reportScope],
  );

  const outflowColumns = [
    { title: 'Год', dataIndex: 'year', key: 'year' },
    ...(reportScope === 'object' ? [{ title: 'Проект', dataIndex: 'projectName', key: 'projectName' }] : []),
    ...(reportScope !== 'enterprise' ? [{ title: 'Подразделение', dataIndex: 'departmentName', key: 'departmentName' }] : []),
    ...(reportScope === 'object' ? [{ title: 'Объект', dataIndex: 'objectName', key: 'objectName' }] : []),
    { title: 'Источник', dataIndex: 'source', key: 'source' },
    { title: 'Статья / закупка', dataIndex: 'article', key: 'article' },
    { title: 'Плановый отток', dataIndex: 'amount', key: 'amount', render: (amount: number) => formatCurrency(amount) },
    { title: 'Количество платежей', dataIndex: 'entries', key: 'entries' },
  ];
  const depreciationColumns = [
    { title: 'Год', dataIndex: 'year', key: 'year' },
    ...(reportScope === 'object' ? [{ title: 'Проект', dataIndex: 'projectName', key: 'projectName' }] : []),
    ...(reportScope !== 'enterprise' ? [{ title: 'Подразделение', dataIndex: 'departmentName', key: 'departmentName' }] : []),
    ...(reportScope === 'object' ? [{ title: 'Объект', dataIndex: 'objectName', key: 'objectName' }] : []),
    { title: 'Балансовая стоимость на начало', dataIndex: 'openingValue', key: 'openingValue', render: (value: number) => formatCurrency(value) },
    { title: 'Амортизация за год', dataIndex: 'depreciation', key: 'depreciation', render: (value: number) => formatCurrency(value) },
    { title: 'Балансовая стоимость на конец', dataIndex: 'closingValue', key: 'closingValue', render: (value: number) => formatCurrency(value) },
  ];

  const financialPlanItems = [
    {
      key: 'outflows',
      label: 'Денежные оттоки',
      children: (
        <>
          <Button
            style={{ marginBottom: 12 }}
            onClick={() => exportToExcel(cashOutflowRows.map(row => ({
              'Год': row.year,
              'Проект': row.projectName,
              'Подразделение': row.departmentName,
              'Объект': row.objectName,
              'Источник': row.source,
              'Статья / закупка': row.article,
              'Плановый отток': row.amount,
              'Количество платежей': row.entries,
            })), `План_оттоков_${reportScope}`)}
          >
            Выгрузить Excel
          </Button>
          <Table
            rowKey={row => `${row.year}-${row.projectName}-${row.departmentName}-${row.objectName}-${row.article}-${row.source}`}
            dataSource={cashOutflowRows}
            columns={outflowColumns}
            locale={{ emptyText: 'Нет бюджетных строк или запланированных закупок' }}
          />
        </>
      ),
    },
    {
      key: 'balances',
      label: 'Амортизация и балансовая стоимость',
      children: (
        <>
          <Button
            style={{ marginBottom: 12 }}
            onClick={() => exportToExcel(assetBalanceRows.map(row => ({
              'Год': row.year,
              'Проект': row.projectName,
              'Подразделение': row.departmentName,
              'Объект': row.objectName,
              'Балансовая стоимость на начало': row.openingValue,
              'Амортизация за год': row.depreciation,
              'Балансовая стоимость на конец': row.closingValue,
            })), `Амортизация_и_баланс_${reportScope}`)}
          >
            Выгрузить Excel
          </Button>
          <Table
            rowKey={row => `${row.year}-${row.projectName}-${row.departmentName}-${row.objectName}`}
            dataSource={assetBalanceRows}
            columns={depreciationColumns}
            locale={{ emptyText: 'Недостаточно данных о стоимости и сроке службы объектов' }}
          />
        </>
      ),
    },
  ];

  const exportToExcel = (data: any[], filename: string) => {
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Report');
    XLSX.writeFile(workbook, `${filename}.xlsx`);
    message.success('Отчёт выгружен');
  };

  const projectData = projects.map(p => ({
    'Название проекта': p.name,
    'Плановая дата начала': p.plannedStart,
    'Плановая дата завершения': p.plannedEnd,
    'Фактическая дата начала': p.actualStart || '-',
    'Фактическая дата завершения': p.actualEnd || '-',
    'Руководитель': employees.find(e => e.id === p.managerId)?.lastName || '',
  }));
  const projectColumns = projectData.length ? Object.keys(projectData[0]).map(key => ({ title: key, dataIndex: key, key })) : [];

  const objectData = objects.filter(o => !o.isArchived).map(o => ({
    'Название объекта': o.name,
    'Проект': projects.find(p => p.id === o.projectId)?.name,
    'Подразделение': departments.find(d => d.id === o.departmentId)?.name,
    'Вид объекта': objectTypes.find(t => t.id === o.objectTypeId)?.name,
    'Планируемый объём затрат': o.plannedTotalCost,
    'Плановая дата начала': o.plannedStart,
    'Фактическая дата начала': o.actualStart || '-',
    'Плановая дата завершения': o.plannedEnd,
    'Фактическая дата завершения': o.actualEnd || '-',
    'Ответственный': employees.find(e => e.id === o.responsibleId)?.lastName || '',
  }));
  const objectColumns = objectData.length ? Object.keys(objectData[0]).map(key => ({ title: key, dataIndex: key, key })) : [];

  const taskData = tasks.map(t => ({
    'Название задачи': t.name,
    'Описание': t.description || '-',
    'Документ': t.document || '-',
    'Проект': projects.find(p => p.id === t.projectId)?.name,
    'Объект': objects.find(o => o.id === t.objectId)?.name || '-',
    'Исполнитель': employees.find(e => e.id === t.executorId)?.lastName,
    'Дата начала': t.startDate,
    'Дата завершения': t.endDate,
    'Статус': statuses.find(s => s.id === t.statusId)?.name,
  }));
  const taskColumns = taskData.length ? Object.keys(taskData[0]).map(key => ({ title: key, dataIndex: key, key })) : [];

  const financialData = projects.map(p => {
    const investment = p.initialInvestment ?? 0;
    const annualFlow = p.annualCashFlow ?? 0;
    const years = p.usefulLifeYears ?? 0;
    const salvage = p.salvageValue ?? 0;
    const roi = calculateROI(investment, annualFlow, years, salvage);
    const npv = calculateNPV(investment, p.discountRate ?? 0, annualFlow, years, salvage);
    const irr = calculateIRR(investment, annualFlow, years, salvage);
    const amortization = calculatePlannedAmortization(investment, salvage, years);

    return {
      'Название проекта': p.name,
      'Начальные инвестиции': formatCurrency(investment),
      'Ежегодный денежный поток': formatCurrency(annualFlow),
      'Срок службы (лет)': years || '-',
      'Ставка дисконтирования': p.discountRate !== undefined ? `${p.discountRate}%` : '-',
      'ROI': roi === null ? '-' : formatPercent(roi),
      'NPV': npv === null ? '-' : formatCurrency(npv),
      'IRR': irr === null ? '-' : formatPercent(irr),
      'Плановая амортизация': amortization === null ? '-' : formatCurrency(amortization),
    };
  });
  const financialColumns = financialData.length ? Object.keys(financialData[0]).map(key => ({ title: key, dataIndex: key, key })) : [];

  const items = [
    { key: '1', label: 'Проекты', children: <div><Button onClick={() => exportToExcel(projectData, 'Проекты')}>Выгрузить Excel</Button><Table className="clean-table" size="small" dataSource={projectData} columns={projectColumns} /></div> },
    { key: '2', label: 'Объекты инвестиций', children: <div><Button onClick={() => exportToExcel(objectData, 'Объекты')}>Выгрузить Excel</Button><Table className="clean-table" size="small" dataSource={objectData} columns={objectColumns} /></div> },
    { key: '3', label: 'Задачи', children: <div><Button onClick={() => exportToExcel(taskData, 'Задачи')}>Выгрузить Excel</Button><Table className="clean-table" size="small" dataSource={taskData} columns={taskColumns} /></div> },
    { key: '4', label: 'Финансы', children: <div><Button onClick={() => exportToExcel(financialData, 'Финансовые_показатели')}>Выгрузить Excel</Button><Table className="clean-table" size="small" dataSource={financialData} columns={financialColumns} /></div> },
    {
      key: '5',
      label: 'Сводные финансовые планы',
      children: (
        <div>
          <Space style={{ marginBottom: 16 }}>
            <Typography.Text strong>Разрез отчёта:</Typography.Text>
            <Select
              value={reportScope}
              onChange={setReportScope}
              options={[
                { label: 'Предприятие', value: 'enterprise' },
                { label: 'Подразделения', value: 'department' },
                { label: 'Объекты', value: 'object' },
              ]}
              style={{ minWidth: 200 }}
            />
          </Space>
          <Tabs items={financialPlanItems} />
        </div>
      ),
    },
  ];

  return (
    <div className="page-section">
      <div className="page-heading">
        <div>
          <Typography.Title level={3}>Отчёты</Typography.Title>
          <Typography.Text type="secondary">Реестры и финансовые показатели активных проектов.</Typography.Text>
        </div>
      </div>
      <Tabs items={items} />
    </div>
  );
}