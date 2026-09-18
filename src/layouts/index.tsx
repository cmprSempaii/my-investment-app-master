import { Outlet, Link, useLocation } from 'react-router-dom';
import { Layout, Menu } from 'antd';
import { AppstoreOutlined, UnorderedListOutlined, FileTextOutlined, BookOutlined, FolderOpenOutlined } from '@ant-design/icons';

const { Header, Content, Sider } = Layout;

export default function AppLayout() {
  const location = useLocation();
  const menuItems = [
    { key: '/projects', icon: <AppstoreOutlined />, label: <Link to="/projects">Проекты</Link> },
    { key: '/tasks', icon: <UnorderedListOutlined />, label: <Link to="/tasks">Задачи</Link> },
    { key: '/reports', icon: <FileTextOutlined />, label: <Link to="/reports">Отчёты (активные)</Link> },
    { key: '/archived-reports', icon: <FolderOpenOutlined />, label: <Link to="/archived-reports">Архивные отчёты</Link> },
    { key: '/directories', icon: <BookOutlined />, label: 'Справочники', children: [
      { key: '/directories/employees', label: <Link to="/directories/employees">Сотрудники</Link> },
      { key: '/directories/object-types', label: <Link to="/directories/object-types">Виды объектов</Link> },
      { key: '/directories/departments', label: <Link to="/directories/departments">Подразделения</Link> },
      { key: '/directories/task-statuses', label: <Link to="/directories/task-statuses">Статусы задач</Link> },
    ] },
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ color: 'white', fontSize: '20px', paddingLeft: '24px' }}>
        Инвестиционное планирование
      </Header>
      <Layout>
        <Sider width={200} theme="light">
          <Menu mode="inline" selectedKeys={[location.pathname]} items={menuItems} />
        </Sider>
        <Content style={{ padding: '24px', background: '#fff' }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}