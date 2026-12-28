import { useEffect } from 'react';

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Aurelia Cove Resort` : 'Aurelia Cove Resort';
  }, [title]);
}
