import { Draft } from './model';

export interface FieldRow {
  label: string;
  value: string;
  differs: boolean;
}

const FIELDS: readonly { label: string; show: (draft: Draft) => string }[] = [
  { label: 'Title', show: (d) => d.title },
  { label: 'Link', show: (d) => d.url },
  { label: 'Status', show: (d) => `${d.status} (${d.progress}%)` },
  { label: 'Tags', show: (d) => d.tags.join(', ') },
  { label: 'Source', show: (d) => d.source },
  { label: 'Notes', show: (d) => d.notes },
];

/** Rows for one side of a conflict, each marked when the other side differs. A deleted side has none. */
export function compareFields(side: Draft | null, other: Draft | null): FieldRow[] {
  if (!side) {
    return [];
  }
  return FIELDS.map(({ label, show }) => {
    const value = show(side);
    return { label, value, differs: !other || show(other) !== value };
  });
}
