import { useMemo } from 'react';
import { ErrorBox, Loading } from '../components/common/states';
import { useFaqs, type Faq } from '../features/content/api';
import { useTitle } from '../hooks/useTitle';

function groupByTopic(faqs: Faq[]) {
  const groups = new Map<string, Faq[]>();
  for (const f of faqs) groups.set(f.topic, [...(groups.get(f.topic) ?? []), f]);
  return [...groups.entries()];
}

export default function FaqPage() {
  useTitle('FAQ');
  const q = useFaqs();
  const groups = useMemo(() => groupByTopic(q.data ?? []), [q.data]);
  return (
    <>
      <h1>Frequently asked questions</h1>
      {q.isPending && <Loading label="Loading questions…" />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && q.data.length === 0 && <p className="banner">Answers to common questions will be added here soon.</p>}
      {groups.map(([topic, items]) => (
        <section key={topic} aria-labelledby={`faq-${topic}`}>
          <h2 id={`faq-${topic}`}>{topic}</h2>
          {items.map((f) => (
            <details key={f.id} className="faq">
              <summary>{f.question}</summary>
              <p>{f.answer}</p>
            </details>
          ))}
        </section>
      ))}
    </>
  );
}
