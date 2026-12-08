import { Form, Input } from 'antd';

import { QueryTable } from '../../src/index.js';
import type { Filters, Member } from './members.js';
import { MembersProvider, RefreshToolbar, requestMembers } from './shared.js';

export default function FieldsExample() {
  return (
    <MembersProvider>
      <QueryTable<Member, Filters>
        queryKey={['members', 'fields']}
        columns={[
          { title: '成员', dataIndex: 'name' },
          { title: '邮箱', dataIndex: 'email' },
          { title: '团队', dataIndex: 'team' },
        ]}
        request={requestMembers}
        search={{
          fields: (
            <Form.Item
              name="keyword"
              label="姓名或邮箱"
              rules={[{ min: 2, message: '至少输入两个字符' }]}
            >
              <Input allowClear placeholder="例如 林晓" />
            </Form.Item>
          ),
          initialValues: { keyword: '林晓' },
          mapValues: ({ keyword }) => ({
            keyword: typeof keyword === 'string' ? keyword.trim() || undefined : undefined,
          }),
        }}
        queryOptions={{ refetchOnWindowFocus: 'always' }}
        toolbar={(context) => <RefreshToolbar {...context} />}
      />
    </MembersProvider>
  );
}
