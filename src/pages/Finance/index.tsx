import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { Dayjs } from 'dayjs';
import * as XLSX from 'xlsx';
import {
  calculateAmortizationSchedule,
  calculateIRR,
  calculateNPV,
  calculateROI,
  formatCurrency,
  formatPercent,
} from '@/utils/helpers';
import {
  createBudgetItem,
  createExpertReview,
  createProjectApproval,
  deleteBudgetItem,
  getExpertReviews,
  getProjectApprovals,
  getProjectBudget,
  updateBudgetItem,
  updateExpertReview,
  updateProjectApproval,
} from '@/services/finance';
import { getEmployees } from '@/services/directories';
import { getProjects } from '@/services/projects';
import type {
  ApprovalStatus,
  Employee,
  ExpertReview,
  ExpertReviewStatus,
  Project,
  ProjectApproval,
  ProjectBudgetItem,
} from '@/types';

type BudgetFormValues = {
  article: string;
  plannedDate: Dayjs;
  amount: number;
  description?: string;
};

type ReviewFormValues = { reviewerId: number };
type ReviewResultValues = { status: Exclude<ExpertReviewStatus, 'pending'>; conclusion: string };
type ApprovalFormValues = { approverId: number; requestComment?: string };
type DecisionFormValues = { decisionComment?: string };

const employeeName = (employees: Employee[], id: number) => {
  const employee = employees.find(item => Number(item.id) === Number(id));
  return employee ? `${employee.lastName} ${employee.firstName} ${employee.middleName}` : `Сотрудник #${id}`;
};

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const exportSheets = (sheets: { name: string; rows: Record<string, string | number>[] }[], filename: string) => {
  const workbook = XLSX.utils.book_new();
  sheets.forEach(({ name, rows }) => {
    const worksheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(workbook, worksheet, name.slice(0, 31));
  });
  const safeFilename = filename.replace(/[<>:"/\\|?*]/g, '_');
  XLSX.writeFile(workbook, `${safeFilename}.xlsx`);
  message.success('Отчёт выгружен');
};

export default function FinancePage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [projectId, setProjectId] = useState<number>();
  const [budgetItems, setBudgetItems] = useState<ProjectBudgetItem[]>([]);
  const [reviews, setReviews] = useState<ExpertReview[]>([]);
  const [approvals, setApprovals] = useState<ProjectApproval[]>([]);
  const [loading, setLoading] = useState(false);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<ProjectBudgetItem | null>(null);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [finishingReview, setFinishingReview] = useState<ExpertReview | null>(null);
  const [approvalModalOpen, setApprovalModalOpen] = useState(false);
  const [decidingApproval, setDecidingApproval] = useState<{ approval: ProjectApproval; status: ApprovalStatus } | null>(null);
  const [budgetForm] = Form.useForm<BudgetFormValues>();
  const [reviewForm] = Form.useForm<ReviewFormValues>();
  const [reviewResultForm] = Form.useForm<ReviewResultValues>();
  const [approvalForm] = Form.useForm<ApprovalFormValues>();
  const [decisionForm] = Form.useForm<DecisionFormValues>();

  const selectedProject = projects.find(project => Number(project.id) === projectId);

  useEffect(() => {
    Promise.all([getProjects(false), getEmployees()])
      .then(([projectResponse, employeeResponse]) => {
        setProjects(projectResponse.data);
        setEmployees(employeeResponse.data);
        if (projectResponse.data.length) setProjectId(Number(projectResponse.data[0].id));
      })
      .catch(error => message.error(errorMessage(error, 'Не удалось загрузить проекты и сотрудников')));
  }, []);

  useEffect(() => {
    if (projectId === undefined) {
      setBudgetItems([]);
      setReviews([]);
      setApprovals([]);
      return;
    }

    let active = true;
    setLoading(true);
    Promise.all([
      getProjectBudget(projectId),
      getExpertReviews(projectId),
      getProjectApprovals(projectId),
    ]).then(([budgetResponse, reviewResponse, approvalResponse]) => {
      if (!active) return;
      setBudgetItems(budgetResponse.data);
      setReviews(reviewResponse.data);
      setApprovals(approvalResponse.data);
    }).catch(error => {
      if (active) message.error(errorMessage(error, 'Не удалось загрузить финансовые данные проекта'));
    }).finally(() => {
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, [projectId]);

  const refreshProjectData = async () => {
    if (projectId === undefined) return;
    const [budgetResponse, reviewResponse, approvalResponse] = await Promise.all([
      getProjectBudget(projectId),
      getExpertReviews(projectId),
      getProjectApprovals(projectId),
    ]);
    setBudgetItems(budgetResponse.data);
    setReviews(reviewResponse.data);
    setApprovals(approvalResponse.data);
  };

  const metrics = useMemo(() => {
    if (!selectedProject) return null;
    const investment = selectedProject.initialInvestment ?? 0;
    const annualCashFlow = selectedProject.annualCashFlow ?? 0;
    const usefulLifeYears = selectedProject.usefulLifeYears ?? 0;
    const salvageValue = selectedProject.salvageValue ?? 0;
    return {
      roi: calculateROI(investment, annualCashFlow, usefulLifeYears, salvageValue),
      npv: calculateNPV(investment, selectedProject.discountRate ?? 0, annualCashFlow, usefulLifeYears, salvageValue),
      irr: calculateIRR(investment, annualCashFlow, usefulLifeYears, salvageValue),
      amortization: calculateAmortizationSchedule(investment, salvageValue, usefulLifeYears),
    };
  }, [selectedProject]);

  const outflowRows = useMemo(() => {
    const grouped = new Map<string, { year: string; article: string; amount: number; entries: number }>();
    budgetItems.forEach(item => {
      const year = item.plannedDate.slice(0, 4);
      const key = `${year}:${item.article}`;
      const row = grouped.get(key) ?? { year, article: item.article, amount: 0, entries: 0 };
      row.amount += item.amount;
      row.entries += 1;
      grouped.set(key, row);
    });
    return Array.from(grouped.values()).sort((a, b) => a.year.localeCompare(b.year) || a.article.localeCompare(b.article, 'ru'));
  }, [budgetItems]);

  const totalBudget = budgetItems.reduce((sum, item) => sum + item.amount, 0);
  const budgetRows = budgetItems.map(item => ({
    'Дата платежа': item.plannedDate,
    'Статья затрат': item.article,
    'Сумма': item.amount,
    'Описание': item.description || '-',
  }));
  const outflowReportRows = outflowRows.map(row => ({
    'Год': row.year,
    'Статья затрат': row.article,
    'Плановый отток': row.amount,
    'Количество платежей': row.entries,
  }));
  const depreciationRows = (metrics?.amortization ?? []).map(period => ({
    'Год эксплуатации': period.year,
    'Балансовая стоимость на начало': period.openingValue,
    'Амортизация за год': period.depreciation,
    'Балансовая стоимость на конец': period.closingValue,
  }));

  const openNewBudgetItem = () => {
    setEditingBudget(null);
    budgetForm.resetFields();
    budgetForm.setFieldsValue({ plannedDate: dayjs(), amount: 0 });
    setBudgetModalOpen(true);
  };

  const openEditBudgetItem = (item: ProjectBudgetItem) => {
    setEditingBudget(item);
    budgetForm.setFieldsValue({
      article: item.article,
      plannedDate: dayjs(item.plannedDate),
      amount: item.amount,
      description: item.description,
    });
    setBudgetModalOpen(true);
  };

  const saveBudgetItem = async () => {
    const values = await budgetForm.validateFields();
    if (projectId === undefined) return;
    const payload = {
      projectId,
      article: values.article.trim(),
      plannedDate: values.plannedDate.format('YYYY-MM-DD'),
      amount: values.amount,
      description: values.description?.trim() ?? '',
    };
    try {
      if (editingBudget) {
        await updateBudgetItem(editingBudget.id, payload);
        message.success('Статья бюджета обновлена');
      } else {
        await createBudgetItem(payload);
        message.success('Статья бюджета добавлена');
      }
      setBudgetModalOpen(false);
      await refreshProjectData();
    } catch (error) {
      message.error(errorMessage(error, 'Не удалось сохранить статью бюджета'));
    }
  };

  const removeBudgetItem = async (id: number) => {
    try {
      await deleteBudgetItem(id);
      message.success('Статья бюджета удалена');
      await refreshProjectData();
    } catch (error) {
      message.error(errorMessage(error, 'Не удалось удалить статью бюджета'));
    }
  };

  const startExpertReview = async () => {
    const values = await reviewForm.validateFields();
    if (projectId === undefined) return;
    try {
      await createExpertReview({
        projectId,
        reviewerId: values.reviewerId,
        status: 'pending',
        conclusion: '',
        createdAt: new Date().toISOString(),
        reviewedAt: null,
      });
      message.success('Экспертная проверка назначена');
      setReviewModalOpen(false);
      reviewForm.resetFields();
      await refreshProjectData();
    } catch (error) {
      message.error(errorMessage(error, 'Не удалось назначить экспертную проверку'));
    }
  };

  const finishExpertReview = async () => {
    if (!finishingReview) return;
    const values = await reviewResultForm.validateFields();
    try {
      await updateExpertReview(finishingReview.id, {
        status: values.status,
        conclusion: values.conclusion.trim(),
        reviewedAt: new Date().toISOString(),
      });
      message.success('Результат экспертной проверки сохранён');
      setFinishingReview(null);
      reviewResultForm.resetFields();
      await refreshProjectData();
    } catch (error) {
      message.error(errorMessage(error, 'Не удалось сохранить результат проверки'));
    }
  };

  const requestApproval = async () => {
    const values = await approvalForm.validateFields();
    if (projectId === undefined) return;
    try {
      await createProjectApproval({
        projectId,
        approverId: values.approverId,
        status: 'pending',
        requestComment: values.requestComment?.trim() ?? '',
        decisionComment: '',
        requestedAt: new Date().toISOString(),
        decidedAt: null,
      });
      message.success('Проект направлен на электронное согласование');
      setApprovalModalOpen(false);
      approvalForm.resetFields();
      await refreshProjectData();
    } catch (error) {
      message.error(errorMessage(error, 'Не удалось направить проект на согласование'));
    }
  };

  const saveApprovalDecision = async () => {
    if (!decidingApproval) return;
    const values = await decisionForm.validateFields();
    try {
      await updateProjectApproval(decidingApproval.approval.id, {
        status: decidingApproval.status,
        decisionComment: values.decisionComment?.trim() ?? '',
        decidedAt: new Date().toISOString(),
      });
      message.success('Решение по согласованию сохранено');
      setDecidingApproval(null);
      decisionForm.resetFields();
      await refreshProjectData();
    } catch (error) {
      message.error(errorMessage(error, 'Не удалось сохранить решение по согласованию'));
    }
  };

  const budgetColumns: ColumnsType<ProjectBudgetItem> = [
    { title: 'Плановая дата', dataIndex: 'plannedDate', key: 'plannedDate' },
    { title: 'Статья затрат', dataIndex: 'article', key: 'article' },
    { title: 'Сумма', dataIndex: 'amount', key: 'amount', render: (amount: number) => formatCurrency(amount) },
    { title: 'Описание', dataIndex: 'description', key: 'description', render: (value: string) => value || '-' },
    {
      title: 'Действия',
      key: 'actions',
      render: (_: unknown, record: ProjectBudgetItem) => (
        <Space>
          <Button size="small" onClick={() => openEditBudgetItem(record)}>Изменить</Button>
          <Popconfirm title="Удалить статью бюджета?" onConfirm={() => removeBudgetItem(record.id)}>
            <Button size="small" danger>Удалить</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const outflowColumns: ColumnsType<(typeof outflowRows)[number]> = [
    { title: 'Год', dataIndex: 'year', key: 'year' },
    { title: 'Статья затрат', dataIndex: 'article', key: 'article' },
    { title: 'Плановый отток', dataIndex: 'amount', key: 'amount', render: (amount: number) => formatCurrency(amount) },
    { title: 'Количество платежей', dataIndex: 'entries', key: 'entries' },
  ];

  const depreciationColumns: ColumnsType<NonNullable<typeof metrics>['amortization'][number]> = [
    { title: 'Год эксплуатации', dataIndex: 'year', key: 'year' },
    { title: 'Балансовая стоимость на начало', dataIndex: 'openingValue', key: 'openingValue', render: (value: number) => formatCurrency(value) },
    { title: 'Амортизация за год', dataIndex: 'depreciation', key: 'depreciation', render: (value: number) => formatCurrency(value) },
    { title: 'Балансовая стоимость на конец', dataIndex: 'closingValue', key: 'closingValue', render: (value: number) => formatCurrency(value) },
  ];

  const reviewColumns: ColumnsType<ExpertReview> = [
    { title: 'Эксперт', dataIndex: 'reviewerId', key: 'reviewerId', render: (id: number) => employeeName(employees, id) },
    {
      title: 'Статус',
      dataIndex: 'status',
      key: 'status',
      render: (status: ExpertReviewStatus) => {
        const label = status === 'pending' ? 'На проверке' : status === 'approved' ? 'Проверено' : 'Требует доработки';
        return <Tag color={status === 'approved' ? 'green' : status === 'revision' ? 'red' : 'blue'}>{label}</Tag>;
      },
    },
    { title: 'Заключение', dataIndex: 'conclusion', key: 'conclusion', render: (value: string) => value || '-' },
    { title: 'Назначено', dataIndex: 'createdAt', key: 'createdAt', render: (value: string) => dayjs(value).format('DD.MM.YYYY HH:mm') },
    { title: 'Проверено', dataIndex: 'reviewedAt', key: 'reviewedAt', render: (value: string | null) => value ? dayjs(value).format('DD.MM.YYYY HH:mm') : '-' },
    {
      title: 'Действия',
      key: 'actions',
      render: (_: unknown, record: ExpertReview) => record.status === 'pending'
        ? <Button size="small" onClick={() => { setFinishingReview(record); reviewResultForm.resetFields(); }}>Внести результат</Button>
        : '-',
    },
  ];

  const approvalColumns: ColumnsType<ProjectApproval> = [
    { title: 'Согласующий', dataIndex: 'approverId', key: 'approverId', render: (id: number) => employeeName(employees, id) },
    {
      title: 'Статус',
      dataIndex: 'status',
      key: 'status',
      render: (status: ApprovalStatus) => {
        const label = status === 'pending' ? 'Ожидает решения' : status === 'approved' ? 'Согласовано' : 'Отклонено';
        return <Tag color={status === 'approved' ? 'green' : status === 'rejected' ? 'red' : 'blue'}>{label}</Tag>;
      },
    },
    { title: 'Комментарий к запросу', dataIndex: 'requestComment', key: 'requestComment', render: (value: string) => value || '-' },
    { title: 'Решение / комментарий', dataIndex: 'decisionComment', key: 'decisionComment', render: (value: string) => value || '-' },
    { title: 'Направлено', dataIndex: 'requestedAt', key: 'requestedAt', render: (value: string) => dayjs(value).format('DD.MM.YYYY HH:mm') },
    { title: 'Решение принято', dataIndex: 'decidedAt', key: 'decidedAt', render: (value: string | null) => value ? dayjs(value).format('DD.MM.YYYY HH:mm') : '-' },
    {
      title: 'Действия',
      key: 'actions',
      render: (_: unknown, record: ProjectApproval) => record.status === 'pending' ? (
        <Space>
          <Button size="small" type="primary" onClick={() => { setDecidingApproval({ approval: record, status: 'approved' }); decisionForm.resetFields(); }}>Согласовать</Button>
          <Button size="small" danger onClick={() => { setDecidingApproval({ approval: record, status: 'rejected' }); decisionForm.resetFields(); }}>Отклонить</Button>
        </Space>
      ) : '-',
    },
  ];

  const latestReview = [...reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const hasApprovedReview = latestReview?.status === 'approved';
  const budgetExport = () => exportSheets([{ name: 'Бюджет', rows: budgetRows }], 'Бюджет_проекта');
  const outflowExport = () => exportSheets([{ name: 'План оттоков', rows: outflowReportRows }], 'План_денежных_оттоков');
  const depreciationExport = () => exportSheets([{ name: 'Амортизация и баланс', rows: depreciationRows }], 'План_амортизации_и_баланс');
  const fullExport = () => exportSheets([
    { name: 'Бюджет', rows: budgetRows },
    { name: 'План оттоков', rows: outflowReportRows },
    { name: 'Амортизация и баланс', rows: depreciationRows },
  ], `Финансовый_план_${selectedProject?.name ?? 'проекта'}`);

  return (
    <div>
      <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }} wrap>
        <Space>
          <Typography.Text strong>Проект:</Typography.Text>
          <Select
            style={{ minWidth: 280 }}
            placeholder="Выберите проект"
            value={projectId}
            onChange={setProjectId}
            options={projects.map(project => ({ label: project.name, value: Number(project.id) }))}
          />
        </Space>
        <Button onClick={fullExport} disabled={!selectedProject}>Выгрузить финансовые планы Excel</Button>
      </Space>

      {!selectedProject ? (
        <Alert type="info" showIcon title="Нет активных проектов для финансового планирования" />
      ) : (
        <>
          <Card title="Показатели экономической эффективности" style={{ marginBottom: 16 }}>
            <Space size="large" wrap>
              <Statistic title="ROI" value={metrics?.roi === null ? '-' : formatPercent(metrics?.roi)} />
              <Statistic title="NPV" value={metrics?.npv === null ? '-' : formatCurrency(metrics?.npv)} />
              <Statistic title="IRR" value={metrics?.irr === null ? '-' : formatPercent(metrics?.irr)} />
              <Statistic title="Общий бюджет" value={formatCurrency(totalBudget)} />
            </Space>
            <Typography.Paragraph type="secondary" style={{ margin: '12px 0 0' }}>
              Показатели ROI, NPV и IRR рассчитаны по исходным инвестиционным параметрам проекта.
            </Typography.Paragraph>
          </Card>

          <Tabs items={[
            {
              key: 'budget',
              label: 'Бюджет и оттоки',
              children: (
                <Space orientation="vertical" size="large" style={{ width: '100%' }}>
                  <Card
                    title="Бюджет проекта в разрезе статей затрат"
                    extra={<Button type="primary" onClick={openNewBudgetItem}>Добавить статью затрат</Button>}
                  >
                    <Table
                      rowKey="id"
                      loading={loading}
                      dataSource={budgetItems}
                      columns={budgetColumns}
                      pagination={false}
                      summary={() => (
                        <Table.Summary.Row>
                          <Table.Summary.Cell index={0} colSpan={2}><strong>Итого</strong></Table.Summary.Cell>
                          <Table.Summary.Cell index={2}><strong>{formatCurrency(totalBudget)}</strong></Table.Summary.Cell>
                          <Table.Summary.Cell index={3} colSpan={2} />
                        </Table.Summary.Row>
                      )}
                    />
                    <Button style={{ marginTop: 12 }} onClick={budgetExport}>Выгрузить бюджет Excel</Button>
                  </Card>
                  <Card title="План оттоков денежных средств по годам и статьям">
                    <Table
                      rowKey={record => `${record.year}-${record.article}`}
                      loading={loading}
                      dataSource={outflowRows}
                      columns={outflowColumns}
                      pagination={false}
                      locale={{ emptyText: 'Добавьте бюджетные статьи с плановыми датами платежей' }}
                    />
                    <Button style={{ marginTop: 12 }} onClick={outflowExport} disabled={!outflowRows.length}>Выгрузить план оттоков Excel</Button>
                  </Card>
                </Space>
              ),
            },
            {
              key: 'depreciation',
              label: 'Амортизация и балансовая стоимость',
              children: (
                <Card
                  title="План амортизации и отчёт об изменении балансовой стоимости"
                  extra={<Button onClick={depreciationExport} disabled={!depreciationRows.length}>Выгрузить Excel</Button>}
                >
                  {!metrics?.amortization.length ? (
                    <Alert
                      type="warning"
                      showIcon
                      title="Невозможно построить график амортизации"
                      description="Укажите начальные инвестиции, ликвидационную стоимость не выше инвестиций и целый срок службы в карточке проекта."
                    />
                  ) : (
                    <>
                      <Typography.Paragraph>
                        Метод: линейная амортизация; первоначальная стоимость — {formatCurrency(selectedProject.initialInvestment ?? 0)},
                        {' '}ликвидационная стоимость — {formatCurrency(selectedProject.salvageValue ?? 0)},
                        {' '}срок службы — {selectedProject.usefulLifeYears} лет.
                      </Typography.Paragraph>
                      <Table
                        rowKey="year"
                        dataSource={metrics.amortization}
                        columns={depreciationColumns}
                        pagination={false}
                        summary={data => {
                          const totalDepreciation = data.reduce((sum, period) => sum + period.depreciation, 0);
                          return (
                            <Table.Summary.Row>
                              <Table.Summary.Cell index={0}><strong>Итого</strong></Table.Summary.Cell>
                              <Table.Summary.Cell index={1}><strong>{formatCurrency(selectedProject.initialInvestment ?? 0)}</strong></Table.Summary.Cell>
                              <Table.Summary.Cell index={2}><strong>{formatCurrency(totalDepreciation)}</strong></Table.Summary.Cell>
                              <Table.Summary.Cell index={3}><strong>{formatCurrency(data[data.length - 1]?.closingValue ?? 0)}</strong></Table.Summary.Cell>
                            </Table.Summary.Row>
                          );
                        }}
                      />
                    </>
                  )}
                </Card>
              ),
            },
            {
              key: 'workflow',
              label: 'Экспертиза и согласование',
              children: (
                <Space orientation="vertical" size="large" style={{ width: '100%' }}>
                  <Card
                    title="Экспертная проверка"
                    extra={<Button type="primary" onClick={() => { reviewForm.resetFields(); setReviewModalOpen(true); }}>Назначить эксперта</Button>}
                  >
                    <Table rowKey="id" loading={loading} dataSource={reviews} columns={reviewColumns} pagination={false} />
                  </Card>
                  <Card
                    title="Электронное согласование"
                    extra={(
                      <Button
                        type="primary"
                        disabled={!hasApprovedReview}
                        onClick={() => { approvalForm.resetFields(); setApprovalModalOpen(true); }}
                      >
                        Направить на согласование
                      </Button>
                    )}
                  >
                    {!hasApprovedReview && (
                      <Alert
                        style={{ marginBottom: 16 }}
                        type="info"
                        showIcon
                        title="Сначала должна быть завершена экспертная проверка с положительным заключением."
                      />
                    )}
                    <Table rowKey="id" loading={loading} dataSource={approvals} columns={approvalColumns} pagination={false} />
                  </Card>
                </Space>
              ),
            },
          ]} />
        </>
      )}

      <Modal
        title={editingBudget ? 'Изменить статью бюджета' : 'Добавить статью бюджета'}
        open={budgetModalOpen}
        onOk={saveBudgetItem}
        onCancel={() => setBudgetModalOpen(false)}
        forceRender
      >
        <Form form={budgetForm} layout="vertical">
          <Form.Item name="article" label="Статья затрат" rules={[{ required: true, whitespace: true, message: 'Укажите статью затрат' }]}>
            <Input placeholder="Например, оборудование или строительно-монтажные работы" />
          </Form.Item>
          <Form.Item name="plannedDate" label="Плановая дата платежа" rules={[{ required: true, message: 'Укажите дату платежа' }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="amount" label="Плановая сумма" rules={[{ required: true, message: 'Укажите сумму' }]}>
            <InputNumber style={{ width: '100%' }} min={0.01} precision={2} />
          </Form.Item>
          <Form.Item name="description" label="Описание"><Input.TextArea rows={3} /></Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Назначить экспертную проверку"
        open={reviewModalOpen}
        onOk={startExpertReview}
        onCancel={() => setReviewModalOpen(false)}
        forceRender
      >
        <Form form={reviewForm} layout="vertical">
          <Form.Item name="reviewerId" label="Эксперт" rules={[{ required: true, message: 'Выберите эксперта' }]}>
            <Select options={employees.map(employee => ({ label: employeeName([employee], employee.id), value: Number(employee.id) }))} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Результат экспертной проверки"
        open={finishingReview !== null}
        onOk={finishExpertReview}
        onCancel={() => setFinishingReview(null)}
        forceRender
      >
        <Form form={reviewResultForm} layout="vertical">
          <Form.Item name="status" label="Результат" rules={[{ required: true, message: 'Выберите результат проверки' }]}>
            <Select options={[
              { label: 'Положительное заключение', value: 'approved' },
              { label: 'Требует доработки', value: 'revision' },
            ]} />
          </Form.Item>
          <Form.Item name="conclusion" label="Заключение эксперта" rules={[{ required: true, whitespace: true, message: 'Введите заключение' }]}>
            <Input.TextArea rows={4} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Направить проект на согласование"
        open={approvalModalOpen}
        onOk={requestApproval}
        onCancel={() => setApprovalModalOpen(false)}
        forceRender
      >
        <Form form={approvalForm} layout="vertical">
          <Form.Item name="approverId" label="Согласующий" rules={[{ required: true, message: 'Выберите согласующего' }]}>
            <Select options={employees.map(employee => ({ label: employeeName([employee], employee.id), value: Number(employee.id) }))} />
          </Form.Item>
          <Form.Item name="requestComment" label="Комментарий к запросу"><Input.TextArea rows={3} /></Form.Item>
        </Form>
      </Modal>

      <Modal
        title={decidingApproval?.status === 'approved' ? 'Согласовать проект' : 'Отклонить согласование'}
        open={decidingApproval !== null}
        onOk={saveApprovalDecision}
        onCancel={() => setDecidingApproval(null)}
        forceRender
      >
        <Form form={decisionForm} layout="vertical">
          <Form.Item name="decisionComment" label="Комментарий к решению"><Input.TextArea rows={3} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
