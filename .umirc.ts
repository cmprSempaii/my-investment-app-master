import { defineConfig } from 'umi';

export default defineConfig({
  routes: [
    { path: '/', redirect: '/projects' },
    { path: '/projects', component: 'Projects/index', name: 'Проекты' },
    { path: '/tasks', component: 'Tasks/index', name: 'Задачи' },
    { path: '/reports', component: 'Reports/index', name: 'Отчёты (активные)' },
    { path: '/archived-reports', component: 'ArchivedReports/index', name: 'Архивные отчёты' },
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