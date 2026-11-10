import { useEffect, useState } from 'react';
import { Modal, Form, Input, InputNumber, DatePicker, Select, message } from 'antd';
import dayjs from 'dayjs';
import { createProject, updateProject } from '@/services/projects';
import { getEmployees } from '@/services/directories';
import type { Employee } from '@/types';

export default function ProjectForm({ visible, onClose, initialData }: any) {
  const [form] = Form.useForm();
  const [employees, setEmployees] = useState<Employee[]>([]);

  useEffect(() => {
    if (visible) {
      getEmployees().then(res => setEmployees(res.data));
      if (initialData) {
        form.setFieldsValue({
          ...initialData,
          plannedStart: dayjs(initialData.plannedStart),
          plannedEnd: dayjs(initialData.plannedEnd),
          actualStart: initialData.actualStart ? dayjs(initialData.actualStart) : null,
          actualEnd: initialData.actualEnd ? dayjs(initialData.actualEnd) : null,
        });
      } else {
        form.resetFields();
        form.setFieldsValue({
          initialInvestment: 0,
          annualCashFlow: 0,
          discountRate: 10,
          usefulLifeYears: 5,
          salvageValue: 0,
        });
      }
    }
  }, [visible, initialData]);

  const handleOk = async () => {
    const values = await form.validateFields();
    const payload = {
      ...values,
      plannedStart: values.plannedStart?.format('YYYY-MM-DD'),
      plannedEnd: values.plannedEnd?.format('YYYY-MM-DD'),
      actualStart: values.actualStart?.format('YYYY-MM-DD') || null,
      actualEnd: values.actualEnd?.format('YYYY-MM-DD') || null,
      isArchived: false,
    };
    if (initialData) {
      await updateProject(initialData.id, payload);
      message.success('Проект обновлён');
    } else {
      await createProject(payload);
      message.success('Проект создан');
    }
    onClose();
  };

  return (
    <Modal title={initialData ? 'Редактировать проект' : 'Новый проект'} open={visible} onOk={handleOk} onCancel={onClose} width={600}>
      <Form form={form} layout="vertical">
        <Form.Item name="name" label="Название проекта" rules={[{ required: true }]}>
          <Input />
        </Form.Item>
        <Form.Item name="plannedStart" label="Плановая дата начала" rules={[{ required: true }]}>
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="plannedEnd" label="Плановая дата завершения" rules={[{ required: true }]}>
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="actualStart" label="Фактическая дата начала">
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="actualEnd" label="Фактическая дата завершения">
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="initialInvestment" label="Начальные инвестиции" rules={[{ required: true }]}> 
          <InputNumber style={{ width: '100%' }} min={0} />
        </Form.Item>
        <Form.Item name="annualCashFlow" label="Ожидаемый ежегодный денежный поток" rules={[{ required: true }]}> 
          <InputNumber style={{ width: '100%' }} min={0} />
        </Form.Item>
        <Form.Item name="discountRate" label="Ставка дисконтирования (%)" rules={[{ required: true }]}> 
          <InputNumber style={{ width: '100%' }} min={0} max={100} step={0.1} />
        </Form.Item>
        <Form.Item name="usefulLifeYears" label="Плановый срок службы (лет)" rules={[{ required: true }]}> 
          <InputNumber style={{ width: '100%' }} min={1} precision={0} />
        </Form.Item>
        <Form.Item name="salvageValue" label="Ликвидационная стоимость"> 
          <InputNumber style={{ width: '100%' }} min={0} />
        </Form.Item>
        <Form.Item name="managerId" label="Руководитель проекта" rules={[{ required: true }]}>
          <Select options={employees.map((e: Employee) => ({ label: `${e.lastName} ${e.firstName} ${e.middleName}`, value: e.id }))} />
        </Form.Item>
      </Form>
    </Modal>
  );
}