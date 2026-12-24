import { useState, type ChangeEvent, type KeyboardEvent } from 'react';

type Field = HTMLInputElement | HTMLTextAreaElement;

/**
 * A field that saves when the user leaves it (or presses Enter in a single line) and goes back on Escape.
 * `save` also gets the value the edit started from.
 */
export function useDraft(value: string, save: (next: string, startedFrom: string) => void) {
  const [edit, setEdit] = useState<{ text: string; from: string } | null>(null);
  const dirty = edit !== null && edit.text !== value;
  return {
    value: edit?.text ?? value,
    'data-dirty': dirty ? '' : undefined,
    onChange: (e: ChangeEvent<Field>) => setEdit({ text: e.target.value, from: edit?.from ?? value }),
    onBlur: () => {
      setEdit(null);
      if (edit && dirty) save(edit.text, edit.from);
    },
    onKeyDown: (e: KeyboardEvent<Field>) => {
      if (e.key === 'Escape') setEdit(null);
      if (e.key === 'Enter' && e.currentTarget instanceof HTMLInputElement) e.currentTarget.blur();
    },
  };
}
