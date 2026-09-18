import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Space, Popconfirm, message } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { getDepartments, createDepartment, updateDepartment, deleteDepartment, checkDepartmentUsed } from '@/services/directories';
import type { Department } from '@/types';

export default function DepartmentsPage() {
  const [data, setData] = useState<Department[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [form] = Form.useForm();

  const load = async () => {
    const res = await getDepartments();
    setData(res.data);
  };
  useEffect(() => { load(); }, []);

  const handleDelete = async (id: number) => {
    const used = await checkDepartmentUsed(id);
    if (used) {
      message.error('Нельзя удалить: подразделение используется в объектах инвестиций');
      return;
    }
    await deleteDepartment(id);
    message.success('Удалено');
    load();
  };

  const columns = [
    { title: 'Название подразделения', dataIndex: 'name' },
    {
      title: 'Действия',
      render: (_: any, rec: Department) => (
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
      await updateDepartment(editing.id, values);
      message.success('Обновлено');
    } else {
      await createDepartment(values);
      message.success('Добавлено');
    }
    setModalVisible(false);
    load();
  };

  return (
    <div>
      <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setModalVisible(true); }}>Добавить подразделение</Button>
      <Table dataSource={data} columns={columns} rowKey="id" />
      <Modal title="Подразделение" open={modalVisible} onOk={handleOk} onCancel={() => setModalVisible(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Название" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}