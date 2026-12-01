import { Capacitor } from '@capacitor/core';
const TOKEN_KEY = 'vinutri_token';

export const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (t) => {
    try {
      t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* bỏ qua */
    }
  },
};

/**
 * Thành viên gia đình đang được xem/ghi thay (ủy quyền giám hộ). null = chính mình.
 * Lưu theo TỪNG TAB (sessionStorage) để hai tab không ghi nhầm hồ sơ của nhau.
 */
const ACTING_KEY = 'vinutri_acting';
export const actingStore = {
  get: () => {
    try {
      return sessionStorage.getItem(ACTING_KEY);
    } catch {
      return null;
    }
  },
  set: (id) => {
    try {
      id ? sessionStorage.setItem(ACTING_KEY, String(id)) : sessionStorage.removeItem(ACTING_KEY);
    } catch {
      /* bỏ qua */
    }
  },
};

/** Header X-Acting-As chỉ được đặt sau khi AuthProvider đã đối chiếu id với danh sách thành viên. */
let actingHeader = null;
export const setActingHeader = (id) => {
  actingHeader = id ? String(id) : null;
};

export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn);

/** Gốc URL của API: rỗng = cùng origin (web); app Android (Capacitor) đặt VITE_API_BASE trong .env.android. */
const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');

async function request(method, path, body, { raw = false } = {}) {
  const headers = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (actingHeader) headers['X-Acting-As'] = actingHeader;
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`${API_BASE}/api${path}`, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, 'Không kết nối được máy chủ');
  }
  if (res.status === 401) onUnauthorized();
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, data.error || `Lỗi ${res.status}`, data.code);
  }
  if (raw) return res;
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b = {}) => request('POST', p, b),
  put: (p, b = {}) => request('PUT', p, b),
  del: (p, body) => request('DELETE', p, body),
  upload: (p, formData) => request('POST', p, formData),
  /** Tải file (PDF/Excel) kèm token rồi lưu xuống máy. */
  async download(p, fallbackName) {
    const res = await request('GET', p, undefined, { raw: true });
    const blob = await res.blob();
    const cd = res.headers.get('Content-Disposition') || '';
    const name = /filename="([^"]+)"/.exec(cd)?.[1] || fallbackName;
    if (Capacitor.isNativePlatform()) {
      // WebView Android không tải được blob: lưu vào bộ nhớ đệm của app rồi mở hộp chia sẻ (lưu, gửi Zalo, email…)
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
      try {
        await Share.share({ title: name, files: [uri] });
      } catch {
        // người dùng đóng hộp chia sẻ
      }
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
};

export const qs = (obj) => {
  const s = new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
  return s ? `?${s}` : '';
};
