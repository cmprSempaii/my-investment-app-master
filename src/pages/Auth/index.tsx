import { useState } from 'react';
import { Alert, Button, Card, Form, Input, Typography } from 'antd';
import { BankOutlined, LockOutlined, UserOutlined } from '@ant-design/icons';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

type AuthFormValues = {
  username: string;
  displayName?: string;
  password: string;
  confirmPassword?: string;
};

export default function AuthPage() {
  const { pathname } = useLocation();
  const { setupRequired, error, login, setup } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const isSetup = setupRequired && pathname === '/setup';

  const handleSubmit = async (values: AuthFormValues) => {
    setSubmitting(true);
    try {
      if (isSetup) {
        await setup(values.username, values.displayName ?? '', values.password);
      } else {
        await login(values.username, values.password);
      }
    } catch {
      // The authentication provider exposes the server error on this page.
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <Card className="auth-card" variant="borderless">
        <div className="auth-brand">
          <div className="auth-brand-icon"><BankOutlined /></div>
          <Typography.Title level={3}>Инвестплан</Typography.Title>
          <Typography.Text type="secondary">Управление проектами и инвестициями</Typography.Text>
        </div>
        <div className="auth-heading">
          <Typography.Title level={4}>{isSetup ? 'Первый запуск' : 'Вход в систему'}</Typography.Title>
          <Typography.Text type="secondary">
            {isSetup
              ? 'Создайте администратора, который будет управлять пользователями.'
              : 'Введите логин и пароль, выданные администратором.'}
          </Typography.Text>
        </div>
        {error && <Alert className="auth-error" type="error" showIcon title={error} />}
        <Form<AuthFormValues> layout="vertical" size="large" onFinish={handleSubmit}>
          {isSetup && (
            <Form.Item
              name="displayName"
              label="Ваше имя"
              rules={[{ required: true, whitespace: true, message: 'Укажите имя' }]}
            >
              <Input prefix={<UserOutlined />} placeholder="Например, Анна Иванова" autoComplete="name" />
            </Form.Item>
          )}
          <Form.Item
            name="username"
            label="Логин"
            rules={[{ required: true, min: 3, max: 64, message: 'Введите логин от 3 до 64 символов' }]}
          >
            <Input prefix={<UserOutlined />} placeholder="Ваш логин" autoComplete="username" />
          </Form.Item>
          <Form.Item
            name="password"
            label="Пароль"
            rules={isSetup
              ? [{ required: true, min: 12, message: 'Пароль должен содержать не менее 12 символов' }]
              : [{ required: true, message: 'Введите пароль' }]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder={isSetup ? 'Не менее 12 символов' : 'Ваш пароль'}
              autoComplete={isSetup ? 'new-password' : 'current-password'}
            />
          </Form.Item>
          {isSetup && (
            <Form.Item
              name="confirmPassword"
              label="Повторите пароль"
              dependencies={['password']}
              rules={[
                { required: true, message: 'Повторите пароль' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('password') === value) return Promise.resolve();
                    return Promise.reject(new Error('Пароли не совпадают'));
                  },
                }),
              ]}
            >
              <Input.Password prefix={<LockOutlined />} placeholder="Повторите пароль" autoComplete="new-password" />
            </Form.Item>
          )}
          {isSetup && (
            <Typography.Paragraph className="auth-password-hint" type="secondary">
              Пароль хранится в виде криптографического хеша. Создание аккаунтов для остальных сотрудников доступно после входа.
            </Typography.Paragraph>
          )}
          <Button type="primary" htmlType="submit" block loading={submitting}>
            {isSetup ? 'Создать администратора' : 'Войти'}
          </Button>
        </Form>
      </Card>
    </div>
  );
}
