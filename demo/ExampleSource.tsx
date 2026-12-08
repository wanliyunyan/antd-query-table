import { CheckOutlined, CopyOutlined } from '@ant-design/icons';
import { Button, Tabs } from 'antd';
import { useState } from 'react';

type ExampleSourceProps = {
  snippets: Record<string, string>;
  request: { params: object; count: number } | undefined;
  response?: { raw: object; mapped: object };
};

export function ExampleSource({
  snippets,
  request,
  response,
}: ExampleSourceProps) {
  const [selected, setSelected] = useState(Object.keys(snippets)[0]);
  const [copyStatus, setCopyStatus] = useState<{
    code: string;
    copied: boolean;
  }>();
  const snippet = snippets[selected];
  const currentCopy = copyStatus?.code === snippet ? copyStatus : undefined;

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopyStatus({ code: snippet, copied: true });
    } catch {
      setCopyStatus({ code: snippet, copied: false });
    }
  }

  return (
    <aside className="example-reference" aria-label="示例代码与请求参数">
      <section className="source-panel">
        <header className="source-header">
          <h2>接入代码</h2>
          <Button
            type="text"
            icon={
              currentCopy?.copied ? (
                <CheckOutlined aria-hidden />
              ) : (
                <CopyOutlined aria-hidden />
              )
            }
            onClick={copyCode}
          >
            {currentCopy?.copied ? '已复制' : '复制'}
          </Button>
        </header>
        <p className="source-instructions">
          将三个源码文件保存到同一目录，渲染示例组件的默认导出即可运行。
        </p>
        <Tabs
          activeKey={selected}
          onChange={(key) => {
            setSelected(key);
            setCopyStatus(undefined);
          }}
          items={Object.entries(snippets).map(([label, code]) => ({
            key: label,
            label,
            children: (
              <pre tabIndex={0}>
                <code>{code}</code>
              </pre>
            ),
          }))}
        />
        {currentCopy?.copied === false && (
          <p role="status">复制失败，可以选中代码手动复制。</p>
        )}
      </section>
      {response && (
        <>
          <section className="request-panel" aria-label="接口原始响应">
            <h2>接口原始响应</h2>
            <pre tabIndex={0}>{JSON.stringify(response.raw, null, 2)}</pre>
          </section>
          <section className="request-panel" aria-label="传给表格的数据">
            <h2>传给表格的数据</h2>
            <pre tabIndex={0}>{JSON.stringify(response.mapped, null, 2)}</pre>
          </section>
        </>
      )}
      <section className="request-panel" aria-label="最近一次请求">
        <h2>
          最近一次请求
          {request && (
            <span className="result-count">已请求 {request.count} 次</span>
          )}
        </h2>
        <pre tabIndex={0}>
          {request ? JSON.stringify(request.params, null, 2) : '等待请求…'}
        </pre>
      </section>
    </aside>
  );
}
