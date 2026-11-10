import { useState, useEffect } from 'react';
import { Tabs, Table, Button, message, Typography } from 'antd';
import { getProjects } from '@/services/projects';
import { getObjects } from '@/services/objects';
import { getTasks } from '@/services/tasks';
import { getEmployees, getDepartments, getObjectTypes, getTaskStatuses } from '@/services/directories';
import * as XLSX from 'xlsx';
import type { Project, InvestmentObject, Task, Employee, Department, ObjectType, TaskStatus } from '@/types';

export default function ArchivedReportsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [objects, setObjects] = useState<InvestmentObject[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [objectTypes, setObjectTypes] = useState<ObjectType[]>([]);
  const [statuses, setStatuses] = useState<TaskStatus[]>([]);

  useEffect(() => {
    Promise.all([
      getProjects(true),
      getObjects(true),
      getTasks(true),
      getEmployees(),
      getDepartments(),
      getObjectTypes(),
      getTaskStatuses()
    ]).then(([p, o, t, e, d, ot, ts]) => {
      setProjects(p.data.filter((pr: Project) => pr.isArchived === true));
      setObjects(o.data.filter((ob: InvestmentObject) => ob.isArchived === true));
      setTasks(t.data.filter((ta: Task) => ta.isArchived === true));
      setEmployees(e.data);
      setDepartments(d.data);
      setObjectTypes(ot.data);
      setStatuses(ts.data);
    });
  }, []);

  const exportToExcel = (data: any[], filename: string) => {
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'ArchivedReport');
    XLSX.writeFile(workbook, `${filename}_archived.xlsx`);
    message.success('Архивный отчёт выгружен');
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
    'Проект': projects.find(p => p.id === o.projectId)?.name || '(архивный проект)',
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
    'Проект': projects.find(p => p.id === t.projectId)?.name || '(архивный проект)',
    'Объект': objects.find(o => o.id === t.objectId)?.name || '-',
    'Исполнитель': employees.find(e => e.id === t.executorId)?.lastName,
    'Дата начала': t.startDate,
    'Дата завершения': t.endDate,
    'Статус': statuses.find(s => s.id === t.statusId)?.name,
  }));
  const taskColumns = taskData.length ? Object.keys(taskData[0]).map(key => ({ title: key, dataIndex: key, key })) : [];

  const items = [
    { key: '1', label: 'Проекты', children: <div><Button onClick={() => exportToExcel(projectData, 'Архив_Проекты')}>Выгрузить Excel</Button><Table className="clean-table" size="small" dataSource={projectData} columns={projectColumns} /></div> },
    { key: '2', label: 'Объекты инвестиций', children: <div><Button onClick={() => exportToExcel(objectData, 'Архив_Объекты')}>Выгрузить Excel</Button><Table className="clean-table" size="small" dataSource={objectData} columns={objectColumns} /></div> },
    { key: '3', label: 'Задачи', children: <div><Button onClick={() => exportToExcel(taskData, 'Архив_Задачи')}>Выгрузить Excel</Button><Table className="clean-table" size="small" dataSource={taskData} columns={taskColumns} /></div> },
  ];

  return (
    <div className="page-section">
      <div className="page-heading">
        <div>
          <Typography.Title level={3}>Архив</Typography.Title>
          <Typography.Text type="secondary">Завершённые и архивированные записи.</Typography.Text>
        </div>
      </div>
      <Tabs items={items} />
    </div>
  );
}