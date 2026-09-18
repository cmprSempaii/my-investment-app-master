import { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Space, Popconfirm, message } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { getObjectTypes, createObjectType, updateObjectType, deleteObjectType, checkObjectTypeUsed } from '@/services/directories';
import type { ObjectType } from '@/types';

export default function ObjectTypesPage() {
  const [data, setData] = useState<ObjectType[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<ObjectType | null>(null);
  const [form] = Form.useForm();

  const load = async () => {
    const res = await getObjectTypes();
    setData(res.data);
  };
  useEffect(() => { load(); }, []);

  const handleDelete = async (id: number) => {
    const used = await checkObjectTypeUsed(id);
    if (used) {
      message.error('Нельзя удалить: вид объекта используется в объектах инвестиций');
      return;
    }
    await deleteObjectType(id);
    message.success('Удалено');
    load();
  };

  const columns = [
    { title: 'Название вида', dataIndex: 'name' },
    {
      title: 'Действия',
      render: (_: any, rec: ObjectType) => (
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
      await updateObjectType(editing.id, values);
      message.success('Обновлено');
    } else {
      await createObjectType(values);
      message.success('Добавлено');
    }
    setModalVisible(false);
    load();
  };

  return (
    <div>
      <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setModalVisible(true); }}>Добавить вид объекта</Button>
      <Table dataSource={data} columns={columns} rowKey="id" />
      <Modal title="Вид объекта инвестиций" open={modalVisible} onOk={handleOk} onCancel={() => setModalVisible(false)}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Название" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}