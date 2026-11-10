import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Select, DatePicker, message, Space, Popconfirm, Switch, Upload, Typography } from 'antd';
import { PlusOutlined, EditOutlined, UploadOutlined } from '@ant-design/icons';
import { getTasks, createTask, updateTask, archiveTask } from '@/services/tasks';
import { getProjects } from '@/services/projects';
import { getObjects, getObjectsByProject } from '@/services/objects';
import { getEmployees, getTaskStatuses } from '@/services/directories';
import dayjs from 'dayjs';
import type { Task, Project, InvestmentObject, Employee, TaskStatus } from '@/types';

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [form] = Form.useForm();
  const [projects, setProjects] = useState<Project[]>([]);
  const [objects, setObjects] = useState<InvestmentObject[]>([]);
  const [projectObjects, setProjectObjects] = useState<InvestmentObject[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [statuses, setStatuses] = useState<TaskStatus[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

  const loadTasks = async () => {
    const res = await getTasks(showArchived);
    setTasks(res.data);
  };
  useEffect(() => { loadTasks(); }, [showArchived]);
  useEffect(() => {
    getProjects(false).then(res => setProjects(res.data));
    getObjects(true).then(res => setObjects(res.data)).catch(() => message.error('Не удалось загрузить объекты инвестиций'));
    getEmployees().then(res => setEmployees(res.data));
    getTaskStatuses().then(res => setStatuses(res.data));
  }, []);

  const onProjectChange = (projectId: number) => {
    setSelectedProjectId(projectId);
    setProjectObjects([]);
    form.setFieldsValue({ objectId: null });
    if (projectId) {
      getObjectsByProject(projectId, false)
        .then(res => setProjectObjects(res.data))
        .catch(() => message.error('Не удалось загрузить объекты проекта'));
    }
  };

  const openEditTask = async (task: Task) => {
    try {
      const res = await getObjectsByProject(task.projectId, true);
      setEditingTask(task);
      setSelectedProjectId(task.projectId);
      setProjectObjects(res.data);
      form.setFieldsValue({ ...task, startDate: dayjs(task.startDate), endDate: dayjs(task.endDate) });
      setModalVisible(true);
    } catch {
      message.error('Не удалось загрузить объекты проекта');
    }
  };

  const handleOk = async () => {
    const values = await form.validateFields();
    const payload = {
      ...values,
      startDate: values.startDate?.format('YYYY-MM-DD'),
      endDate: values.endDate?.format('YYYY-MM-DD'),
      document: values.document?.file?.name || null,
      isArchived: false,
    };
    if (editingTask) {
      await updateTask(editingTask.id, payload);
      message.success('Задача обновлена');
    } else {
      await createTask(payload);
      message.success('Задача создана');
    }
    setModalVisible(false);
    loadTasks();
  };

  const columns = [
    { title: 'Название', dataIndex: 'name' },
    { title: 'Проект', dataIndex: 'projectId', render: (id: number) => projects.find(p => p.id === id)?.name },
    { title: 'Объект', dataIndex: 'objectId', render: (id: number) => objects.find(o => o.id === id)?.name || '-' },
    { title: 'Исполнитель', dataIndex: 'executorId', render: (id: number) => employees.find(e => e.id === id)?.lastName },
    { title: 'Дата начала', dataIndex: 'startDate' },
    { title: 'Дата завершения', dataIndex: 'endDate' },
    { title: 'Статус', dataIndex: 'statusId', render: (id: number) => statuses.find(s => s.id === id)?.name },
    {
      title: 'Действия',
      render: (_: any, rec: Task) => (
        <Space>
          <Button icon={<EditOutlined />} onClick={() => openEditTask(rec)} />
          <Popconfirm title="Архивировать задачу?" onConfirm={() => archiveTask(rec.id, true).then(loadTasks)}><Button>Архив</Button></Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="page-section">
      <div className="page-heading">
        <div>
          <Typography.Title level={3}>Задачи</Typography.Title>
          <Typography.Text type="secondary">Работы проекта, сроки исполнения и ответственные.</Typography.Text>
        </div>
        <Space wrap>
          <Switch checked={showArchived} onChange={setShowArchived} checkedChildren="Архив" unCheckedChildren="Активные" />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingTask(null); setSelectedProjectId(null); setProjectObjects([]); form.resetFields(); setModalVisible(true); }}>Новая задача</Button>
        </Space>
      </div>
      <Table className="clean-table" size="small" scroll={{ x: 900 }} dataSource={tasks} columns={columns} rowKey="id" />
      <Modal title="Задача" open={modalVisible} onOk={handleOk} onCancel={() => setModalVisible(false)} width={600}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Название задачи" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="description" label="Описание"><Input.TextArea /></Form.Item>
          <Form.Item name="projectId" label="Проект" rules={[{ required: true }]}>
            <Select options={projects.map(p => ({ label: p.name, value: p.id }))} onChange={onProjectChange} />
          </Form.Item>
          <Form.Item name="objectId" label="Объект">
            <Select allowClear options={projectObjects
              .filter(object => Number(object.projectId) === Number(selectedProjectId))
              .map(object => ({ label: object.name, value: object.id }))} />
          </Form.Item>
          <Form.Item name="executorId" label="Исполнитель" rules={[{ required: true }]}>
            <Select options={employees.map(e => ({ label: `${e.lastName} ${e.firstName}`, value: e.id }))} />
          </Form.Item>
          <Form.Item name="startDate" label="Дата начала" rules={[{ required: true }]}><DatePicker style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="endDate" label="Дата завершения" rules={[{ required: true }]}><DatePicker style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="statusId" label="Статус" rules={[{ required: true }]}>
            <Select options={statuses.map(s => ({ label: s.name, value: s.id }))} />
          </Form.Item>
          <Form.Item name="document" label="Документ" valuePropName="file" getValueFromEvent={e => e?.file}>
            <Upload beforeUpload={() => false} maxCount={1}>
              <Button icon={<UploadOutlined />}>Загрузить файл</Button>
            </Upload>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}