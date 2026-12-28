import { ErrorBox, isNotFound, Loading, NotFoundCard } from '../components/common/states';
import { usePage } from '../features/content/api';
import { useTitle } from '../hooks/useTitle';

/** Renders a CMS page as plain paragraphs. The text is never treated as HTML. */
export default function PolicyPage({ slug }: { slug: string }) {
  const q = usePage(slug);
  useTitle(q.data?.title ?? '');
  if (q.isPending) return <Loading />;
  if (q.isError) {
    return isNotFound(q.error) ? <NotFoundCard what="Page" backTo="/" backLabel="Go to the home page" /> : <ErrorBox error={q.error} onRetry={() => void q.refetch()} />;
  }
  const { title, body, isDraft, updatedAt } = q.data;
  return (
    <article className="prose">
      <h1>{title}</h1>
      {isDraft && <p className="banner" role="note">This page is a draft and is awaiting review. It is not final.</p>}
      {body.split(/\n{2,}/).map((p, i) => <p key={i} className="para">{p}</p>)}
      <p className="hint">Last updated {new Date(updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
    </article>
  );
}
