# Ant Design QueryTable

[`antd-query-table`](https://www.npmjs.com/package/antd-query-table) 是基于 Ant Design Table 和 TanStack Query 的 TypeScript 组件，适用于需要服务端分页、查询、排序和列筛选的后台列表。

- 通过一个 `request` 接入已有接口。分页接口返回 `{ rows, total }`，整表接口可以直接返回数组。
- 从列配置生成搜索表单，也可以用 Ant Design 的 `Form.Item` 定义字段或用 `renderLayout` 接入已有页面布局。
- 复用原生 `columns`、`rowSelection`、`scroll`、`locale` 等 Table 属性。
- 支持加载反馈、错误重试、请求取消和删除数据后的页码校正。

## 安装

组件以 ESM 发布，支持 React 18/19、Ant Design 6 和 TanStack Query 5（5.83.0 及以上）。如果项目已安装这些依赖，直接从 npm 安装组件。

```bash
npm install antd-query-table
```

如果 React 项目还没有安装 Ant Design 和 TanStack Query，可以一起安装。

```bash
npm install antd-query-table antd@^6 @tanstack/react-query@^5.83.0
```

<details>
<summary>从 GitHub Releases 或源码安装</summary>

也可以从 [GitHub Releases](https://github.com/wanliyunyan/antd-query-table/releases/latest) 下载 `.tgz` 安装包。本文的 API 和 Demo 随 `main` 分支更新。如需使用尚未发布的功能，请从源码打包。

从源码打包时，在本仓库根目录运行以下命令。

```bash
npm ci
npm pack
```

在 React 项目根目录运行以下命令，将路径替换为下载或生成的 `.tgz` 文件的实际路径。

```bash
npm install /path/to/package.tgz
```

</details>

## 快速接入

把下面的代码保存为 `UsersPage.tsx` 并渲染 `<UsersPage />`，即可用模拟数据查看列表和翻页。应用已有 `QueryClientProvider` 时，可以直接在现有 Provider 下渲染 `QueryTable`。

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QueryTable } from 'antd-query-table';

type User = { id: number; name: string; email: string };

const client = new QueryClient();
const users: User[] = [
  { id: 1, name: '林晓', email: 'lin@example.com' },
  { id: 2, name: '陈宁', email: 'chen@example.com' },
  { id: 3, name: '周敏', email: 'zhou@example.com' },
];

export default function UsersPage() {
  return (
    <QueryClientProvider client={client}>
      <QueryTable<User>
        queryKey={['users']}
        columns={[
          { title: '姓名', dataIndex: 'name' },
          { title: '邮箱', dataIndex: 'email' },
        ]}
        pagination={{ defaultPageSize: 2 }}
        request={async ({ current, pageSize }) => {
          const start = (current - 1) * pageSize;
          return { rows: users.slice(start, start + pageSize), total: users.length };
        }}
      />
    </QueryClientProvider>
  );
}
```

## 接入真实接口

将 `request` 换成实际的 API 调用。下面假设 `/api/users` 接受从 1 开始的 `page`、每页条数 `size`、关键词 `q` 和排序参数，并返回 `{ items, total }`。`total` 是筛选后所有匹配记录的数量。将 `signal` 传给 `fetch`，组件就能取消过时的请求。

```tsx
import { Form, Input } from 'antd';
import { QueryTable } from 'antd-query-table';
import type { QueryTableParams } from 'antd-query-table';

type User = { id: number; name: string; email: string };
type Filters = { keyword: string };

async function requestUsers(
  { current, pageSize, filters, sort }: QueryTableParams<Filters>,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({ page: String(current), size: String(pageSize) });
  if (filters.keyword) params.set('q', filters.keyword);
  if (sort[0]) {
    params.set('sort', sort[0].field);
    params.set('order', sort[0].order);
  }

  const response = await fetch('/api/users?' + params, { signal });
  if (!response.ok) throw new Error('用户列表加载失败');
  const { items, total }: { items: User[]; total: number } = await response.json();
  return { rows: items, total };
}

export default function UsersTable() {
  return (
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
          keyword: typeof keyword === 'string' ? keyword.trim() || undefined : undefined,
        }),
      }}
      request={requestUsers}
    />
  );
}
```

沿用快速接入里的 `QueryClientProvider`，在其中渲染 `<UsersTable />`。示例直接发送 Ant Design 的 `ascend` 或 `descend`，如果接口使用其他排序值，在 `requestUsers` 中转换。

## 从列配置生成搜索表单

沿用上一节真实接口示例里的 `User`、`Filters` 和 `requestUsers`。在表格上启用 `search`，再给需要出现在搜索表单里的列配置 `search: true`。

```tsx
<QueryTable<User, Filters>
  queryKey={['users']}
  request={requestUsers}
  search
  columns={[
    {
      title: '姓名',
      dataIndex: 'name',
      search: true,
      searchField: 'keyword',
      searchLabel: '关键词',
      searchProps: { allowClear: true },
    },
  ]}
/>
```

`searchType` 支持 `input`（默认）、`select`、`inputNumber` 和 `datepicker`。`searchProps` 传给对应的 Ant Design 控件，日期控件默认带时间选择。字段名依次取 `searchField`、`key`、`dataIndex`，可用 `searchLabel` 覆盖列标题。同一份列配置可同时描述表头和搜索表单。

需要转换日期或整理参数时，传入 `search={{ mapValues }}`。已有自定义表单的页面继续使用 `search.fields`，它优先于自动生成。

页面可以把 `Form.useForm()` 创建的表单实例传给 `search.form`。例如行内操作可以调用 `form.setFieldValue()` 和 `form.submit()`，走内置表单的校验、参数转换和查询流程。[完整示例](./demo/usage/IntegrationExample.tsx)

## 按浏览器时区显示时间

在需要转换的列上设置 `localTime: true`。

```tsx
{ title: '创建时间', dataIndex: 'createdAt', localTime: true }
```

带 `Z` 或时区偏移的 ISO 时间按指定时区解析。省略时区的日期时间按 UTC 解析。表格按浏览器的时区显示，格式为 `YYYY-MM-DD HH:mm:ss`。纯日期按原值显示。自定义 `render` 优先，查询参数的转换由 `search.mapValues` 处理。

## 在应用中配置 React Query

QueryTable 使用应用通过 `QueryClientProvider` 提供的 `QueryClient`。在应用初始化时，可以统一设置重试、缓存和自动刷新，也可以按查询键前缀配置某一组查询。

```ts
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

queryClient.setQueryDefaults(['users'], {
  refetchOnWindowFocus: 'always',
});
```

把这个实例传给 `QueryClientProvider`。使用 `queryKey={['users', tenantId]}` 的表格会继承 `['users']` 的设置，切回页面时按当前筛选、排序和页码重新查询。

配置优先级从低到高依次是 `defaultOptions.queries`、`setQueryDefaults`、表格的 `queryOptions`。单张表需要特殊设置时再传 `queryOptions`，例如用 `queryOptions={{ enabled: tenantId != null }}` 等待租户就绪后自动查询。 [React Query 配置文档](https://tanstack.com/query/latest/docs/framework/react/reference/classes/QueryClient#setquerydefaults)

React Query 按页码、每页条数、搜索条件、表头筛选和排序分别缓存结果。使用 React Query 默认配置时，返回仍有缓存的页会立即显示已有数据，并在后台重新请求。表格只在当前页没有数据且正在请求时显示加载动画。工具栏可以通过 `fetching` 显示后台更新状态。

`staleTime` 控制缓存数据被视为新鲜的时间，`gcTime` 控制未使用的缓存保留时间。Demo 的「最近一次请求」会显示实际请求次数。

## 常用配置

| 属性                     | 用法                                                                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `queryKey`               | 必填的缓存前缀。把账号、租户等影响接口结果的外部参数放进去，例如 `['users', tenantId]`。前缀变更会将表格重置到初始状态。                                                             |
| `request`                | 接收 `{ current, pageSize, filters, sort, columnFilters }` 和 `AbortSignal`。分页模式返回当前页的 `rows` 和全部匹配行的 `total`。                                                    |
| `search`                 | 用 `search` 启用按列生成，或传入 `fields` 定义内置表单。用 `initialValues` 设置表单初值，用 `mapValues` 将日期、选项等转为接口参数。未提供 `initialValues` 时使用 `initialFilters`。 |
| `initialFilters`         | 首次请求和表单重置时直接使用的接口条件。省略时，从表单初值读取，包括 `Form.Item` 的 `initialValue`，再应用 `search.mapValues`。                                                           |
| `pagination`             | 默认每页 10 行。可传 `{ defaultPageSize: 20, showSizeChanger: true }`，或用 `false` 显示完整结果。                                                                                   |
| `toolbar`                | 接受 React 节点或渲染函数。渲染函数可读取 `params`、`total`、`fetching`、`error`，并调用 `search`、`reset`、`resetTable`、`refresh`。                                                |
| `renderLayout`           | 自行安排 `searchForm`、`toolbar`、`errorView`、`table`，也可使用相同的工具栏上下文。                                                                                                 |
| `queryOptions`           | 支持 `enabled`、`retry`、缓存时长、轮询和自动重新请求等设置。组件继承 `QueryClient` 的查询默认值，这里的设置可以覆盖单张表的行为。                                             |
| `labels` / `renderError` | 自定义查询、重置、出错和重试文案，或替换错误提示。                                                                                                                                   |

- 搜索、列筛选、排序和更改每页条数会回到第一页。表单重置恢复初始搜索条件，列筛选和排序各自通过表头操作。
- `toolbar` 和 `renderLayout` 的 `params` 是只读的已生效查询参数。可在导出按钮里读取 `filters`、`sort` 和 `columnFilters`，表单正在编辑的值会在提交后更新到 `params`。
- 调用 `resetTable()` 会恢复搜索初值、列默认排序和筛选、每页条数，并返回第一页。设置 `search={{ resetTable: true }}` 可让内置重置按钮和 `reset()` 执行整表重置。Ant Design 未受控的选中行和展开行也会随表格重置。页面通过 `sortOrder`、`filteredValue`、`rowSelection.selectedRowKeys` 或 `expandedRowKeys` 控制的值仍由页面管理。
- 搜索条件用于构建缓存键，请使用可 JSON 序列化的值。组件原样保留 `0`、`false` 等值。
- 服务端排序用 `sorter: true`（多列可用 `sorter: { multiple: 1 }`）。请求中的排序字段优先使用列的 `key`，其次使用 `dataIndex`。列筛选用 `filters`，请求按列键接收选中的值。页面通过 `sortOrder` 或 `filteredValue` 更新受控列时，查询和缓存键会应用最新条件并回到第一页。
- 默认 `rowKey` 为 `id`。列表需要跨页选择时，使用受控 `rowSelection.selectedRowKeys` 和 `preserveSelectedRowKeys`。
- 设置了 `hidden: true` 的列及其子列会从表格和列筛选配置中移除。服务端列筛选使用列的 `filters` 提供选项，再由 `request` 处理 `columnFilters`。
- 提交搜索会用新条件整体替换当前的 `filters`。租户 ID 等每次请求都要带上的条件应由 `request` 显式传给接口，同时加入 `queryKey`，让各租户使用各自的缓存。
- 通过 `ref` 获取 `QueryTableHandle<Filters>`，可调用 `refresh()`、`search(filters)`、`reset()` 和 `resetTable()`。自定义搜索表单可直接调用 `search`。该方法提交查询条件，表单输入由调用方管理。

## 本地运行 Demo

本地开发需要 Node.js 22.22.2（22.x）、24.15.0（24.x）或更高的受支持版本。在本仓库根目录运行以下命令。

```bash
npm ci
npm run dev
```

Demo 提供最简接入、按列配置搜索、自定义字段、外部表单联动、Ant Design × React Query 和进阶配置六个示例。组合示例展示联动下拉选项、展开行加载详情，以及保存后刷新列表。进阶配置展示受控排序和筛选、`ref`、查询策略、取消请求和自定义错误提示。「最近一次请求」会显示传给表格 `request` 的参数。

右侧可以逐个复制示例组件、`shared.tsx` 和 `members.ts`。按[安装说明](#安装)在 TypeScript React 项目中安装组件，再运行 `npm install @ant-design/icons dayjs` 安装示例直接用到的依赖。将复制的三个文件放到同一目录，渲染示例组件的默认导出，即可使用模拟数据运行。[Demo 源码](https://github.com/wanliyunyan/antd-query-table/tree/main/demo/usage)

在「按列配置搜索」示例中，点击「模拟失败」会让下一次请求失败，随后可用「重试」恢复。在分页模式选中最后一页的全部成员并点「删除所选」，可以体验页码校正。演示使用模拟数据，重新加载页面即可恢复。

## 开发命令

```bash
npm run typecheck
npm test
npm run build
npm run build:demo
npm pack --dry-run
```

[MIT](./LICENSE)
