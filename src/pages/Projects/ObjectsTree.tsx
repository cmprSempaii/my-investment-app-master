import { useEffect, useState } from 'react';
import { Tree, Button, Modal, Form, Input, Select, InputNumber, DatePicker, message, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { getObjectsByProject, createObject, updateObject, archiveObject, deleteObject } from '@/services/objects';
import { getDepartments, getObjectTypes, getEmployees } from '@/services/directories';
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
            <Button size="small" icon={<EditOutlined />} onClick={() => { setEditingObj(item); setModalVisible(true); }} />
            <Popconfirm title="Удалить объект? (будут удалены все дочерние)" onConfirm={async () => {
              const hasChildren = objects.some(o => o.parentId === item.id);
              if (hasChildren) {
                message.error('Сначала удалите дочерние объекты');
                return;
              }
              const tasksRes = await import('@/services/tasks').then(m => m.getTasksByProject(projectId));
              const hasTasks = tasksRes.data.some(t => t.objectId === item.id);
              if (hasTasks) {
                message.error('Объект используется в задачах, удаление невозможно');
                return;
              }
              await deleteObject(item.id);
              message.success('Удалено');
              loadData();
            }}>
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

  return (
    <div>
      <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingObj(null); form.resetFields(); setModalVisible(true); }}>Добавить объект</Button>
      <Tree treeData={buildTree(objects)} defaultExpandAll />
      <Modal title={editingObj ? 'Редактировать объект' : 'Новый объект'} open={modalVisible} onOk={handleOk} onCancel={() => setModalVisible(false)} width={600}>
        <Form form={form} layout="vertical" initialValues={editingObj ? {
          ...editingObj,
          plannedStart: dayjs(editingObj.plannedStart),
          actualStart: editingObj.actualStart ? dayjs(editingObj.actualStart) : null,
          plannedEnd: dayjs(editingObj.plannedEnd),
          actualEnd: editingObj.actualEnd ? dayjs(editingObj.actualEnd) : null,
        } : {}}>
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
            <InputNumber style={{ width: '100%' }} min={0} />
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