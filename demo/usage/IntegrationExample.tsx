import { CloseCircleOutlined, EditOutlined, FilterOutlined, SaveOutlined } from '@ant-design/icons';
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Alert, Button, Descriptions, Flex, Form, Input, Modal, Select, Spin } from 'antd';
import { useRef, useState } from 'react';

import { QueryTable } from '../../src/index.js';
import type { QueryTableParams } from '../../src/index.js';
import { queryMembers, sampleMembers, teams, waitForResponse } from './members.js';
import type { Member } from './members.js';
import { RefreshToolbar } from './shared.js';

type SearchValues = { team?: string; memberId?: number };
type RequestObserver = (params: QueryTableParams<SearchValues>) => void;
type ReadMembers = () => readonly Member[];

const listKey = ['integration', 'members'] as const;
const optionsKey = ['integration', 'member-options'] as const;
const detailKey = ['integration', 'member-detail'] as const;

function MemberSelect({ readMembers }: { readMembers: ReadMembers }) {
  const team = Form.useWatch('team');
  const options = useQuery({
    queryKey: [...optionsKey, team],
    enabled: Boolean(team),
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      await waitForResponse(signal);
      return readMembers()
        .filter((member) => member.team === team)
        .map(({ id, name }) => ({ label: name + ' · ' + id, value: id }));
    },
  });

  return (
    <Form.Item name="memberId" label="成员">
      <Select
        allowClear
        disabled={!team}
        loading={options.isFetching}
        options={options.data ?? []}
        placeholder="选择成员"
        style={{ width: 168 }}
      />
    </Form.Item>
  );
}

function MemberDetails({ id, readMembers }: { id: number; readMembers: ReadMembers }) {
  const detail = useQuery({
    queryKey: [...detailKey, id],
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      await waitForResponse(signal);
      const member = readMembers().find((item) => item.id === id);
      if (!member) throw new Error('成员不存在');
      return member;
    },
  });

  if (detail.isPending) return <Spin size="small" description="加载详情" />;
  if (detail.isError) return <Alert type="error" title={detail.error.message} />;
  return (
    <Descriptions
      size="small"
      column={{ xs: 1, sm: 2 }}
      items={[
        { key: 'name', label: '姓名', children: detail.data.name },
        { key: 'email', label: '邮箱', children: detail.data.email },
        { key: 'team', label: '团队', children: detail.data.team },
        { key: 'role', label: '角色', children: detail.data.role },
      ]}
    />
  );
}

function IntegrationTable({ onRequest }: { onRequest?: RequestObserver }) {
  const queryClient = useQueryClient();
  const members = useRef(sampleMembers);
  const [searchForm] = Form.useForm<SearchValues>();
  const [editing, setEditing] = useState<Member>();
  const readMembers = () => members.current;

  const save = useMutation({
    mutationFn: async ({ id, name }: { id: number; name: string }) => {
      await waitForResponse();
      members.current = members.current.map((member) =>
        member.id === id ? { ...member, name } : member,
      );
    },
    onSuccess: async (_, { id }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: listKey }),
        queryClient.invalidateQueries({ queryKey: optionsKey }),
        queryClient.invalidateQueries({ queryKey: [...detailKey, id] }),
      ]);
      setEditing(undefined);
    },
  });

  function findMember(member: Member) {
    searchForm.setFieldsValue({ team: member.team, memberId: member.id });
    searchForm.submit();
  }

  async function request(params: QueryTableParams<SearchValues>, signal: AbortSignal) {
    onRequest?.(params);
    await waitForResponse(signal);
    const { team } = params.filters;
    const matching = team ? readMembers().filter((member) => member.team === team) : readMembers();
    return queryMembers(matching, params, 'paged');
  }

  return (
    <>
      <QueryTable<Member, SearchValues>
        queryKey={listKey}
        request={request}
        pagination={{ defaultPageSize: 8 }}
        columns={[
          { title: '编号', dataIndex: 'id', sorter: true },
          { title: '姓名', dataIndex: 'name' },
          { title: '团队', dataIndex: 'team' },
          {
            title: '操作',
            key: 'actions',
            render: (_, member) => (
              <Flex gap="small" wrap>
                <Button type="link" icon={<FilterOutlined aria-hidden />} onClick={() => findMember(member)}>
                  筛选此人
                </Button>
                <Button
                  type="link"
                  icon={<EditOutlined aria-hidden />}
                  onClick={() => {
                    save.reset();
                    setEditing(member);
                  }}
                >
                  编辑
                </Button>
              </Flex>
            ),
          },
        ]}
        search={{
          form: searchForm,
          fields: (
            <>
              <Form.Item name="team" label="团队">
                <Select
                  allowClear
                  options={teams.map((team) => ({ label: team, value: team }))}
                  onChange={() => searchForm.setFieldValue('memberId', undefined)}
                  placeholder="选择团队"
                  style={{ width: 168 }}
                />
              </Form.Item>
              <MemberSelect readMembers={readMembers} />
            </>
          ),
        }}
        expandable={{
          expandedRowRender: (member, _index, _indent, expanded) =>
            expanded ? (
              // Keep the detail layout out of the table's max-content width calculation.
              <div style={{ contain: 'inline-size' }}>
                <MemberDetails id={member.id} readMembers={readMembers} />
              </div>
            ) : null,
        }}
        toolbar={(context) => <RefreshToolbar {...context} />}
        renderLayout={({ searchForm, toolbar, errorView, table }) => (
          <>
            <section className="panel filter-panel" aria-label="筛选成员">{searchForm}</section>
            <section className="panel table-panel" aria-label="成员列表">
              <div className="toolbar">{toolbar}</div>
              {errorView}
              {table}
            </section>
          </>
        )}
      />
      {editing && (
        <Modal
          open
          title={'编辑成员 · ' + editing.id}
          confirmLoading={save.isPending}
          onCancel={() => {
            if (!save.isPending) setEditing(undefined);
          }}
          okText="保存"
          cancelText="取消"
          cancelButtonProps={{ icon: <CloseCircleOutlined aria-hidden /> }}
          okButtonProps={{
            htmlType: 'submit',
            form: 'integration-edit-member',
            icon: <SaveOutlined aria-hidden />,
          }}
        >
          {save.error && <Alert type="error" title={save.error.message} />}
          <Form<{ name: string }>
            name="integration-edit-member"
            layout="vertical"
            disabled={save.isPending}
            initialValues={{ name: editing.name }}
            onFinish={({ name }) => save.mutate({ id: editing.id, name: name.trim() })}
          >
            <Form.Item name="name" label="姓名" rules={[{ required: true, whitespace: true }]}>
              <Input />
            </Form.Item>
          </Form>
        </Modal>
      )}
    </>
  );
}

export default function IntegrationExample({ onRequest }: { onRequest?: RequestObserver }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: { retry: 1, refetchOnWindowFocus: true },
    },
  }));

  return (
    <QueryClientProvider client={client}>
      <IntegrationTable onRequest={onRequest} />
    </QueryClientProvider>
  );
}
