import { SearchOutlined, UndoOutlined } from '@ant-design/icons';
import {
  Button,
  DatePicker,
  Flex,
  Form,
  Input,
  InputNumber,
  Select,
} from 'antd';
import type { FormInstance } from 'antd';
import { useEffect } from 'react';
import type { ReactElement, ReactNode, Ref } from 'react';

import type {
  ColumnSearch,
  FiltersObject,
  QueryTableColumn,
  QueryTableProps,
} from '../types.js';

function renderControl(column: ColumnSearch) {
  switch (column.searchType) {
    case 'select':
      return <Select {...column.searchProps} />;
    case 'inputNumber':
      return <InputNumber {...column.searchProps} />;
    case 'datepicker':
      return (
        <DatePicker
          showTime={{ format: 'HH:mm:ss' }}
          format="YYYY-MM-DD HH:mm:ss"
          {...column.searchProps}
        />
      );
    default:
      return <Input {...column.searchProps} />;
  }
}

function toNamePart(value: unknown) {
  return typeof value === 'number' ? value : String(value);
}

export function renderSearchFields<Row extends object>(
  columns: readonly QueryTableColumn<Row>[],
): ReactElement[] {
  return columns.flatMap((column) => {
    if ('children' in column) return renderSearchFields(column.children);
    if (!column.search) return [];

    const field = column.searchField ?? column.key ?? column.dataIndex;
    if (field == null) return [];

    const name = Array.isArray(field)
      ? field.map(toNamePart)
      : toNamePart(field);
    const label =
      column.searchLabel ??
      (typeof column.title === 'function' ? undefined : column.title) ??
      (Array.isArray(name) ? name.join('.') : String(name));

    return [
      <Form.Item key={JSON.stringify(name)} name={name} label={label}>
        {renderControl(column)}
      </Form.Item>,
    ];
  });
}

type SearchFormProps = {
  name: string;
  form: FormInstance<FiltersObject>;
  formRef: Ref<FormInstance<FiltersObject>>;
  onFormMount: (form: FormInstance<FiltersObject>) => void;
  initialValues: FiltersObject;
  fields: ReactNode;
  labels?: QueryTableProps<object>['labels'];
  onFinish: (values: FiltersObject) => void;
  reset: () => void;
};

export function SearchForm({
  name,
  form,
  formRef,
  onFormMount,
  initialValues,
  fields,
  labels,
  onFinish,
  reset,
}: SearchFormProps) {
  useEffect(() => onFormMount(form), [form, onFormMount]);

  return (
    <Form
      name={name}
      form={form}
      ref={formRef}
      layout="vertical"
      initialValues={initialValues}
      onFinish={onFinish}
    >
      <Flex gap="middle" align="end" wrap>
        {fields}
        <Form.Item>
          <Flex gap="small">
            <Button
              type="primary"
              htmlType="submit"
              icon={<SearchOutlined aria-hidden />}
            >
              {labels?.search ?? '查询'}
            </Button>
            <Button onClick={reset} icon={<UndoOutlined aria-hidden />}>
              {labels?.reset ?? '重置'}
            </Button>
          </Flex>
        </Form.Item>
      </Flex>
    </Form>
  );
}
