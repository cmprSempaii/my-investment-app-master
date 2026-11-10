import { useState, useEffect } from 'react';
import { Tabs, Table, Button, message, Typography } from 'antd';
import { getProjects } from '@/services/projects';
import { getObjects } from '@/services/objects';
import { getTasks } from '@/services/tasks';
import { getEmployees, getDepartments, getObjectTypes, getTaskStatuses } from '@/services/directories';
import { calculateROI, calculateNPV, calculateIRR, calculatePlannedAmortization, formatCurrency, formatPercent } from '@/utils/helpers';
import * as XLSX from 'xlsx';
import type { Project, InvestmentObject, Task, Employee, Department, ObjectType, TaskStatus } from '@/types';

export default function ReportsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [objects, setObjects] = useState<InvestmentObject[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [objectTypes, setObjectTypes] = useState<ObjectType[]>([]);
  const [statuses, setStatuses] = useState<TaskStatus[]>([]);

  useEffect(() => {
    Promise.all([
      getProjects(false),
      getObjects(false),
      getTasks(false),
      getEmployees(),
      getDepartments(),
      getObjectTypes(),
      getTaskStatuses()
    ]).then(([p, o, t, e, d, ot, ts]) => {
      setProjects(p.data);
      setObjects(o.data);
      setTasks(t.data);
      setEmployees(e.data);
      setDepartments(d.data);
      setObjectTypes(ot.data);
      setStatuses(ts.data);
    });
  }, []);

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

  const objectData = objects.map(o => ({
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