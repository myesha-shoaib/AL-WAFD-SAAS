import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, LoaderCircle } from "lucide-react";
import { searchLinkRecords } from "../../services/travellers";

export default function SearchableLink({
  label,
  doctype,
  value,
  onChange,
  required = false,
  disabled = false,
}) {
  const [query, setQuery] = useState(value || "");
  const [options, setOptions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const requestRef = useRef(0);
  const listId = useId();

  useEffect(() => {
    if (!open || disabled) return;

    const requestId = ++requestRef.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");

      try {
        const results = await searchLinkRecords(doctype, query);

        if (requestId === requestRef.current) {
          setOptions(results);
          setActiveIndex(-1);
        }
      } catch {
        if (requestId === requestRef.current) {
          setOptions([]);
          setError("Unable to load options.");
        }
      } finally {
        if (requestId === requestRef.current) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      requestRef.current += 1;
    };
  }, [doctype, query, open, disabled]);

  useEffect(() => {
    function handleOutside(event) {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false);
        setQuery(value || "");
      }
    }

    document.addEventListener("pointerdown", handleOutside);

    return () => {
      document.removeEventListener("pointerdown", handleOutside);
    };
  }, [value]);

  function selectOption(option) {
    if (disabled) return;
    onChange(option.name);
    setQuery(option.customer_name || option.country_name || option.name);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      setOpen(false);
      setQuery(value || "");
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) =>
        Math.min(index + 1, options.length - 1)
      );
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    }

    if (event.key === "Enter" && open && activeIndex >= 0) {
      event.preventDefault();
      selectOption(options[activeIndex]);
    }
  }

  return (
    <div className="traveller-form-field searchable-link" ref={rootRef}>
      <label htmlFor={listId}>
        {label}{required ? " *" : ""}
      </label>

      <div className="searchable-link-control">
        <input
          ref={inputRef}
          id={listId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${listId}-options`}
          aria-activedescendant={
            activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined
          }
          placeholder={`Search ${doctype}...`}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            onChange("");
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          required={required}
          disabled={disabled}
        />

        {loading ? (
          <LoaderCircle size={17} className="searchable-link-loading" />
        ) : (
          <ChevronDown
            size={17}
            onClick={() => inputRef.current?.focus()}
          />
        )}
      </div>

      {open && !disabled && (
        <div
          id={`${listId}-options`}
          className="searchable-link-options"
          role="listbox"
        >
          {error ? (
            <div className="searchable-link-message" role="alert">
              {error}
            </div>
          ) : loading ? (
            <div className="searchable-link-message">Searching...</div>
          ) : options.length === 0 ? (
            <div className="searchable-link-message">
              No records found
            </div>
          ) : (
            options.map((option, index) => (
              <button
                key={option.name}
                id={`${listId}-option-${index}`}
                type="button"
                role="option"
                aria-selected={value === option.name}
                className={
                  activeIndex === index ? "searchable-link-active" : ""
                }
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectOption(option)}
              >
                {option.customer_name || option.country_name || option.name}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
