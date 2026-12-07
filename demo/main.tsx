import {
  CloseCircleOutlined,
  DeleteOutlined,
  ReloadOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Button,
  ConfigProvider,
  Empty,
  Flex,
  Popconfirm,
  Segmented,
  Tag,
  Tooltip,
} from 'antd';
import zhCN from 'antd/es/locale/zh_CN.js';
import dayjs from 'dayjs';
import { useRef, useState } from 'react';
import type { Key } from 'react';
import { createRoot } from 'react-dom/client';

import { QueryTable } from '../src/index.js';
import type { QueryTableColumn, QueryTableParams } from '../src/index.js';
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
type Filters = {
  keyword: string;
  active: boolean;
  memberId: number;
  joinedFrom: string;
};
type Mode = 'paged' | 'all';
const membersKey = ['demo', 'members'] as const;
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
const sampleMembers: Member[] = Array.from({ length: 48 }, (_, index) => ({
  id: index + 1,
  name: names[index % names.length],
  email: 'member' + (index + 1) + '@example.com',
  team: teams[index % teams.length],
  role: ['管理员', '编辑者', '观察者', '编辑者'][index % 4],
  active: index % 6 !== 4,
  joined: new Date(Date.UTC(2026, 10, 28 - index, 20, 30)).toISOString(),
}));

const columns: QueryTableColumn<Member>[] = [
  {
    title: '成员',
    dataIndex: 'name',
    search: true,
    searchField: 'keyword',
    searchLabel: '姓名或邮箱',
    searchProps: {
      allowClear: true,
      placeholder: '搜索成员',
      className: 'keyword',
    },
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
    title: '编号',
    dataIndex: 'id',
    width: 90,
    sorter: { multiple: 1 },
    search: true,
    searchType: 'inputNumber',
    searchField: 'memberId',
    searchLabel: '成员编号',
    searchProps: {
      min: 1,
      precision: 0,
      placeholder: '例如 17',
      className: 'member-id',
    },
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
    search: true,
    searchType: 'select',
    searchProps: {
      allowClear: true,
      placeholder: '全部状态',
      className: 'status',
      options: [
        { label: '已启用', value: 'enabled' },
        { label: '已停用', value: 'disabled' },
      ],
    },
    width: 115,
    render: (active: boolean) => (
      <Tag color={active ? 'success' : 'default'}>
        {active ? '已启用' : '已停用'}
      </Tag>
    ),
  },
  {
    title: '加入时间（本地）',
    dataIndex: 'joined',
    width: 175,
    localTime: true,
    sorter: { multiple: 2 },
    search: true,
    searchType: 'datepicker',
    searchField: 'joinedFrom',
    searchLabel: '加入日期起点',
    searchProps: {
      showTime: false,
      format: 'YYYY-MM-DD',
      placeholder: '选择日期',
    },
  },
  { title: '加入时间（UTC）', dataIndex: 'joined', key: 'joinedUtc', width: 225 },
];

function queryMembers(
  members: readonly Member[],
  {
    current,
    pageSize,
    filters,
    sort,
    columnFilters,
  }: QueryTableParams<Filters>,
  mode: Mode,
) {
  const keyword = filters.keyword?.toLowerCase() ?? '';
  const filtered = members.filter(
    (member) =>
      [member.name, member.email].some((value) =>
        value.toLowerCase().includes(keyword),
      ) &&
      (filters.active === undefined || filters.active === member.active) &&
      (filters.memberId === undefined || filters.memberId === member.id) &&
      (filters.joinedFrom === undefined ||
        filters.joinedFrom <= member.joined) &&
      (!columnFilters.team?.length || columnFilters.team.includes(member.team)),
  );
  if (sort.length) {
    filtered.sort((a, b) => {
      for (const { field, order } of sort) {
        const difference =
          field === 'joined' ? a.joined.localeCompare(b.joined) : a.id - b.id;
        if (difference) return order === 'ascend' ? difference : -difference;
      }
      return 0;
    });
  }
  return mode === 'all'
    ? filtered
    : {
        rows: filtered.slice((current - 1) * pageSize, current * pageSize),
        total: filtered.length,
      };
}

function waitForResponse(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, 350);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
  });
}

const client = new QueryClient();

function Demo() {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>('paged');
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [lastRequest, setLastRequest] = useState<QueryTableParams<Filters>>();
  const members = useRef(sampleMembers);
  const failNextRequest = useRef(false);

  async function requestMembers(
    params: QueryTableParams<Filters>,
    signal: AbortSignal,
  ) {
    setLastRequest(params);
    const fail = failNextRequest.current;
    failNextRequest.current = false;
    await waitForResponse(signal);
    if (fail) throw new Error('模拟请求失败');
    return queryMembers(members.current, params, mode);
  }

  async function removeSelectedMembers() {
    const keys = new Set(selectedRowKeys);
    members.current = members.current.filter(({ id }) => !keys.has(id));
    setSelectedRowKeys([]);
    await queryClient.invalidateQueries({ queryKey: membersKey });
  }

  return (
    <main className="page">
      <header className="header">
        <span className="product">Ant Design QueryTable</span>
        <a href="https://github.com/wanliyunyan/antd-query-table">GitHub</a>
      </header>
      <div className="introduction">
        <h1>成员目录</h1>
        <p>使用模拟数据体验搜索、分页和批量操作。</p>
      </div>
      <div className="mode-bar">
        <Segmented<Mode>
          aria-label="数据加载方式"
          value={mode}
          onChange={setMode}
          options={[
            { label: '服务端分页', value: 'paged' },
            { label: '整表加载', value: 'all' },
          ]}
        />
      </div>
      <QueryTable<Member, Filters>
        queryKey={[...membersKey, mode]}
        request={requestMembers}
        columns={columns}
        pagination={
          mode === 'paged'
            ? {
                defaultPageSize: 8,
                showSizeChanger: true,
                pageSizeOptions: [8, 16, 24],
              }
            : false
        }
        labels={{ error: '模拟请求失败，请重试' }}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="没有符合条件的成员"
            />
          ),
        }}
        rowSelection={{
          selectedRowKeys,
          onChange: setSelectedRowKeys,
          preserveSelectedRowKeys: true,
        }}
        search={{
          mapValues: ({ keyword, active, memberId, joinedFrom }) => ({
            keyword:
              typeof keyword === 'string'
                ? keyword.trim() || undefined
                : undefined,
            active:
              typeof active === 'string' ? active === 'enabled' : undefined,
            memberId: typeof memberId === 'number' ? memberId : undefined,
            joinedFrom: dayjs.isDayjs(joinedFrom)
              ? joinedFrom.startOf('day').toISOString()
              : undefined,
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
                <>
                  <Popconfirm
                    title={`删除已选的 ${selectedRowKeys.length} 位成员？`}
                    description="删除仅作用于当前演示，重新加载页面可恢复数据。"
                    okText="确认删除"
                    cancelText="取消"
                    okButtonProps={{
                      danger: true,
                      icon: <DeleteOutlined aria-hidden />,
                    }}
                    cancelButtonProps={{
                      icon: <CloseCircleOutlined aria-hidden />,
                    }}
                    onConfirm={removeSelectedMembers}
                  >
                    <Button danger icon={<DeleteOutlined aria-hidden />}>
                      删除所选
                    </Button>
                  </Popconfirm>
                  <Button
                    icon={<CloseCircleOutlined aria-hidden />}
                    onClick={() => setSelectedRowKeys([])}
                  >
                    清除选择
                  </Button>
                </>
              )}
              <Button
                icon={<WarningOutlined aria-hidden />}
                disabled={fetching}
                onClick={() => {
                  failNextRequest.current = true;
                  void refresh();
                }}
              >
                模拟失败
              </Button>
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
              {lastRequest && (
                <details className="request-details">
                  <summary>最近一次请求</summary>
                  <pre>{JSON.stringify(lastRequest, null, 2)}</pre>
                </details>
              )}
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
