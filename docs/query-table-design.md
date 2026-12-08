# QueryTable 设计方案

这份设计稿以 GitHub 上的 `v0.2.0` 为基线。外部表单联动、只读查询参数和整表重置已在仓库的 `0.3.0` 实现。[当前接入文档](../README.md)

QueryTable 面向使用 Ant Design 的后台列表。普通页面只需提供列配置、查询标识和请求函数。需要权限联动、特殊筛选区或自定义布局的页面，可以复用同一套查询行为。

## 接入方式

| 场景 | 使用方式 |
| --- | --- |
| 常见列表 | 设置 `queryKey`、`columns` 和 `request`。分页、排序、筛选和加载状态由 QueryTable 管理。 |
| 常见搜索字段 | 开启 `search`，在列上标记 `search: true`，按需配置文本框、数字输入框、下拉框和日期选择器。 |
| 自定义搜索表单 | 用 `search.fields` 放入 Ant Design 的 `Form.Item`。字段联动、校验、异步选项可以沿用 Ant Design Form 的能力。 |
| 页面按钮联动搜索 | 用 `search.form` 传入页面创建的表单实例。例如点击某行的「查看邀请记录」时，页面可以填入邀请人 ID，再调用 `form.submit()`，走与点击「查询」相同的校验和参数转换。 |
| 自定义工具栏或布局 | 用 `toolbar` 和 `renderLayout` 放置业务按钮、搜索区和表格。回调提供只读的 `params`，供导出当前结果或显示已应用条件。 |

## 搜索、筛选和分页

表单里正在编辑的值和已提交的查询条件各有用途。点击「查询」时先校验表单，再通过 `search.mapValues` 转换字段并从第一页加载。页面持有表单实例时，`form.submit()` 也走这条流程。自定义布局可直接调用 `search(filters)` 提交已经转换的参数。

| 操作 | 查询行为 |
| --- | --- |
| 提交搜索表单 | 更新表单条件并回到第一页，保留表头筛选和排序。 |
| 应用表头筛选 | 更新 `columnFilters` 并回到第一页，保留已提交的表单条件和排序。 |
| 改变排序 | 更新 `sort` 并回到第一页。多列排序按 Ant Design 的 `multiple` 优先级传给后端。 |
| 翻页或改变每页条数 | 翻页使用目标页，改变每页条数从第一页加载。 |
| 刷新 | 使用当前页和已提交的条件重新加载。 |

服务端排序列使用 `sorter: true` 或 `sorter: { multiple: 1 }`。服务端筛选列用 `filters` 提供可选项，筛选条件由 `request` 传给后端。表头筛选、排序图标和实际请求参数应一致。

## 重置规则

- 默认重置恢复表单初始值和初始查询条件，回到第一页。保留每页条数、排序和表头筛选。
- `resetTable()` 还会恢复初始每页条数、默认排序和默认列筛选。设置 `search.resetTable: true` 后，「重置」按钮和 `ref.reset()` 会执行同样的整表重置。默认状态从 Ant Design 的列配置和分页配置读取。
- 页面如果通过 `sortOrder`、`filteredValue` 或 `rowSelection.selectedRowKeys` 控制表格状态，这些值由页面负责更新。整表重置需要核对请求和表头显示是否一致，特别是页面控制排序或筛选的情况。

## 请求与业务适配

`request` 保持一个通用入口，接收 `{ current, pageSize, filters, sort, columnFilters }` 和 `AbortSignal`。分页接口返回当前页的 `{ rows, total }`，关闭分页后可返回完整数组。

接口字段名、排序编码、日期格式和后端响应结构由接入方在 `request` 或 `mapValues` 中适配。组件保留 `0` 和 `false` 等有效值。每种影响数据范围的外部条件都应纳入 `queryKey`，例如租户或视图 ID。

选中行继续使用 Ant Design 的 `rowSelection`。跨页批量操作由页面持有 `selectedRowKeys`，业务操作结束后可清空选中项并调用 `refresh()`。

## 外部表单与整表重置示例

传入 `form` 后，页面可以在业务操作里调用 `form.setFieldValue()` 填值，再调用 `form.submit()` 提交。

```tsx
const [form] = Form.useForm<{ inviterId: number }>();

<QueryTable<User, { inviterId: number }>
  queryKey={['users', tenantId]}
  columns={columns}
  request={requestUsers}
  search={{ form, resetTable: true }}
/>;
```

示例中的 `columns` 需配置 `search: true` 和 `searchField: 'inviterId'` 对应的搜索字段。复杂页面也可以通过 `search.fields` 提供这个字段。

## 实现验收

- 原有配置生成表单和自定义布局的调用可以继续运行。
- 页面通过外部表单填值并提交时，界面显示新值，成功校验后只提交转换过的查询条件。校验失败时保留已应用条件。
- 默认重置与整表重置各有测试，并核对请求参数、页码、表头状态和受控选中项。
- 更改搜索条件、列筛选、排序或分页时，旧响应不会覆盖当前查询。运行中隐藏已参与筛选的列时，后续请求应排除该列的筛选条件。
- Demo 展示按列配置搜索和外部按钮联动。README 说明了两种重置行为，并链接到完整示例。
