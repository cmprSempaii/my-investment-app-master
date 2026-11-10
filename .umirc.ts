import { defineConfig } from 'umi';

export default defineConfig({
  esbuildMinifyIIFE: true,
  routes: [
    { path: '/', redirect: '/projects' },
    { path: '/login', component: 'Auth/index', name: 'Вход' },
    { path: '/setup', component: 'Auth/index', name: 'Первый запуск' },
    { path: '/projects', component: 'Projects/index', name: 'Проекты' },
    { path: '/finance', component: 'Finance/index', name: 'Финансовое планирование' },
    { path: '/tasks', component: 'Tasks/index', name: 'Задачи' },
    { path: '/reports', component: 'Reports/index', name: 'Отчёты (активные)' },
    { path: '/archived-reports', component: 'ArchivedReports/index', name: 'Архивные отчёты' },
    { path: '/users', component: 'Users/index', name: 'Пользователи' },
    {
      path: '/directories',
      name: 'Справочники',
      routes: [
        { path: '/directories/employees', component: 'Directories/Employees', name: 'Сотрудники' },
        { path: '/directories/object-types', component: 'Directories/ObjectTypes', name: 'Виды объектов' },
        { path: '/directories/departments', component: 'Directories/Departments', name: 'Подразделения' },
        { path: '/directories/task-statuses', component: 'Directories/TaskStatuses', name: 'Статусы задач' },
      ],
    },
  ],
  proxy: {
    '/api': {
      target: 'http://localhost:4000/',
      changeOrigin: true,
      pathRewrite: { '^/api': '' },
    },
  },
  npmClient: 'npm',
});