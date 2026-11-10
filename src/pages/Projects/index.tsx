import { useEffect, useState } from 'react';
import { Button, Table, Space, Popconfirm, message, Switch, Modal, Typography } from 'antd';
import { PlusOutlined, EditOutlined, FolderViewOutlined } from '@ant-design/icons';
import { getProjects, archiveProject } from '@/services/projects';
import { getEmployees } from '@/services/directories';
import { calculateROI, calculateNPV, calculateIRR, calculatePlannedAmortization, formatCurrency, formatPercent } from '@/utils/helpers';
import type { Project, Employee } from '@/types';
import ProjectForm from './ProjectForm';
import ObjectsTree from './ObjectsTree';

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [treeVisible, setTreeVisible] = useState(false);
  const [currentProjectId, setCurrentProjectId] = useState<number | null>(null);

  const loadProjects = async () => {
    const res = await getProjects(showArchived);
    setProjects(res.data);
  };

  useEffect(() => {
    loadProjects();
    getEmployees().then(res => setEmployees(res.data));
  }, [showArchived]);

  const handleArchive = async (id: number, archived: boolean) => {
    await archiveProject(id, archived);
    message.success(archived ? 'Проект архивирован' : 'Проект восстановлен');
    loadProjects();
  };

  const columns = [
    { title: 'Название', dataIndex: 'name', key: 'name' },
    { title: 'Плановая дата начала', dataIndex: 'plannedStart', key: 'plannedStart' },
    { title: 'Плановая дата завершения', dataIndex: 'plannedEnd', key: 'plannedEnd' },
    { title: 'Фактическая дата начала', dataIndex: 'actualStart', key: 'actualStart', render: (v: any) => v || '-' },
    { title: 'Фактическая дата завершения', dataIndex: 'actualEnd', key: 'actualEnd', render: (v: any) => v || '-' },
    { title: 'Руководитель', dataIndex: 'managerId', key: 'managerId', render: (id: number) => employees.find(e => e.id === id)?.lastName || '' },
    {
      title: 'ROI',
      key: 'roi',
      render: (_: any, record: Project) => {
        const value = calculateROI(record.initialInvestment ?? 0, record.annualCashFlow ?? 0, record.usefulLifeYears ?? 0, record.salvageValue ?? 0);
        return value === null ? '-' : formatPercent(value);
      },
    },
    {
      title: 'NPV',
      key: 'npv',
      render: (_: any, record: Project) => {
        const value = calculateNPV(record.initialInvestment ?? 0, record.discountRate ?? 0, record.annualCashFlow ?? 0, record.usefulLifeYears ?? 0, record.salvageValue ?? 0);
        return value === null ? '-' : formatCurrency(value);
      },
    },
    {
      title: 'IRR',
      key: 'irr',
      render: (_: any, record: Project) => {
        const value = calculateIRR(record.initialInvestment ?? 0, record.annualCashFlow ?? 0, record.usefulLifeYears ?? 0, record.salvageValue ?? 0);
        return value === null ? '-' : formatPercent(value);
      },
    },
    {
      title: 'Плановая амортизация',
      key: 'amortization',
      render: (_: any, record: Project) => {
        const value = calculatePlannedAmortization(record.initialInvestment ?? 0, record.salvageValue ?? 0, record.usefulLifeYears ?? 0);
        return value === null ? '-' : formatCurrency(value);
      },
    },
    {
      title: 'Действия',
      key: 'actions',
      render: (_: any, record: Project) => (
        <Space>
          <Button title="Изменить проект" aria-label="Изменить проект" icon={<EditOutlined />} onClick={() => { setEditingProject(record); setModalVisible(true); }} />
          <Button title="Объекты проекта" aria-label="Объекты проекта" icon={<FolderViewOutlined />} onClick={() => { setCurrentProjectId(record.id); setTreeVisible(true); }} />
          <Popconfirm title={`${record.isArchived ? 'Восстановить' : 'Архивировать'} проект?`} onConfirm={() => handleArchive(record.id, !record.isArchived)}>
            <Button>{record.isArchived ? 'Восстановить' : 'Архив'}</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="page-section">
      <div className="page-heading">
        <div>
          <Typography.Title level={3}>Проекты</Typography.Title>
          <Typography.Text type="secondary">Планирование инвестиций, сроков и ожидаемой доходности.</Typography.Text>
        </div>
        <Space wrap>
          <Switch checkedChildren="Архив" unCheckedChildren="Активные" checked={showArchived} onChange={setShowArchived} />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingProject(null); setModalVisible(true); }}>Новый проект</Button>
        </Space>
      </div>
      <Table className="clean-table" size="small" scroll={{ x: 1200 }} dataSource={projects} columns={columns} rowKey="id" />
      <ProjectForm visible={modalVisible} onClose={() => { setModalVisible(false); loadProjects(); }} initialData={editingProject} />
      <Modal title="Объекты инвестиций" open={treeVisible} onCancel={() => setTreeVisible(false)} footer={null} width="80%">
        {currentProjectId && <ObjectsTree projectId={currentProjectId} />}
      </Modal>
    </div>
  );
}