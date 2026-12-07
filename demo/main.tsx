import { CloseCircleOutlined, ReloadOutlined } from '@ant-design/icons';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Button,
  ConfigProvider,
  Flex,
  Form,
  Input,
  Select,
  Tag,
  Tooltip,
} from 'antd';
import type { TableProps } from 'antd';
import zhCN from 'antd/es/locale/zh_CN.js';
import { useState } from 'react';
import type { Key } from 'react';
import { createRoot } from 'react-dom/client';

import { QueryTable } from '../src/index.js';
import type { QueryTableParams } from '../src/index.js';
import './style.css';

type Member = {
  id: number;
  name: string;
  email: string;
  team: string;
  role: string;
  active: boolean;
  joined: string;
};
type Filters = { keyword: string; active: boolean };
const names = [
  '林晓',
  '陈子墨',
  '许安然',
  '周至远',
  '沈语宁',
  '顾清和',
  '宋嘉禾',
  '叶初夏',
  '江明轩',
  '唐依白',
  '程思齐',
  '罗星垂',
  '方沐阳',
  '梁闻溪',
  '何景行',
  '苏知雨',
];
const teams = ['产品设计', '平台工程', '客户成功', '数据分析'];
const members: Member[] = Array.from({ length: 48 }, (_, index) => ({
  id: index + 1,
  name: names[index % names.length],
  email: 'member' + (index + 1) + '@example.com',
  team: teams[index % teams.length],
  role: ['管理员', '编辑者', '观察者', '编辑者'][index % 4],
  active: index % 6 !== 4,
  joined: new Date(Date.UTC(2026, 10, 28 - index)).toISOString().slice(0, 10),
}));

const columns: TableProps<Member>['columns'] = [
  {
    title: '成员',
    dataIndex: 'name',
    width: 220,
    render: (name, member) => (
      <Flex gap="small" align="center">
        <span className="avatar" aria-hidden="true">
          {name.slice(0, 1)}
        </span>
        <span>
          <strong className="member-name">{name}</strong>
          <span className="member-email">{member.email}</span>
        </span>
      </Flex>
    ),
  },
  {
    title: '团队',
    dataIndex: 'team',
    width: 130,
    filters: teams.map((team) => ({ text: team, value: team })),
  },
  { title: '角色', dataIndex: 'role', width: 125 },
  {
    title: '状态',
    dataIndex: 'active',
    width: 115,
    render: (active: boolean) => (
      <Tag color={active ? 'success' : 'default'}>
        {active ? '已启用' : '已停用'}
      </Tag>
    ),
  },
  { title: '加入日期', dataIndex: 'joined', width: 135, sorter: true },
];

async function requestMembers(
  {
    current,
    pageSize,
    filters,
    sort,
    columnFilters,
  }: QueryTableParams<Filters>,
  signal: AbortSignal,
) {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, 240);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
  });
  const keyword = filters.keyword?.toLowerCase() ?? '';
  const filtered = members.filter(
    (member) =>
      [member.name, member.email].some((value) =>
        value.toLowerCase().includes(keyword),
      ) &&
      (filters.active === undefined || filters.active === member.active) &&
      (!columnFilters.team?.length || columnFilters.team.includes(member.team)),
  );
  const dateSort = sort.find(({ field }) => field === 'joined');
  if (dateSort) {
    filtered.sort((a, b) =>
      dateSort.order === 'ascend'
        ? a.joined.localeCompare(b.joined)
        : b.joined.localeCompare(a.joined),
    );
  }
  return {
    rows: filtered.slice((current - 1) * pageSize, current * pageSize),
    total: filtered.length,
  };
}

const client = new QueryClient();

function Demo() {
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  return (
    <main className="page">
      <header className="header">
        <span className="product">Ant Design QueryTable</span>
        <a href="https://github.com/wanliyunyan/antd-query-table">GitHub</a>
      </header>
      <div className="introduction">
        <h1>成员目录</h1>
        <p>按姓名、邮箱、状态或团队查找成员。</p>
      </div>
      <QueryTable<Member, Filters>
        queryKey={['demo', 'members']}
        request={requestMembers}
        columns={columns}
        pagination={{
          defaultPageSize: 8,
          showSizeChanger: true,
          pageSizeOptions: [8, 16, 24],
        }}
        rowSelection={{
          selectedRowKeys,
          onChange: setSelectedRowKeys,
          preserveSelectedRowKeys: true,
        }}
        search={{
          fields: (
            <>
              <Form.Item name="keyword" label="姓名或邮箱">
                <Input allowClear placeholder="搜索成员" className="keyword" />
              </Form.Item>
              <Form.Item name="active" label="状态">
                <Select
                  allowClear
                  placeholder="全部状态"
                  className="status"
                  options={[
                    { label: '已启用', value: true },
                    { label: '已停用', value: false },
                  ]}
                />
              </Form.Item>
            </>
          ),
          mapValues: (values) => ({
            keyword:
              typeof values.keyword === 'string'
                ? values.keyword.trim() || undefined
                : undefined,
            active:
              typeof values.active === 'boolean' ? values.active : undefined,
          }),
        }}
        toolbar={({ fetching, refresh, total }) => (
          <Flex
            justify="space-between"
            align="center"
            gap="small"
            wrap
            className="toolbar"
          >
            <Flex align="baseline" gap="small" wrap>
              <h2>成员列表</h2>
              {total !== undefined && (
                <span className="result-count">共 {total} 人</span>
              )}
            </Flex>
            <Flex align="center" gap="small" wrap>
              {selectedRowKeys.length > 0 && (
                <span className="result-count">
                  已选 {selectedRowKeys.length} 项
                </span>
              )}
              {selectedRowKeys.length > 0 && (
                <Button
                  icon={<CloseCircleOutlined aria-hidden />}
                  onClick={() => setSelectedRowKeys([])}
                >
                  清除选择
                </Button>
              )}
              <Tooltip title="刷新">
                <Button
                  aria-label="刷新"
                  icon={<ReloadOutlined aria-hidden />}
                  loading={fetching}
                  onClick={refresh}
                />
              </Tooltip>
            </Flex>
          </Flex>
        )}
        renderLayout={({ searchForm, toolbar, errorView, table }) => (
          <>
            <section className="panel filter-panel" aria-label="筛选成员">
              {searchForm}
            </section>
            <section className="panel table-panel" aria-label="成员列表">
              {toolbar}
              {errorView}
              {table}
            </section>
          </>
        )}
      />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <ConfigProvider
    locale={zhCN}
    button={{ autoInsertSpace: false }}
    theme={{
      token: {
        colorPrimary: '#2454a6',
        borderRadius: 8,
        fontFamily:
          'Inter, system-ui, -apple-system, "PingFang SC", sans-serif',
      },
    }}
  >
    <QueryClientProvider client={client}>
      <Demo />
    </QueryClientProvider>
  </ConfigProvider>,
);
