import { useMemo, useRef, useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { Avatar, Button, Form, Input, Layout, Menu, Modal, Slider, Spin, Typography, message } from 'antd';
import type { MenuProps } from 'antd';
import {
  AppstoreOutlined,
  BookOutlined,
  DollarOutlined,
  EllipsisOutlined,
  FileTextOutlined,
  FolderOpenOutlined,
  LogoutOutlined,
  SettingOutlined,
  TeamOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { useAuth } from '@/contexts/AuthContext';
import { useAppTheme } from '@/contexts/ThemeContext';
import type { AppTheme } from '@/contexts/ThemeContext';
import './index.less';

const { Header, Content, Sider } = Layout;

const directoriesPath = '/directories/';
const themeOptions: AppTheme[] = ['current', 'dark', 'pink'];
const themeLabels: Record<AppTheme, string> = {
  current: 'Текущая тема',
  dark: 'Тёмная тема',
  pink: 'Розовая тема',
};

type ProfileFormValues = {
  username: string;
  displayName: string;
  password?: string;
  confirmPassword?: string;
};

export default function AppLayout() {
  const location = useLocation();
  const { user, loading, setupRequired, error, logout, updateProfile } = useAuth();
  const { appTheme, setAppTheme } = useAppTheme();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [catVisible, setCatVisible] = useState(false);
  const [catPetted, setCatPetted] = useState(false);
  const [catPosition, setCatPosition] = useState<number | null>(null);
  const [profileForm] = Form.useForm<ProfileFormValues>();
  const secretClickCount = useRef(0);
  const secretUsed = useRef(false);

  const menuItems = useMemo(() => {
    const items: MenuProps['items'] = [
      { key: '/projects', icon: <AppstoreOutlined />, label: <Link to="/projects">Проекты</Link> },
      { key: '/finance', icon: <DollarOutlined />, label: <Link to="/finance">Финансы</Link> },
      { key: '/tasks', icon: <UnorderedListOutlined />, label: <Link to="/tasks">Задачи</Link> },
      { key: '/reports', icon: <FileTextOutlined />, label: <Link to="/reports">Отчёты</Link> },
      { key: '/archived-reports', icon: <FolderOpenOutlined />, label: <Link to="/archived-reports">Архив</Link> },
    ];
    if (user?.role === 'admin') {
      items.push({
        key: '/directories',
        icon: <BookOutlined />,
        label: 'Справочники',
        children: [
          { key: '/directories/employees', label: <Link to="/directories/employees">Сотрудники</Link> },
          { key: '/directories/object-types', label: <Link to="/directories/object-types">Виды объектов</Link> },
          { key: '/directories/departments', label: <Link to="/directories/departments">Подразделения</Link> },
          { key: '/directories/task-statuses', label: <Link to="/directories/task-statuses">Статусы задач</Link> },
        ],
      });
      items.push({ key: '/users', icon: <TeamOutlined />, label: <Link to="/users">Пользователи</Link> });
    }
    return items;
  }, [user?.role]);

  if (loading) {
    return <div className="app-loading"><Spin size="large" /></div>;
  }

  const isAuthPath = location.pathname === '/login' || location.pathname === '/setup';
  if (setupRequired) return location.pathname === '/setup' ? <Outlet /> : <Navigate to="/setup" replace />;
  if (!user) return location.pathname === '/login' ? <Outlet /> : <Navigate to="/login" replace />;
  if (
    isAuthPath ||
    (location.pathname === '/users' && user.role !== 'admin') ||
    (location.pathname.startsWith(directoriesPath) && user.role !== 'admin')
  ) {
    return <Navigate to="/projects" replace />;
  }

  const selectedKey = location.pathname;

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      message.warning('Сеанс завершён на этом устройстве, но сервер не подтвердил выход.');
    }
  };

  const handleProfileSave = async (values: ProfileFormValues) => {
    setProfileSaving(true);
    try {
      await updateProfile({
        username: values.username,
        displayName: values.displayName,
        ...(values.password ? { password: values.password } : {}),
      });
      message.success('Настройки профиля сохранены');
      setSettingsOpen(false);
      profileForm.resetFields();
    } catch (saveError) {
      const errorText = isAxiosError<{ error?: string }>(saveError)
        ? saveError.response?.data?.error
        : undefined;
      message.error(errorText || 'Не удалось сохранить настройки профиля');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSecretClick = () => {
    if (secretUsed.current) return;
    secretClickCount.current += 1;
    if (secretClickCount.current === 3) {
      secretUsed.current = true;
      setCatVisible(true);
    }
  };

  const handleThemeChange = (value: number) => {
    const nextTheme = themeOptions[value];
    if (!nextTheme) return;

    try {
      setAppTheme(nextTheme);
    } catch (themeError) {
      console.error('Не удалось сохранить тему оформления', themeError);
      message.error('Не удалось сохранить выбранную тему');
    }
  };

  return (
    <Layout className="app-shell">
      <Header className="app-header">
        <Link className="app-brand" to="/projects">
          <span className="app-brand-mark"><DollarOutlined /></span>
          <span>Инвестплан</span>
        </Link>
        <div className="app-user">
          <Avatar size="small" className="app-user-avatar">
            {user.displayName.trim().charAt(0).toLocaleUpperCase('ru-RU')}
          </Avatar>
          <div className="app-user-info">
            <Typography.Text className="app-user-name">{user.displayName}</Typography.Text>
            <Typography.Text className="app-user-role">{user.role === 'admin' ? 'Администратор' : 'Пользователь'}</Typography.Text>
          </div>
          <Button
            type="text"
            icon={<SettingOutlined />}
            aria-label="Настройки пользователя"
            onClick={() => {
              profileForm.setFieldsValue({ username: user.username, displayName: user.displayName, password: '', confirmPassword: '' });
              setSettingsOpen(true);
            }}
          />
          <Button type="text" icon={<LogoutOutlined />} aria-label="Выйти" onClick={handleLogout} />
        </div>
      </Header>
      <Layout className="app-workspace">
        <Sider className="app-sider" width={232} breakpoint="lg" collapsedWidth={0}>
          <Menu
            className="app-menu"
            mode="inline"
            selectedKeys={[selectedKey]}
            defaultOpenKeys={location.pathname.startsWith(directoriesPath) ? ['/directories'] : []}
            items={menuItems}
          />
        </Sider>
        <Content className="app-content">
          <Outlet />
        </Content>
      </Layout>
      <Modal
        title="Настройки пользователя"
        open={settingsOpen}
        onCancel={() => setSettingsOpen(false)}
        onOk={() => profileForm.submit()}
        okText="Сохранить"
        cancelText="Отмена"
        confirmLoading={profileSaving}
        forceRender
      >
        <Form form={profileForm} layout="vertical" onFinish={handleProfileSave}>
          <Form.Item label="Оформление">
            <Slider
              min={0}
              max={2}
              step={1}
              ariaLabelForHandle="Тема оформления"
              ariaValueTextFormatterForHandle={value => themeLabels[themeOptions[value]]}
              value={themeOptions.indexOf(appTheme)}
              marks={{
                0: 'Текущая',
                1: 'Тёмная',
                2: 'Розовая',
              }}
              tooltip={{
                formatter: value => (value === undefined || !themeOptions[value] ? '' : themeLabels[themeOptions[value]]),
              }}
              onChange={handleThemeChange}
            />
          </Form.Item>
          <Form.Item
            name="displayName"
            label="Имя пользователя"
            rules={[{ required: true, whitespace: true, max: 120, message: 'Укажите имя длиной не более 120 символов' }]}
          >
            <Input autoComplete="name" />
          </Form.Item>
          <Form.Item
            name="username"
            label="Логин"
            rules={[{ required: true, min: 3, max: 64, message: 'Логин должен содержать от 3 до 64 символов' }]}
          >
            <Input autoComplete="username" />
          </Form.Item>
          <Form.Item
            name="password"
            label="Новый пароль"
            rules={[{ min: 12, max: 256, message: 'Пароль должен содержать от 12 до 256 символов' }]}
          >
            <Input.Password placeholder="Оставьте пустым, чтобы не менять" autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="Повторите новый пароль"
            dependencies={['password']}
            rules={[({ getFieldValue }) => ({
              validator(_, value) {
                const password = getFieldValue('password');
                if (!password && !value) return Promise.resolve();
                if (password && password === value) return Promise.resolve();
                return Promise.reject(new Error('Пароли не совпадают'));
              },
            })]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Typography.Paragraph type="secondary">
            При смене пароля другие активные сеансы будут завершены.
          </Typography.Paragraph>
          <div className="profile-secret-control">
            <Button
              type="text"
              size="small"
              htmlType="button"
              icon={<EllipsisOutlined />}
              aria-label="Секретная кнопка"
              onClick={handleSecretClick}
            />
          </div>
        </Form>
      </Modal>
      {catVisible && (
        <button
          type="button"
          className={`easter-egg-cat${catPetted ? ' easter-egg-cat-petted' : ''}`}
          style={catPetted && catPosition !== null ? { left: catPosition } : undefined}
          aria-label={catPetted ? 'Кот доволен' : 'Погладить кота'}
          aria-pressed={catPetted}
          onClick={event => {
            if (!catPetted) {
              setCatPosition(event.currentTarget.getBoundingClientRect().left);
              setCatPetted(true);
            }
          }}
          onAnimationEnd={() => setCatVisible(false)}
        >
          <span className="easter-egg-cat-heart" aria-hidden="true">♥</span>
          <span aria-hidden="true">🐈</span>
        </button>
      )}
    </Layout>
  );
}
