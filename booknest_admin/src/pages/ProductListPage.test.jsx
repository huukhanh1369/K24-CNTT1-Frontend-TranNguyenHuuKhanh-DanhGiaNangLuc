import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axiosClient.js';
import useProductSearchAi from '../ai/useProductSearch_ai.js';
import { ToastProvider } from '../context/ToastContext.jsx';
import useProductSearch from '../hooks/useProductSearch.js';
import ProductListPage from './ProductListPage.jsx';

vi.mock('../api/axiosClient.js', () => ({
  default: {
    get: vi.fn(),
    delete: vi.fn(),
  },
}));

const MOCK_CATEGORIES = [
  { id: 'novel', name: 'Văn học' },
  { id: 'comic', name: 'Truyện tranh' },
];

function makeProducts(prefix, count = 8) {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    name: `${prefix} ${idx + 1}`,
    sku: `SP-0000${idx + 1}`,
    category: 'comic',
    price: 50000,
    stock: 10,
    status: 'active',
  }));
}

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location-display">{location.pathname + location.search}</div>;
}

function renderListPage(initialEntries = ['/products']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <Routes>
          <Route
            path="/products"
            element={
              <>
                <ProductListPage />
                <LocationDisplay />
              </>
            }
          />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('Mục 4.3 – Tìm kiếm, lọc, phân trang, đồng bộ URL và useProductSearch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url === '/categories') {
        return Promise.resolve({ data: MOCK_CATEGORIES });
      }
      if (url === '/products') {
        return Promise.resolve({ data: { data: makeProducts('Sản phẩm', 8), total: 120 } });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('4.3.1 debounce 500ms: gõ liền "tieu" chỉ gửi 1 request /products mới', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderListPage(['/products']);

    await waitFor(() => {
      expect(screen.getAllByTestId('product-row')).toHaveLength(8);
    });

    const initialProductCalls = api.get.mock.calls.filter(([url]) => url === '/products').length;
    const input = screen.getByTestId('search-input');

    for (const partial of ['t', 'ti', 'tie', 'tieu']) {
      fireEvent.change(input, { target: { value: partial } });
      await act(async () => {
        vi.advanceTimersByTime(100);
      });
    }

    // Tổng 400ms sau ký tự cuối -> chưa gọi API
    let productCalls = api.get.mock.calls.filter(([url]) => url === '/products');
    expect(productCalls).toHaveLength(initialProductCalls);

    await act(async () => {
      vi.advanceTimersByTime(150);
    });

    await waitFor(() => {
      productCalls = api.get.mock.calls.filter(([url]) => url === '/products');
      expect(productCalls).toHaveLength(initialProductCalls + 1);
    });

    const lastCallConfig = productCalls[productCalls.length - 1][1];
    expect(lastCallConfig.params).toMatchObject({ q: 'tieu', page: 1, limit: 8 });
  });

  it('4.3.1 & 4.3.2 đổi bộ lọc từ trang 2 quay về trang 1, phân trang 8 sp/trang', async () => {
    renderListPage(['/products?page=2']);

    await waitFor(() => {
      expect(screen.getByTestId('page-current')).toHaveTextContent('2 / 15');
    });
    expect(screen.getByTestId('page-prev')).not.toBeDisabled();
    expect(screen.getByTestId('page-next')).not.toBeDisabled();

    fireEvent.change(screen.getByTestId('status-filter'), { target: { value: 'active' } });

    await waitFor(() => {
      expect(screen.getByTestId('page-current')).toHaveTextContent('1 / 15');
    });
    expect(screen.getByTestId('page-prev')).toBeDisabled();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/products?status=active&page=1');
  });

  it('4.3.2 nút page-next bị khoá ở trang cuối (15 / 15)', async () => {
    renderListPage(['/products?page=15']);

    await waitFor(() => {
      expect(screen.getByTestId('page-current')).toHaveTextContent('15 / 15');
    });
    expect(screen.getByTestId('page-prev')).not.toBeDisabled();
    expect(screen.getByTestId('page-next')).toBeDisabled();
  });

  it('4.3.3 mở thẳng URL đồng bộ ô tìm kiếm, bộ lọc, số trang và request API', async () => {
    renderListPage(['/products?q=truyen&category=comic&status=active&page=2']);

    await waitFor(() => {
      expect(screen.getByTestId('page-current')).toHaveTextContent('2 / 15');
    });

    expect(screen.getByTestId('search-input')).toHaveValue('truyen');
    expect(screen.getByTestId('category-filter')).toHaveValue('comic');
    expect(screen.getByTestId('status-filter')).toHaveValue('active');

    const productCall = api.get.mock.calls.find(([url]) => url === '/products');
    expect(productCall[1].params).toEqual({
      q: 'truyen',
      category: 'comic',
      status: 'active',
      page: 2,
      limit: 8,
    });
  });

  it('4.3.4(c) useProductSearch huỷ request cũ bằng AbortController và giữ kết quả mới nhất', async () => {
    const resolvers = [];
    const signals = [];

    api.get.mockImplementation((url, config) => {
      signals.push(config.signal);
      return new Promise((resolve) => {
        resolvers.push(resolve);
      });
    });

    function Harness({ params }) {
      const { data, total, loading } = useProductSearch(params);
      return (
        <div>
          <span data-testid="hook-loading">{String(loading)}</span>
          <span data-testid="hook-total">{total}</span>
          <span data-testid="hook-names">{data.map((d) => d.name).join(',')}</span>
        </div>
      );
    }

    const { rerender } = render(<Harness params={{ q: 'tieu', category: '', status: '', page: 1, limit: 8 }} />);
    expect(signals[0].aborted).toBe(false);

    rerender(<Harness params={{ q: 'truyen', category: '', status: '', page: 1, limit: 8 }} />);
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);

    // Request 2 ("truyen") trả về trước
    await act(async () => {
      resolvers[1]({ data: { data: [{ id: 2, name: 'Truyện tranh' }], total: 24 } });
    });
    expect(screen.getByTestId('hook-names')).toHaveTextContent('Truyện tranh');
    expect(screen.getByTestId('hook-total')).toHaveTextContent('24');

    // Request 1 ("tieu") trả về muộn hơn -> bị bỏ qua hoàn toàn
    await act(async () => {
      resolvers[0]({ data: { data: [{ id: 1, name: 'Tiểu thuyết' }], total: 99 } });
    });
    expect(screen.getByTestId('hook-names')).toHaveTextContent('Truyện tranh');
    expect(screen.getByTestId('hook-total')).toHaveTextContent('24');
  });

  it('4.3.4(a) kiểm chứng lỗi race condition trên useProductSearch_ai khi request cũ về muộn', async () => {
    const resolvers = [];
    api.get.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvers.push(resolve);
        }),
    );

    function AiHarness({ params }) {
      const { data } = useProductSearchAi(params);
      return <div data-testid="ai-names">{data.map((d) => d.name).join(',')}</div>;
    }

    const { rerender } = render(<AiHarness params={{ q: 'tieu', category: '', status: '', page: 1 }} />);
    rerender(<AiHarness params={{ q: 'truyen', category: '', status: '', page: 1 }} />);

    await act(async () => {
      resolvers[1]({ data: { data: [{ id: 2, name: 'Truyện tranh' }], total: 24 } });
    });
    expect(screen.getByTestId('ai-names')).toHaveTextContent('Truyện tranh');

    // Khi request cũ ("tieu") về muộn, hook AI ghi đè dữ liệu sai
    await act(async () => {
      resolvers[0]({ data: { data: [{ id: 1, name: 'Tiểu thuyết' }], total: 24 } });
    });
    expect(screen.getByTestId('ai-names')).toHaveTextContent('Tiểu thuyết');
  });

  it('Xử lý trường hợp biên: q chỉ có khoảng trắng, page=-3, page=999', async () => {
    // Trường hợp 1: q chỉ có khoảng trắng & page=-3
    const first = renderListPage(['/products?q=%20%20%20&page=-3']);
    await waitFor(() => {
      expect(screen.getByTestId('page-current')).toHaveTextContent('1 / 15');
    });
    expect(screen.getByTestId('search-input')).toHaveValue('');
    expect(screen.getByTestId('location-display')).toHaveTextContent('/products?page=1');
    first.unmount();

    // Trường hợp 2: page=999 vượt quá totalPages=15 -> đưa về trang 15
    renderListPage(['/products?page=999']);
    await waitFor(() => {
      expect(screen.getByTestId('location-display')).toHaveTextContent('/products?page=15');
    });
    expect(screen.getByTestId('page-current')).toHaveTextContent('15 / 15');
    expect(screen.getByTestId('page-next')).toBeDisabled();
  });

  it('4.3.3 BrowserRouter Back/Forward khôi phục đúng URL, bộ lọc, ô tìm kiếm và trang', async () => {
    window.history.replaceState({}, '', '/products?q=truyen&category=comic&status=active&page=2');

    render(
      <BrowserRouter>
        <ToastProvider>
          <Routes>
            <Route path="/products" element={<ProductListPage />} />
          </Routes>
        </ToastProvider>
      </BrowserRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('page-current')).toHaveTextContent('2 / 15');
    });

    fireEvent.change(screen.getByTestId('status-filter'), { target: { value: 'inactive' } });

    await waitFor(() => {
      expect(window.location.search).toBe('?q=truyen&category=comic&status=inactive&page=1');
    });
    expect(screen.getByTestId('page-current')).toHaveTextContent('1 / 15');

    // Back về trạng thái trước đó (status=active&page=2)
    await act(async () => {
      window.history.back();
      await new Promise((r) => setTimeout(r, 50));
    });

    await waitFor(() => {
      expect(window.location.search).toBe('?q=truyen&category=comic&status=active&page=2');
    });
    expect(screen.getByTestId('status-filter')).toHaveValue('active');
    expect(screen.getByTestId('category-filter')).toHaveValue('comic');
    expect(screen.getByTestId('search-input')).toHaveValue('truyen');
    expect(screen.getByTestId('page-current')).toHaveTextContent('2 / 15');

    // Forward quay lại status=inactive&page=1
    await act(async () => {
      window.history.forward();
      await new Promise((r) => setTimeout(r, 50));
    });

    await waitFor(() => {
      expect(window.location.search).toBe('?q=truyen&category=comic&status=inactive&page=1');
    });
    expect(screen.getByTestId('status-filter')).toHaveValue('inactive');
    expect(screen.getByTestId('page-current')).toHaveTextContent('1 / 15');
  });
});
