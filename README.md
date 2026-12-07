# Ant Design QueryTable

一个基于 Ant Design Table 和 TanStack Query 的 TypeScript 组件，适用于需要服务端分页、查询、排序和列筛选的后台列表。

- 通过一个 `request` 接入已有接口。分页接口返回 `{ rows, total }`，整表接口可以直接返回数组。
- 使用 Ant Design 的 `Form.Item` 定义搜索字段，或用 `renderLayout` 接入已有页面布局。
- 复用原生 `columns`、`rowSelection`、`scroll`、`locale` 等 Table 属性。
- 支持加载反馈、错误重试、请求取消和删除数据后的页码校正。

## 本地运行

需要 Node.js 22.12+，组件以 ESM 发布，面向 React 18/19、Ant Design 6 和 TanStack Query 5.83+。

```bash
npm ci
npm run dev
```

可从 [GitHub Release](https://github.com/wanliyunyan/antd-query-table/releases/latest) 下载 `.tgz` 安装包，也可从这个仓库构建。

```bash
npm pack
npm install /path/to/antd-query-table-0.1.0.tgz
```

## 快速接入

应用已有 `QueryClientProvider` 时可以直接复用。在实际项目中，`request` 可以调用现有的 API 客户端。

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Form, Input } from 'antd';
import { QueryTable } from 'antd-query-table';

type User = { id: number; name: string; email: string };
type Filters = { keyword: string };

const client = new QueryClient();

export function UsersPage() {
  return (
    <QueryClientProvider client={client}>
      <QueryTable<User, Filters>
        queryKey={['users']}
        columns={[
          { title: '姓名', dataIndex: 'name', sorter: true },
          { title: '邮箱', dataIndex: 'email' },
        ]}
        search={{
          fields: (
            <Form.Item name="keyword" label="关键词">
              <Input allowClear />
            </Form.Item>
          ),
          mapValues: ({ keyword }) => ({
            keyword:
              typeof keyword === 'string'
                ? keyword.trim() || undefined
                : undefined,
          }),
        }}
        request={async ({ current, pageSize, filters, sort }, signal) => {
          const params = new URLSearchParams({
            page: String(current),
            size: String(pageSize),
          });
          if (filters.keyword) params.set('q', filters.keyword);
          if (sort[0]) {
            params.set('sort', sort[0].field);
            params.set('order', sort[0].order);
          }
          const response = await fetch('/api/users?' + params, { signal });
          if (!response.ok) throw new Error('用户列表加载失败');
          const { items, total }: { items: User[]; total: number } =
            await response.json();
          return { rows: items, total };
        }}
      />
    </QueryClientProvider>
  );
}
```

## 常用配置

| 属性                     | 用法                                                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `queryKey`               | 必填的缓存前缀。把账号、租户等影响接口结果的外部参数放进去，例如 `['users', tenantId]`。前缀变更会将表格重置到初始状态。                                   |
| `request`                | 接收 `{ current, pageSize, filters, sort, columnFilters }` 和 `AbortSignal`。分页模式返回当前页的 `rows` 和全部匹配行的 `total`。                          |
| `search`                 | 传入 `fields` 以显示内置表单。用 `initialValues` 设置表单初值，用 `mapValues` 将日期、选项等转为接口参数。未提供 `initialValues` 时使用 `initialFilters`。 |
| `initialFilters`         | 首次请求和表单重置时使用的搜索条件。省略时，从表单的初值及其映射得到。                                                                                     |
| `pagination`             | 默认每页 10 行。可传 `{ defaultPageSize: 20, showSizeChanger: true }`，或用 `false` 显示完整结果。                                                         |
| `toolbar`                | 接受 React 节点或渲染函数。渲染函数可读取 `total`、`fetching`、`error`，并调用 `search`、`reset`、`refresh`。                                              |
| `renderLayout`           | 自行安排 `searchForm`、`toolbar`、`errorView`、`table`，也可使用相同的工具栏上下文。                                                                       |
| `queryOptions`           | 支持 `enabled`、`retry`、缓存时长、轮询和自动重新请求等设置。默认关闭自动重试和窗口聚焦刷新。                                                              |
| `labels` / `renderError` | 自定义查询、重置、出错和重试文案，或替换错误提示。                                                                                                         |

- 搜索、列筛选、排序和更改每页条数会回到第一页。表单重置恢复初始搜索条件，列筛选和排序各自通过表头操作。
- 搜索条件用于构建缓存键，请使用可 JSON 序列化的值。组件原样保留 `0`、`false` 等值。
- 服务端排序用 `sorter: true`（多列可用 `sorter: { multiple: 1 }`）。请求中的排序字段优先使用列的 `key`，其次使用 `dataIndex`。列筛选用 `filters`，请求按列键接收选中的值。组件读取列的初始排序和筛选设置，随后通过表头交互更新服务端查询状态。需要从外部设置新的初始排序或列筛选时，可更新 `queryKey` 使表格重新初始化。
- 默认 `rowKey` 为 `id`。列表需要跨页选择时，使用受控 `rowSelection.selectedRowKeys` 和 `preserveSelectedRowKeys`。
- 通过 `ref` 获取 `QueryTableHandle<Filters>`，可调用 `refresh()`、`search(filters)` 和 `reset()`。自定义搜索表单可直接调用 `search`。该方法提交查询条件，表单输入由调用方管理。

## 从旧版迁移

| 旧写法                               | 新写法                                                                |
| ------------------------------------ | --------------------------------------------------------------------- |
| `tableKey="users"`                   | `queryKey={['users']}`                                                |
| `queryService`、`field`              | 在 `request` 中取 `data.records` 或自定义字段，转为 `{ rows, total }` |
| `current`、`pageSize` 和筛选条件平铺 | 在 `request` 中用 `{ current, pageSize, ...filters }` 适配旧接口      |
| `orderByField`、`orderBy`            | 读取 `sort[0]`，在 `request` 中转换字段和排序方向                     |
| `page={false}`                       | `pagination={false}`                                                  |
| `rowSelect`、清除和读取选中项        | 原生 `rowSelection`，通过 `selectedRowKeys` 和 `onChange` 管理        |
| `showSearch`、列配置生成表单         | 用 `search.fields` 定义表单，或在 `renderLayout` 内复用原表单         |
| `localTime`                          | 在 `columns.render` 中使用项目自己的时间格式化函数                    |
| `useQueryProps`                      | `queryOptions`                                                        |

```tsx
request={async ({ current, pageSize, filters, sort }, signal) => {
  const order = sort[0];
  const { data } = await queryService({
    ...filters,
    current,
    pageSize,
    ...(order && {
      orderByField: order.field,
      orderBy: order.order === 'ascend' ? 0 : 1,
    }),
  }, signal);
  return { rows: data.records, total: data.total };
}}
```

## 开发命令

```bash
npm run typecheck
npm test
npm run build
npm run build:demo
npm pack --dry-run
```

[MIT](./LICENSE)
