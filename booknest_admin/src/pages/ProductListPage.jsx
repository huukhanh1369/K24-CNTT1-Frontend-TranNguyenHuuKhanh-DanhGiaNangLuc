import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api/axiosClient.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import ProductTable from '../components/ProductTable.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { categoryNames } from '../data/sample.js';
import useProductSearch from '../hooks/useProductSearch.js';

const PAGE_SIZE = 8;
const DEBOUNCE_MS = 500;
const VALID_STATUSES = new Set(['active', 'inactive']);

function parsePositiveInt(value, fallback = 1) {
  if (value === null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : fallback;
}

function buildNextParams(prevParams, overrides = {}) {
  const next = new URLSearchParams();
  const rawQ = 'q' in overrides ? overrides.q : (prevParams.get('q') ?? '');
  const q = typeof rawQ === 'string' ? rawQ.trim() : '';
  const category = 'category' in overrides ? overrides.category : (prevParams.get('category') ?? '');
  const rawStatus = 'status' in overrides ? overrides.status : (prevParams.get('status') ?? '');
  const status = VALID_STATUSES.has(rawStatus) ? rawStatus : '';
  const rawPage = 'page' in overrides ? overrides.page : prevParams.get('page');
  const page = parsePositiveInt(rawPage, 1);

  if (q) next.set('q', q);
  if (category) next.set('category', category);
  if (status) next.set('status', status);
  next.set('page', String(page));

  return next;
}

export default function ProductListPage() {
  const navigate = useNavigate();
  const showToast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawUrlQ = searchParams.get('q') ?? '';
  const urlQ = rawUrlQ.trim();
  const urlCategory = searchParams.get('category') ?? '';
  const rawUrlStatus = searchParams.get('status') ?? '';
  const urlStatus = VALID_STATUSES.has(rawUrlStatus) ? rawUrlStatus : '';
  const rawUrlPage = searchParams.get('page');
  const parsedPage = rawUrlPage === null ? 1 : Number(rawUrlPage);
  const hasInvalidPage = rawUrlPage !== null && (!Number.isInteger(parsedPage) || parsedPage < 1);
  const urlPage = parsePositiveInt(rawUrlPage, 1);

  const [searchInput, setSearchInput] = useState(urlQ);
  const lastCommittedQRef = useRef(urlQ);
  const debounceTimerRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState('');

  const searchQuery = useMemo(
    () => ({
      q: urlQ,
      category: urlCategory,
      status: urlStatus,
      page: urlPage,
      limit: PAGE_SIZE,
    }),
    [urlQ, urlCategory, urlStatus, urlPage],
  );

  const { data: products, total, loading, error, refetch, isLoaded } = useProductSearch(searchQuery);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const categoryMap = useMemo(() => {
    const map = {};
    for (const cat of categories) {
      map[cat.id] = cat.name;
    }
    return map;
  }, [categories]);

  useEffect(() => {
    let cancelled = false;

    api
      .get('/categories')
      .then((res) => {
        if (cancelled) return;
        setCategories(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Đồng bộ ô tìm kiếm khi URL thay đổi từ bên ngoài (mở thẳng URL hoặc bấm Back/Forward)
  useEffect(() => {
    if (urlQ !== lastCommittedQRef.current) {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      lastCommittedQRef.current = urlQ;
      setSearchInput(urlQ);
    }
  }, [urlQ]);

  // Chuẩn hoá các tham số không hợp lệ trên URL (vd: q chỉ có khoảng trắng, page=-3, status lạ)
  useEffect(() => {
    const hasWhitespaceQ = rawUrlQ !== urlQ;
    const hasInvalidStatus = Boolean(rawUrlStatus) && !VALID_STATUSES.has(rawUrlStatus);
    if (!hasWhitespaceQ && !hasInvalidStatus && !hasInvalidPage) return;

    setSearchParams((prev) => buildNextParams(prev, { q: urlQ, status: urlStatus, page: urlPage }), {
      replace: true,
    });
  }, [rawUrlQ, urlQ, rawUrlStatus, urlStatus, hasInvalidPage, urlPage, setSearchParams]);

  // Nếu page vượt quá tổng số trang thực tế (vd: page=999), đưa về trang cuối hợp lệ
  useEffect(() => {
    if (!isLoaded) return;
    if (urlPage <= totalPages) return;

    setSearchParams((prev) => buildNextParams(prev, { page: totalPages }), { replace: true });
  }, [isLoaded, urlPage, totalPages, setSearchParams]);

  function handleSearchChange(e) {
    const nextValue = e.target.value;
    setSearchInput(nextValue);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      const trimmed = nextValue.trim();
      if (trimmed === lastCommittedQRef.current) return;
      lastCommittedQRef.current = trimmed;
      setSearchParams((prev) => buildNextParams(prev, { q: trimmed, page: 1 }));
    }, DEBOUNCE_MS);
  }

  function handleCategoryChange(e) {
    const nextCategory = e.target.value;
    setSearchParams((prev) => buildNextParams(prev, { category: nextCategory, page: 1 }));
  }

  function handleStatusChange(e) {
    const nextStatus = e.target.value;
    setSearchParams((prev) => buildNextParams(prev, { status: nextStatus, page: 1 }));
  }

  function handlePageChange(nextPage) {
    const clampedPage = Math.max(1, Math.min(nextPage, totalPages));
    if (clampedPage === urlPage) return;
    setSearchParams((prev) => buildNextParams(prev, { page: clampedPage }));
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setActionError('');
    try {
      await api.delete(`/products/${deleteTarget.id}`);
      setDeleteTarget(null);
      showToast('Đã xoá sản phẩm');
      refetch();
    } catch (err) {
      setDeleteTarget(null);
      setActionError(err.response?.data?.message || 'Xoá sản phẩm thất bại');
    } finally {
      setDeleting(false);
    }
  }

  const displayError = actionError || error;
  const displayPage = isLoaded ? Math.min(urlPage, totalPages) : urlPage;

  return (
    <section>
      <div className="page-header">
        <h1>Sản phẩm</h1>
        <button
          type="button"
          className="btn btn-primary"
          data-testid="add-button"
          onClick={() => navigate('/products/new')}
        >
          Thêm sản phẩm
        </button>
      </div>

      <div className="filter-bar">
        <input
          type="text"
          className="filter-control"
          data-testid="search-input"
          aria-label="Tìm kiếm theo tên hoặc SKU"
          placeholder="Tìm theo tên hoặc SKU..."
          value={searchInput}
          onChange={handleSearchChange}
        />

        <select
          className="filter-control"
          data-testid="category-filter"
          aria-label="Lọc theo danh mục"
          value={urlCategory}
          onChange={handleCategoryChange}
        >
          <option value="">Tất cả</option>
          {categories.length === 0 && urlCategory && (
            <option value={urlCategory}>{categoryNames[urlCategory] || urlCategory}</option>
          )}
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        <select
          className="filter-control"
          data-testid="status-filter"
          aria-label="Lọc theo trạng thái"
          value={urlStatus}
          onChange={handleStatusChange}
        >
          <option value="">Tất cả</option>
          <option value="active">Đang phát hành</option>
          <option value="inactive">Ngừng phát hành</option>
        </select>
      </div>

      {loading && (
        <div className="state-box" data-testid="loading">
          Đang tải danh sách sản phẩm...
        </div>
      )}

      {!loading && displayError && (
        <div className="state-box state-error" data-testid="error-message">
          <p>{displayError}</p>
          <button
            type="button"
            className="btn btn-outline"
            data-testid="retry-button"
            onClick={() => {
              setActionError('');
              refetch();
            }}
          >
            Thử lại
          </button>
        </div>
      )}

      {!loading && !displayError && products.length === 0 && (
        <div className="state-box" data-testid="empty-state">
          Không có sản phẩm nào.
        </div>
      )}

      {!loading && !displayError && products.length > 0 && (
        <ProductTable
          products={products}
          categoryMap={Object.keys(categoryMap).length > 0 ? categoryMap : undefined}
          onEdit={(id) => navigate(`/products/${id}/edit`)}
          onDelete={(product) => setDeleteTarget(product)}
        />
      )}

      {!loading && !displayError && (
        <div className="pagination-bar">
          <button
            type="button"
            className="btn btn-outline"
            data-testid="page-prev"
            disabled={urlPage <= 1}
            onClick={() => handlePageChange(urlPage - 1)}
          >
            Trang trước
          </button>
          <span className="page-current" data-testid="page-current">
            {displayPage} / {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-outline"
            data-testid="page-next"
            disabled={displayPage >= totalPages}
            onClick={() => handlePageChange(urlPage + 1)}
          >
            Trang sau
          </button>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xác nhận xoá"
        message={deleteTarget ? `Bạn có chắc muốn xoá "${deleteTarget.name}"?` : ''}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
