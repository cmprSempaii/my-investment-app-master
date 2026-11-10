import { useCallback, useEffect, useState } from 'react';
import { Button, Form, Input, message, Modal, Popconfirm, Select, Space, Table, Tag, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { createUser, getUsers, updateUser } from '@/services/auth';
import { useAuth } from '@/contexts/AuthContext';
import type { AuthUser, UserRole } from '@/types';

type UserFormValues = {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
};

type EditFormValues = {
  displayName: string;
  role: UserRole;
  password?: string;
};

const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { error?: string } } }).response;
    if (response?.data?.error) return response.data.error;
  }
  return error instanceof Error ? error.message : fallback;
};

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AuthUser | null>(null);
  const [createForm] = Form.useForm<UserFormValues>();
  const [editForm] = Form.useForm<EditFormValues>();

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const response = await getUsers();
      setUsers(response.data);
    } catch (error) {
      message.error(getErrorMessage(error, 'Не удалось загрузить пользователей'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const handleCreate = async () => {
    const values = await createForm.validateFields();
    try {
      await createUser(values);
      message.success('Пользователь создан');
      setCreating(false);
      createForm.resetFields();
      await loadUsers();
    } catch (error) {
      message.error(getErrorMessage(error, 'Не удалось создать пользователя'));
    }
  };

  const openEdit = (record: AuthUser) => {
    setEditing(record);
    editForm.setFieldsValue({ displayName: record.displayName, role: record.role, password: undefined });
  };

  const handleEdit = async () => {
    if (!editing) return;
    const values = await editForm.validateFields();
    const payload: { displayName: string; role: UserRole; password?: string } = {
      displayName: values.displayName,
      role: values.role,
    };
    if (values.password) payload.password = values.password;
    try {
      await updateUser(editing.id, payload);
      message.success(values.password ? 'Профиль обновлён, роль сохранена, пароль изменён' : 'Профиль пользователя обновлён');
      setEditing(null);
      editForm.resetFields();
      await loadUsers();
    } catch (error) {
      message.error(getErrorMessage(error, 'Не удалось обновить пользователя'));
    }
  };

  const toggleActive = async (record: AuthUser, isActive: boolean) => {
    try {
      await updateUser(record.id, { isActive });
      message.success(isActive ? 'Доступ восстановлен' : 'Доступ отключён');
      await loadUsers();
    } catch (error) {
      message.error(getErrorMessage(error, 'Не удалось изменить доступ пользователя'));
    }
  };

  const columns = [
    { title: 'Пользователь', dataIndex: 'displayName', key: 'displayName', render: (name: string, record: AuthUser) => (
      <div>
        <Typography.Text strong>{name}</Typography.Text>
        <br />
        <Typography.Text type="secondary">@{record.username}</Typography.Text>
      </div>
    ) },
    {
      title: 'Роль',
      dataIndex: 'role',
      key: 'role',
      render: (role: UserRole) => <Tag color={role === 'admin' ? 'blue' : 'default'}>{role === 'admin' ? 'Администратор' : 'Пользователь'}</Tag>,
    },
    {
      title: 'Статус доступа',
      dataIndex: 'isActive',
      key: 'isActive',
      render: (isActive: boolean) => <Tag color={isActive ? 'green' : 'default'}>{isActive ? 'Активен' : 'Отключён'}</Tag>,
    },
    {
      title: 'Дата создания',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (value: string) => new Date(value).toLocaleDateString('ru-RU'),
    },
    {
      title: 'Действия',
      key: 'actions',
      render: (_: unknown, record: AuthUser) => (
        <Space>
          <Button type="link" onClick={() => openEdit(record)}>Изменить</Button>
          <Popconfirm
            title={record.isActive ? 'Отключить доступ?' : 'Восстановить доступ?'}
            description={record.isActive ? `${record.displayName} не сможет войти в систему.` : undefined}
            onConfirm={() => toggleActive(record, !record.isActive)}
            disabled={record.id === currentUser?.id}
          >
            <Button type="link" disabled={record.id === currentUser?.id} danger={record.isActive}>
              {record.isActive ? 'Отключить' : 'Восстановить'}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="page-section">
      <div className="page-heading">
        <div>
          <Typography.Title level={3}>Пользователи</Typography.Title>
          <Typography.Text type="secondary">Управляйте учётными записями и доступом сотрудников.</Typography.Text>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { createForm.resetFields(); setCreating(true); }}>
          Добавить пользователя
        </Button>
      </div>
      <Table
        className="clean-table"
        rowKey="id"
        loading={loading}
        dataSource={users}
        columns={columns}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
      />

      <Modal
        title="Новый пользователь"
        open={creating}
        onOk={handleCreate}
        onCancel={() => setCreating(false)}
        okText="Создать аккаунт"
        cancelText="Отмена"
        forceRender
      >
        <Form form={createForm} layout="vertical">
          <Form.Item name="displayName" label="Имя пользователя" rules={[{ required: true, whitespace: true, message: 'Укажите имя' }]}>
            <Input placeholder="Например, Алексей Смирнов" />
          </Form.Item>
          <Form.Item name="username" label="Логин" rules={[{ required: true, min: 3, max: 64, message: 'От 3 до 64 символов' }]}>
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item name="password" label="Временный пароль" rules={[{ required: true, min: 12, message: 'Не менее 12 символов' }]}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item name="role" label="Роль" initialValue="user" rules={[{ required: true }]}>
            <Select options={[
              { label: 'Пользователь', value: 'user' },
              { label: 'Администратор', value: 'admin' },
            ]} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Настройки пользователя"
        open={editing !== null}
        onOk={handleEdit}
        onCancel={() => setEditing(null)}
        okText="Сохранить"
        cancelText="Отмена"
        forceRender
      >
        <Form form={editForm} layout="vertical">
          <Form.Item label="Логин"><Input value={editing?.username} disabled /></Form.Item>
          <Form.Item name="displayName" label="Имя пользователя" rules={[{ required: true, whitespace: true, message: 'Укажите имя' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="role" label="Роль" rules={[{ required: true }]}>
            <Select options={[
              { label: 'Пользователь', value: 'user' },
              { label: 'Администратор', value: 'admin' },
            ]} />
          </Form.Item>
          <Form.Item name="password" label="Новый пароль" rules={[{ min: 12, message: 'Не менее 12 символов' }]}>
            <Input.Password placeholder="Оставьте пустым, чтобы не менять" autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
