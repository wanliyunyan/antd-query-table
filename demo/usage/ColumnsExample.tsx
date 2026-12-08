import { CloseCircleOutlined, DeleteOutlined, WarningOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Flex, Popconfirm, Segmented } from 'antd';
import dayjs from 'dayjs';
import { useRef, useState } from 'react';
import type { Key } from 'react';

import { QueryTable } from '../../src/index.js';
import type { QueryTableColumn, QueryTableParams } from '../../src/index.js';
import { queryMembers, sampleMembers, teams, waitForResponse } from './members.js';
import type { Filters, Member, Mode } from './members.js';
import { MembersProvider, RefreshToolbar } from './shared.js';

const membersKey = ['members', 'columns'] as const;
const columns: QueryTableColumn<Member>[] = [
  {
    title: '成员',
    dataIndex: 'name',
    search: true,
    searchField: 'keyword',
    searchLabel: '姓名或邮箱',
  },
  {
    title: '编号',
    dataIndex: 'id',
    sorter: { multiple: 1 },
    search: true,
    searchType: 'inputNumber',
    searchField: 'memberId',
  },
  {
    title: '团队',
    dataIndex: 'team',
    filters: teams.map((team) => ({ text: team, value: team })),
  },
  {
    title: '状态',
    dataIndex: 'active',
    search: true,
    searchType: 'select',
    searchProps: {
      allowClear: true,
      options: [
        { label: '已启用', value: 'enabled' },
        { label: '已停用', value: 'disabled' },
      ],
    },
    render: (active: boolean) => active ? '已启用' : '已停用',
  },
  {
    title: '加入时间（本地）',
    dataIndex: 'joined',
    localTime: true,
    sorter: { multiple: 2 },
    search: true,
    searchType: 'datepicker',
    searchField: 'joinedFrom',
    searchProps: { showTime: false, format: 'YYYY-MM-DD' },
  },
];

function MembersTable() {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>('paged');
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const members = useRef(sampleMembers);
  const failNextRequest = useRef(false);

  async function request(params: QueryTableParams<Filters>, signal: AbortSignal) {
    const fail = failNextRequest.current;
    failNextRequest.current = false;
    await waitForResponse(signal);
    if (fail) throw new Error('模拟请求失败');
    return queryMembers(members.current, params, mode);
  }

  async function removeSelected() {
    const selected = new Set(selectedRowKeys);
    members.current = members.current.filter(({ id }) => !selected.has(id));
    setSelectedRowKeys([]);
    await queryClient.invalidateQueries({ queryKey: membersKey });
  }

  return (
    <>
      <Segmented<Mode>
        aria-label="数据加载方式"
        value={mode}
        onChange={setMode}
        options={[
          { label: '服务端分页', value: 'paged' },
          { label: '整表加载', value: 'all' },
        ]}
      />
      <QueryTable<Member, Filters>
        queryKey={[...membersKey, mode]}
        request={request}
        columns={columns}
        queryOptions={{ refetchOnWindowFocus: 'always' }}
        pagination={
          mode === 'paged'
            ? { defaultPageSize: 8, pageSizeOptions: [8, 16, 24], showSizeChanger: true }
            : false
        }
        rowSelection={{
          selectedRowKeys,
          onChange: setSelectedRowKeys,
          preserveSelectedRowKeys: true,
        }}
        labels={{ error: '模拟请求失败，请重试' }}
        locale={{ emptyText: '没有符合条件的成员' }}
        search={{
          mapValues: ({ keyword, memberId, active, joinedFrom }) => ({
            keyword: typeof keyword === 'string' ? keyword.trim() || undefined : undefined,
            memberId: typeof memberId === 'number' ? memberId : undefined,
            active: typeof active === 'string' ? active === 'enabled' : undefined,
            joinedFrom: dayjs.isDayjs(joinedFrom) ? joinedFrom.startOf('day').toISOString() : undefined,
          }),
        }}
        toolbar={(context) => (
          <Flex align="center" gap="small" wrap>
            <RefreshToolbar {...context} />
            <Button
              icon={<WarningOutlined aria-hidden />}
              disabled={context.fetching}
              onClick={() => {
                failNextRequest.current = true;
                void context.refresh();
              }}
            >
              模拟失败
            </Button>
            {selectedRowKeys.length > 0 && (
              <>
                <span>已选 {selectedRowKeys.length} 项</span>
                <Popconfirm
                  title="删除所选成员？"
                  onConfirm={removeSelected}
                  okText="确认删除"
                  cancelText="取消"
                  okButtonProps={{ icon: <DeleteOutlined aria-hidden /> }}
                  cancelButtonProps={{ icon: <CloseCircleOutlined aria-hidden /> }}
                >
                  <Button danger icon={<DeleteOutlined aria-hidden />}>删除所选</Button>
                </Popconfirm>
                <Button icon={<CloseCircleOutlined aria-hidden />} onClick={() => setSelectedRowKeys([])}>
                  清除选择
                </Button>
              </>
            )}
          </Flex>
        )}
      />
    </>
  );
}

export default function ColumnsExample() {
  return <MembersProvider><MembersTable /></MembersProvider>;
}
