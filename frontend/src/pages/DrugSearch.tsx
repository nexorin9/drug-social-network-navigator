import { useState, useCallback } from 'react';
import axios from 'axios';
import type { Drug, DrugInteraction } from '../types/drug';
import DrugSearchInput from '../components/DrugSearchInput';
import InteractionResults from '../components/InteractionResults';
import DrugGraph from '../components/DrugGraph';
import './DrugSearch.css';

interface SearchResult {
  drug: Drug;
  interactions: DrugInteraction[];
}

export default function DrugSearch() {
  const [, setSearchQuery] = useState('');
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = useCallback(async (query: string) => {
    if (!query.trim()) {
      setSearchResult(null);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    setSearchQuery(query);

    try {
      // Fetch drug info and interactions in parallel
      const [drugRes, interactionsRes] = await Promise.all([
        axios.get<{ success: boolean; data: Drug[] }>(`/api/drugs/${encodeURIComponent(query)}`),
        axios.get<{ success: boolean; data: DrugInteraction[]; drug: Drug }>(`/api/drugs/${encodeURIComponent(query)}/interactions`),
      ]);

      if (drugRes.data.success && drugRes.data.data.length > 0) {
        setSearchResult({
          drug: drugRes.data.data[0],
          interactions: interactionsRes.data.data || [],
        });
      } else {
        setError(`未找到药物: ${query}`);
        setSearchResult(null);
      }
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || err.message || '搜索失败');
      } else {
        setError('搜索失败');
      }
      setSearchResult(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleClear = useCallback(() => {
    setSearchQuery('');
    setSearchResult(null);
    setError(null);
  }, []);

  return (
    <div className="drug-search-page">
      <div className="search-header">
        <h1>药物搜索</h1>
        <p className="subtitle">查询药物相互作用，构建药物社交网络</p>
      </div>

      <DrugSearchInput onSearch={handleSearch} onClear={handleClear} loading={loading} />

      {error && (
        <div className="error-message">
          <span className="error-icon">⚠️</span>
          {error}
        </div>
      )}

      {loading && (
        <div className="loading-indicator">
          <div className="spinner"></div>
          <span>正在查询...</span>
        </div>
      )}

      {searchResult && (
        <div className="search-results">
          <div className="results-grid">
            <div className="results-info">
              <InteractionResults
                drug={searchResult.drug}
                interactions={searchResult.interactions}
              />
            </div>
            <div className="results-graph">
              <DrugGraph
                centerDrug={searchResult.drug}
                interactions={searchResult.interactions}
              />
            </div>
          </div>
        </div>
      )}

      {!searchResult && !loading && !error && (
        <div className="empty-state">
          <div className="empty-icon">💊</div>
          <h2>开始搜索药物</h2>
          <p>输入药物名称查看其相互作用关系网络</p>
          <div className="search-tips">
            <h3>搜索示例</h3>
            <ul>
              <li>华法林 (Warfarin)</li>
              <li>阿司匹林 (Aspirin)</li>
              <li>地高辛 (Digoxin)</li>
              <li>胺碘酮 (Amiodarone)</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
