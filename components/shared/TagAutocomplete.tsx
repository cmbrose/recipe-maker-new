'use client';

import { useId, useState, type KeyboardEvent, type Ref } from 'react';
import Link from 'next/link';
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
  showTagManagement?: boolean;
}

export function TagAutocomplete({ value, onChange, onCommit, selected, label, placeholder, className, inputRef, onEmptyBackspace, showTagManagement = false }: TagAutocompleteProps) {
  const { data: tags, isError } = useTags();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const id = useId();
  const suggestions = (tags ?? []).filter(tag =>
    !selected.includes(tag) && tag.toLocaleLowerCase().includes(value.trim().toLocaleLowerCase())
  );
  const visible = open && (suggestions.length > 0 || showTagManagement);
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
    <div
      className="relative min-w-0 flex-1"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
          setActive(-1);
        }
      }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          setOpen(false);
          setActive(-1);
        }
      }}
    >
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
        onKeyDown={onKeyDown}
        className={className}
      />
      {visible && (
        <div className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover text-popover-foreground shadow-md">
          <ul id={id} role="listbox" aria-label="Tag suggestions">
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
          {showTagManagement && <Link
            href="/tags"
            className="block border-t px-3 py-2 text-sm hover:bg-accent focus-visible:bg-accent"
            onPointerDown={event => event.preventDefault()}
            onMouseDown={event => event.preventDefault()}
          >
            View all tags
          </Link>}
        </div>
      )}
      {isError && <p role="status" className="text-sm text-destructive">Tag suggestions are unavailable.</p>}
    </div>
  );
}
