import { FilterOutlined, UndoOutlined } from '@ant-design/icons';
import { Button, Flex, Form, InputNumber } from 'antd';

import { QueryTable } from '../../src/index.js';
import { teams } from './members.js';
import type { Filters, Member } from './members.js';
import { MembersProvider, RefreshToolbar, requestMembers } from './shared.js';

export default function LinkedExample() {
  const [form] = Form.useForm<{ memberId?: number }>();

  function findMember(memberId: number) {
    form.setFieldValue('memberId', memberId);
    form.submit();
  }

  return (
    <MembersProvider>
      <QueryTable<Member, Filters>
        queryKey={['members', 'linked']}
        request={requestMembers}
        queryOptions={{ refetchOnWindowFocus: 'always' }}
        columns={[
          { title: '成员', dataIndex: 'name' },
          { title: '编号', dataIndex: 'id', sorter: true },
          {
            title: '团队',
            dataIndex: 'team',
            filters: teams.map((team) => ({ text: team, value: team })),
          },
          {
            title: '操作',
            key: 'action',
            render: (_, member) => (
              <Button type="link" icon={<FilterOutlined aria-hidden />} onClick={() => findMember(member.id)}>
                筛选此人
              </Button>
            ),
          },
        ]}
        pagination={{ defaultPageSize: 8, showSizeChanger: true, pageSizeOptions: [8, 16, 24] }}
        labels={{ reset: '重置搜索' }}
        search={{
          form,
          fields: (
            <Form.Item
              name="memberId"
              label="成员编号"
              rules={[{ type: 'number', min: 1, message: '编号至少为 1' }]}
            >
              <InputNumber precision={0} />
            </Form.Item>
          ),
          mapValues: ({ memberId }) => ({
            memberId: typeof memberId === 'number' ? memberId : undefined,
          }),
        }}
        toolbar={(context) => (
          <>
            <RefreshToolbar {...context} />
            <span>第 {context.params.current} 页 · 每页 {context.params.pageSize} 条</span>
          </>
        )}
        renderLayout={({ searchForm, toolbar, table, errorView, params, resetTable }) => (
          <>
            <Flex align="end" gap="0 8px" wrap>
              {searchForm}
              <Form.Item>
                <Flex gap="small" wrap>
                  <Button icon={<FilterOutlined aria-hidden />} onClick={() => findMember(17)}>
                    查找成员 17
                  </Button>
                  <Button icon={<UndoOutlined aria-hidden />} onClick={resetTable}>
                    整表重置
                  </Button>
                </Flex>
              </Form.Item>
            </Flex>
            {toolbar}
            {errorView}
            {table}
            <details>
              <summary>当前生效的查询参数</summary>
              <pre>{JSON.stringify(params, null, 2)}</pre>
            </details>
          </>
        )}
      />
    </MembersProvider>
  );
}
