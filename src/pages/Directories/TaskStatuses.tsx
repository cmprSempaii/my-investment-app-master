import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Space, Popconfirm, message } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { getTaskStatuses, createTaskStatus, updateTaskStatus, deleteTaskStatus, checkTaskStatusUsed } from '@/services/directories';
import type { TaskStatus } from '@/types';

export default function TaskStatusesPage() {
  const [data, setData] = useState<TaskStatus[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<TaskStatus | null>(null);
  const [form] = Form.useForm();

  const load = async () => {
    const res = await getTaskStatuses();
    setData(res.data);
  };
  useEffect(() => { load(); }, []);

  const handleDelete = async (id: number) => {
    const used = await checkTaskStatusUsed(id);
    if (used) {
      message.error('Нельзя удалить: статус используется в задачах');
      return;
    }
    await deleteTaskStatus(id);
    message.success('Удалено');
    load();
  };

  const columns = [
    { title: 'Название статуса', dataIndex: 'name' },
    {
      title: 'Действия',
      render: (_: any, rec: TaskStatus) => (
        <Space>
          <Button icon={<EditOutlined />} onClick={() => { setEditing(rec); form.setFieldsValue(rec); setModalVisible(true); }} />
          <Popconfirm title="Удалить?" onConfirm={() => handleDelete(rec.id)}><Button icon={<DeleteOutlined />} danger /></Popconfirm>
        </Space>
      ),
    },
  ];

  const handleOk = async () => {
    const values = await form.validateFields();
    if (editing) {
      await updateTaskStatus(editing.id, values);
      message.success('Обновлено');
    } else {
      await createTaskStatus(values);
      message.success('Добавлено');
    }
    setModalVisible(false);
    load();
  };

  return (
    <div>
      <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setModalVisible(true); }}>Добавить статус</Button>
      <Table dataSource={data} columns={columns} rowKey="id" />
      <Modal title="Статус задачи" open={modalVisible} onOk={handleOk} onCancel={() => setModalVisible(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Название" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}