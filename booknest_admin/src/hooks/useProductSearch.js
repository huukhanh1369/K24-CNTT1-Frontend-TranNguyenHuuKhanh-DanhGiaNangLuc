import { useCallback, useEffect, useState } from 'react';
import api from '../api/axiosClient.js';

const DEFAULT_LIMIT = 8;

function normalizePage(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function normalizeLimit(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : DEFAULT_LIMIT;
}

function isAbortError(err, signal) {
  return (
    signal?.aborted ||
    err?.code === 'ERR_CANCELED' ||
    err?.name === 'CanceledError' ||
    err?.name === 'AbortError'
  );
}

/**
 * Tải danh sách sản phẩm theo từ khoá, danh mục, trạng thái và trang.
 * Tự động huỷ request cũ bằng AbortController khi tham số thay đổi.
 */
export function useProductSearch(params = {}) {
  const q = typeof params?.q === 'string' ? params.q.trim() : '';
  const category = typeof params?.category === 'string' ? params.category : '';
  const status = typeof params?.status === 'string' ? params.status : '';
  const page = normalizePage(params?.page ?? 1);
  const limit = normalizeLimit(params?.limit ?? DEFAULT_LIMIT);

  const [data, setData] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [resolvedKey, setResolvedKey] = useState(null);

  const queryKey = `${q}\0${category}\0${status}\0${page}\0${limit}\0${reloadTick}`;

  const refetch = useCallback(() => {
    setReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const requestParams = { page, limit };
      if (q) requestParams.q = q;
      if (category) requestParams.category = category;
      if (status) requestParams.status = status;

      try {
        const res = await api.get('/products', {
          params: requestParams,
          signal: controller.signal,
        });
        if (cancelled || controller.signal.aborted) return;

        setData(Array.isArray(res.data?.data) ? res.data.data : []);
        setTotal(Number(res.data?.total ?? 0));
        setResolvedKey(queryKey);
      } catch (err) {
        if (cancelled || isAbortError(err, controller.signal)) return;
        setError(err.response?.data?.message || err.message || 'Không tải được danh sách');
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [q, category, status, page, limit, reloadTick, queryKey]);

  return {
    data,
    total,
    loading,
    error,
    refetch,
    isLoaded: !loading && !error && resolvedKey === queryKey,
  };
}

export default useProductSearch;
