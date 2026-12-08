import advancedSource from './usage/AdvancedExample.tsx?raw';
import basicSource from './usage/BasicExample.tsx?raw';
import columnsSource from './usage/ColumnsExample.tsx?raw';
import fieldsSource from './usage/FieldsExample.tsx?raw';
import integrationSource from './usage/IntegrationExample.tsx?raw';
import linkedSource from './usage/LinkedExample.tsx?raw';
import membersSource from './usage/members.ts?raw';
import sharedSource from './usage/shared.tsx?raw';

export const responseAdapters = {
  items: `const response = { items: rows, total };
return { rows: response.items, total: response.total };`,
  records: `const { data } = { data: { records: rows, total } };
return { rows: data.records, total: data.total };`,
};

export type ResponseFormat = keyof typeof responseAdapters;

function asPackageExample(source: string) {
  return source.replaceAll("'../../src/index.js'", "'antd-query-table'");
}

function exampleFiles(name: string, source: string) {
  return {
    [name]: asPackageExample(source),
    'shared.tsx': asPackageExample(sharedSource),
    'members.ts': asPackageExample(membersSource),
  };
}

export const examples = {
  basic: {
    label: '最简接入',
    description:
      '切换接口返回格式，查看取数过程。翻页后返回已访问的页，表格会先显示缓存，再在后台更新。',
    snippets: exampleFiles('BasicExample.tsx', basicSource),
  },
  columns: {
    label: '按列配置搜索',
    description:
      '组合搜索、表头筛选和排序。还可以切换分页模式、跨页勾选成员、模拟失败和重试。',
    snippets: exampleFiles('ColumnsExample.tsx', columnsSource),
  },
  fields: {
    label: '自定义表单字段',
    description:
      '复用 Ant Design Form.Item 的校验。示例会先查找「林晓」，重置时恢复这个搜索条件。',
    snippets: exampleFiles('FieldsExample.tsx', fieldsSource),
  },
  linked: {
    label: '外部表单联动',
    description:
      '点击「查找成员 17」由外部表单填值并提交。改变页大小、排序或筛选后，展开「当前生效的查询参数」，对照重置搜索和整表重置。',
    snippets: exampleFiles('LinkedExample.tsx', linkedSource),
  },
  integration: {
    label: 'Ant Design × React Query',
    description:
      '先选团队再选成员，点「查询」后更新列表。也可以点行内「筛选此人」、展开详情或编辑姓名，观察各自的请求与缓存。',
    snippets: exampleFiles('IntegrationExample.tsx', integrationSource),
  },
  advanced: {
    label: '进阶配置',
    description:
      '从表格外控制排序和筛选，试用 ref、轮询、缓存和取消请求，或模拟失败查看自定义错误提示。',
    snippets: exampleFiles('AdvancedExample.tsx', advancedSource),
  },
};

export type Example = keyof typeof examples;
