'use client';

import { useId, useState, type KeyboardEvent, type Ref } from 'react';
import { useTags } from '@/lib/hooks/useRecipes';

interface TagAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onCommit: (value: string) => void;
  selected: string[];
  label: string;
  placeholder: string;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
  onEmptyBackspace?: () => void;
}

export function TagAutocomplete({ value, onChange, onCommit, selected, label, placeholder, className, inputRef, onEmptyBackspace }: TagAutocompleteProps) {
  const { data: tags, isError } = useTags();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const id = useId();
  const suggestions = (tags ?? []).filter(tag =>
    !selected.includes(tag) && tag.toLocaleLowerCase().includes(value.trim().toLocaleLowerCase())
  );
  const visible = open && suggestions.length > 0;
  const activeIndex = active < suggestions.length ? active : -1;

  const commit = (tag: string) => {
    onCommit(tag);
    setOpen(false);
    setActive(-1);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' && suggestions.length) {
      event.preventDefault();
      setOpen(true);
      setActive(index => (index + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp' && suggestions.length) {
      event.preventDefault();
      setOpen(true);
      setActive(index => index <= 0 ? suggestions.length - 1 : index - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      commit(visible && activeIndex >= 0 ? suggestions[activeIndex] : value);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
      setActive(-1);
    } else if (event.key === 'Backspace' && !value && onEmptyBackspace) {
      onEmptyBackspace();
    }
  };

  return (
    <div className="relative min-w-0 flex-1">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls={visible ? id : undefined}
        aria-activedescendant={visible && activeIndex >= 0 ? `${id}-${activeIndex}` : undefined}
        placeholder={placeholder}
        value={value}
        onChange={event => { onChange(event.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)}
        onBlur={() => { setOpen(false); setActive(-1); }}
        onKeyDown={onKeyDown}
        className={className}
      />
      {visible && (
        <ul id={id} role="listbox" className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover text-popover-foreground shadow-md">
          {suggestions.map((tag, index) => (
            <li
              key={tag}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              className={`cursor-pointer px-3 py-2 ${index === activeIndex ? 'bg-accent' : ''}`}
              onPointerDown={event => event.preventDefault()}
              onMouseDown={event => event.preventDefault()}
              onMouseMove={() => setActive(index)}
              onClick={() => commit(tag)}
            >
              {tag}
            </li>
          ))}
        </ul>
      )}
      {isError && <p role="status" className="text-sm text-destructive">Tag suggestions are unavailable.</p>}
    </div>
  );
}
