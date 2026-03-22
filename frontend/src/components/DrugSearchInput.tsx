import { useState, useRef, type KeyboardEvent } from 'react';
import './DrugSearchInput.css';

interface DrugSearchInputProps {
  onSearch: (query: string) => void;
  onClear: () => void;
  loading: boolean;
}

const SUGGESTED_DRUGS = [
  '华法林',
  '阿司匹林',
  '地高辛',
  '胺碘酮',
  '氯吡格雷',
  '奥美拉唑',
  '红霉素',
  '氟康唑',
];

export default function DrugSearchInput({ onSearch, onClear, loading }: DrugSearchInputProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      onSearch(query.trim());
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && query.trim()) {
      onSearch(query.trim());
    }
  };

  const handleClear = () => {
    setQuery('');
    onClear();
    inputRef.current?.focus();
  };

  const handleSuggestionClick = (drug: string) => {
    setQuery(drug);
    onSearch(drug);
  };

  return (
    <div className="drug-search-input">
      <form onSubmit={handleSubmit} className="search-form">
        <div className="input-wrapper">
          <span className="search-icon">🔍</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="输入药物名称搜索（如：华法林、阿司匹林）"
            className="search-field"
            disabled={loading}
            autoFocus
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              className="clear-button"
              disabled={loading}
            >
              ✕
            </button>
          )}
          <button
            type="submit"
            className="search-button"
            disabled={loading || !query.trim()}
          >
            {loading ? '搜索中...' : '搜索'}
          </button>
        </div>
      </form>

      <div className="suggestions">
        <span className="suggestions-label">试试搜索：</span>
        {SUGGESTED_DRUGS.map((drug) => (
          <button
            key={drug}
            type="button"
            className="suggestion-chip"
            onClick={() => handleSuggestionClick(drug)}
            disabled={loading}
          >
            {drug}
          </button>
        ))}
      </div>
    </div>
  );
}
