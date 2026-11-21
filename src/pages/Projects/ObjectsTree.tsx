import { useEffect, useState } from 'react';
import { Tree, Button, Modal, Form, Input, Select, InputNumber, DatePicker, message, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { isAxiosError } from 'axios';
import { getObjectsByProject, createObject, updateObject, archiveObject, deleteObject } from '@/services/objects';
import { getDepartments, getObjectTypes, getEmployees } from '@/services/directories';
import { getProjectBudget, getProcurementItems } from '@/services/finance';
import dayjs from 'dayjs';
import type { InvestmentObject, Department, ObjectType, Employee } from '@/types';

export default function ObjectsTree({ projectId }: { projectId: number }) {
  const [objects, setObjects] = useState<InvestmentObject[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingObj, setEditingObj] = useState<InvestmentObject | null>(null);
  const [form] = Form.useForm();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [objectTypes, setObjectTypes] = useState<ObjectType[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);

  const loadData = async () => {
    const res = await getObjectsByProject(projectId, true);
    setObjects(res.data);
  };

  useEffect(() => {
    loadData();
    Promise.all([getDepartments(), getObjectTypes(), getEmployees()]).then(([deps, types, emps]) => {
      setDepartments(deps.data);
      setObjectTypes(types.data);
      setEmployees(emps.data);
    });
  }, [projectId]);

  const buildTree = (items: InvestmentObject[], parentId: number | null = null): any[] => {
    return items.filter(item => item.parentId === parentId && !item.isArchived).map(item => ({
      key: item.id,
      title: (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{item.name}</span>
          <span>
            <Button size="small" icon={<EditOutlined />} onClick={() => openEditObject(item)} />
            <Popconfirm title="Удалить объект?" onConfirm={() => handleDeleteObject(item)}>
              <DeleteOutlined />
            </Popconfirm>
            <Button size="small" onClick={() => archiveObject(item.id, true).then(loadData)}>Архив</Button>
          </span>
        </div>
      ),
      children: buildTree(items, item.id),
    }));
  };

  const handleOk = async () => {
    const values = await form.validateFields();
    const payload = {
      ...values,
      projectId,
      plannedStart: values.plannedStart?.format('YYYY-MM-DD'),
      actualStart: values.actualStart?.format('YYYY-MM-DD') || null,
      plannedEnd: values.plannedEnd?.format('YYYY-MM-DD'),
      actualEnd: values.actualEnd?.format('YYYY-MM-DD') || null,
      isArchived: false,
    };
    if (editingObj) {
      await updateObject(editingObj.id, payload);
      message.success('Объект обновлён');
    } else {
      await createObject(payload);
      message.success('Объект создан');
    }
    setModalVisible(false);
    loadData();
  };

  const openNewObject = () => {
    setEditingObj(null);
    form.resetFields();
    form.setFieldsValue({ salvageValue: 0 });
    setModalVisible(true);
  };

  const openEditObject = (item: InvestmentObject) => {
    setEditingObj(item);
    form.setFieldsValue({
      ...item,
      plannedStart: dayjs(item.plannedStart),
      actualStart: item.actualStart ? dayjs(item.actualStart) : null,
      plannedEnd: dayjs(item.plannedEnd),
      actualEnd: item.actualEnd ? dayjs(item.actualEnd) : null,
      usefulLifeYears: item.usefulLifeYears ?? undefined,
      salvageValue: item.salvageValue ?? 0,
    });
    setModalVisible(true);
  };

  const handleDeleteObject = async (item: InvestmentObject) => {
    try {
      if (objects.some(object => object.parentId === item.id)) {
        message.error('Сначала удалите дочерние объекты');
        return;
      }
      const [tasksResponse, budgetResponse, procurementResponse] = await Promise.all([
        import('@/services/tasks').then(module => module.getTasksByProject(projectId)),
        getProjectBudget(projectId),
        getProcurementItems(projectId),
      ]);
      if (tasksResponse.data.some(task => Number(task.objectId) === Number(item.id))) {
        message.error('Объект используется в задачах, удаление невозможно');
        return;
      }
      if (
        budgetResponse.data.some(entry => Number(entry.objectId) === Number(item.id)) ||
        procurementResponse.data.some(entry => Number(entry.objectId) === Number(item.id))
      ) {
        message.error('Объект используется в финансовом плане, удаление невозможно');
        return;
      }
      await deleteObject(item.id);
      message.success('Объект удалён');
      await loadData();
    } catch (error) {
      const detail = isAxiosError<{ error?: string }>(error) ? error.response?.data?.error : undefined;
      message.error(detail || 'Не удалось удалить объект');
    }
  };

  return (
    <div>
      <Button type="primary" icon={<PlusOutlined />} onClick={openNewObject}>Добавить объект</Button>
      <Tree treeData={buildTree(objects)} defaultExpandAll />
      <Modal title={editingObj ? 'Редактировать объект' : 'Новый объект'} open={modalVisible} onOk={handleOk} onCancel={() => setModalVisible(false)} width={600} forceRender>
        <Form form={form} layout="vertical">
          <Form.Item name="parentId" label="Родительский объект">
            <Select allowClear options={objects.filter(o => o.id !== editingObj?.id).map(o => ({ label: o.name, value: o.id }))} />
          </Form.Item>
          <Form.Item name="name" label="Название объекта" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="departmentId" label="Подразделение" rules={[{ required: true }]}>
            <Select options={departments.map((d: Department) => ({ label: d.name, value: d.id }))} />
          </Form.Item>
          <Form.Item name="objectTypeId" label="Вид объекта" rules={[{ required: true }]}>
            <Select options={objectTypes.map((t: ObjectType) => ({ label: t.name, value: t.id }))} />
          </Form.Item>
          <Form.Item name="plannedTotalCost" label="Планируемый общий объем затрат" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} min={0} precision={2} />
          </Form.Item>
          <Form.Item
            name="usefulLifeYears"
            label="Срок полезного использования (лет)"
            extra="Если не указан, для амортизации будет использован срок службы проекта."
          >
            <InputNumber style={{ width: '100%' }} min={1} precision={0} />
          </Form.Item>
          <Form.Item name="salvageValue" label="Ликвидационная стоимость">
            <InputNumber style={{ width: '100%' }} min={0} precision={2} />
          </Form.Item>
          <Form.Item name="plannedStart" label="Плановая дата начала работ" rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="actualStart" label="Фактическая дата начала работ">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="plannedEnd" label="Плановая дата завершения работ" rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="actualEnd" label="Фактическая дата завершения работ">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="responsibleId" label="Ответственный" rules={[{ required: true }]}>
            <Select options={employees.map((e: Employee) => ({ label: `${e.lastName} ${e.firstName} ${e.middleName}`, value: e.id }))} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}