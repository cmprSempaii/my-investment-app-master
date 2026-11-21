import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Space, Popconfirm, message } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { getEmployees, createEmployee, updateEmployee, deleteEmployee, checkEmployeeUsed } from '@/services/directories';
import type { Employee } from '@/types';

export default function EmployeesPage() {
  const [data, setData] = useState<Employee[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form] = Form.useForm();

  const load = async () => {
    const res = await getEmployees();
    setData(res.data);
  };
  useEffect(() => { load(); }, []);

  const handleDelete = async (id: number) => {
    const used = await checkEmployeeUsed(id);
    if (used) {
      message.error('Нельзя удалить: сотрудник используется в проектах, объектах или задачах');
      return;
    }
    await deleteEmployee(id);
    message.success('Удалено');
    load();
  };

  const columns = [
    { title: 'Фамилия', dataIndex: 'lastName' },
    { title: 'Имя', dataIndex: 'firstName' },
    { title: 'Отчество', dataIndex: 'middleName' },
    { title: 'Должность', dataIndex: 'position' },
    {
      title: 'Действия',
      render: (_: any, rec: Employee) => (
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
      await updateEmployee(editing.id, values);
      message.success('Обновлено');
    } else {
      await createEmployee(values);
      message.success('Добавлено');
    }
    setModalVisible(false);
    load();
  };

  return (
    <div>
      <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setModalVisible(true); }}>Добавить</Button>
      <Table dataSource={data} columns={columns} rowKey="id" />
      <Modal title="Сотрудник" open={modalVisible} onOk={handleOk} onCancel={() => setModalVisible(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="lastName" label="Фамилия" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="firstName" label="Имя" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="middleName" label="Отчество" rules={[{ required: true, whitespace: true, message: 'Укажите отчество' }]}><Input /></Form.Item>
          <Form.Item name="position" label="Должность" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}