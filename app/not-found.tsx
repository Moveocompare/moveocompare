// Page 404 (contenu : content/pages/404.html), servie avec le code 404
import { renderPage } from '@/lib/site/engine.mjs';
import { splitDocument, headElements, Body } from '@/lib/site/document';

export default function NotFound() {
  const { head, body } = splitDocument(renderPage('404.html') as string);
  return (
    <>
      {headElements(head)}
      <Body html={body} />
    </>
  );
}
