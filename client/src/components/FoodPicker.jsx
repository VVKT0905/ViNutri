import { useEffect, useRef, useState } from 'react';
import { api, qs } from '../api.js';
import { fmtNum, SOURCE_LABEL } from '../utils.js';
import { Empty, Field, Loading, Tabs } from './ui.jsx';

/** Một dòng thực phẩm trong danh sách chọn. */
function FoodRow({ f, onSelect, hint }) {
  return (
    <div className="food-row" onClick={() => onSelect(f)}>
      <div>
        <div style={{ fontWeight: 600 }}>
          {f.name} {f.brand && <small>· {f.brand}</small>}
        </div>
        <small>
          {f.category} · {f.servingLabel} ({fmtNum(f.servingG)} {f.unit}) {f.source !== 'SYSTEM' && <span className="badge">{SOURCE_LABEL[f.source]}</span>}
          {hint && <span className="badge green">{hint}</span>}
        </small>
      </div>
      <div className="kcal">
        {fmtNum((f.nutrients.kcal * f.servingG) / 100)} kcal
        <div>
          <small>/{f.servingLabel}</small>
        </div>
      </div>
    </div>
  );
}

/** Ô tìm kiếm thực phẩm (dùng chung cho nhật ký, công thức, kê thực đơn).
 *  Có mealType: khi chưa gõ gì, hiện trước các món người dùng hay ăn ở bữa đó. */
export function FoodSearch({ onSelect, autoFocus = true, kind, mealType }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState(null);
  const [frequent, setFrequent] = useState([]);
  useEffect(() => {
    const t = setTimeout(() => {
      api.get(`/foods${qs({ q, kind, pageSize: 25 })}`).then((d) => setItems(d.items)).catch(() => setItems([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, kind]);
  useEffect(() => {
    if (!mealType) return;
    api.get(`/diary/frequent?mealType=${mealType}`).then((d) => setFrequent(d.items)).catch(() => setFrequent([]));
  }, [mealType]);
  const showFrequent = !q.trim() && frequent.length > 0;
  const frequentIds = new Set(frequent.map((f) => f.id));
  return (
    <div className="stack">
      <input autoFocus={autoFocus} placeholder="Tìm món: phở, cơm tấm, ức gà, sữa chua... (gõ không dấu cũng được)" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="food-results">
        {showFrequent && (
          <>
            <div className="list-label">Hay ăn ở bữa này</div>
            {frequent.map((f) => (
              <FoodRow key={`fr-${f.id}`} f={f} onSelect={onSelect} hint={`${f.timesLogged} lần / 30 ngày`} />
            ))}
            <div className="list-label">Tất cả thực phẩm</div>
          </>
        )}
        {items === null ? (
          <Loading />
        ) : items.length === 0 ? (
          <Empty>Không tìm thấy. Bạn có thể tự thêm thực phẩm ở mục "Thực phẩm & công thức".</Empty>
        ) : (
          items.filter((f) => !showFrequent || !frequentIds.has(f.id)).map((f) => <FoodRow key={f.id} f={f} onSelect={onSelect} />)
        )}
      </div>
    </div>
  );
}

/** Chọn số lượng: theo khẩu phần hoặc gram/ml; xem trước dinh dưỡng. */
export function QuantityForm({ food, onSubmit, submitLabel = 'Thêm vào nhật ký', initial }) {
  const [unit, setUnit] = useState(initial?.unit || 'SERVING');
  const [quantity, setQuantity] = useState(initial?.quantity ?? 1);
  const grams = unit === 'SERVING' ? quantity * food.servingG : Number(quantity);
  const n = food.nutrients;
  const f = (grams || 0) / 100;
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ quantity: Number(quantity), unit });
      }}
    >
      <div>
        <h3 style={{ marginBottom: 2 }}>{food.name}</h3>
        <small>
          {food.brand && `${food.brand} · `}
          {food.category} · {SOURCE_LABEL[food.source]}
        </small>
      </div>
      <div className="grid g2">
        <Field label="Số lượng">
          <input type="number" step="any" min="0.01" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
        </Field>
        <Field label="Đơn vị">
          <select value={unit} onChange={(e) => { setUnit(e.target.value); setQuantity(e.target.value === 'SERVING' ? 1 : food.servingG); }}>
            <option value="SERVING">{food.servingLabel} ({fmtNum(food.servingG)} {food.unit})</option>
            <option value={food.unit === 'ml' ? 'ML' : 'G'}>{food.unit === 'ml' ? 'ml' : 'gram'}</option>
          </select>
        </Field>
      </div>
      <div className="grid g4">
        <div className="stat"><div className="label">Năng lượng</div><div className="value" style={{ fontSize: '1.2rem' }}>{fmtNum(n.kcal * f)}</div><div className="sub">kcal</div></div>
        <div className="stat"><div className="label">Đạm</div><div className="value" style={{ fontSize: '1.2rem', color: 'var(--protein)' }}>{fmtNum(n.protein * f, 1)}</div><div className="sub">g</div></div>
        <div className="stat"><div className="label">Tinh bột</div><div className="value" style={{ fontSize: '1.2rem', color: 'var(--carbs)' }}>{fmtNum(n.carbs * f, 1)}</div><div className="sub">g</div></div>
        <div className="stat"><div className="label">Chất béo</div><div className="value" style={{ fontSize: '1.2rem', color: 'var(--fat)' }}>{fmtNum(n.fat * f, 1)}</div><div className="sub">g</div></div>
      </div>
      <small>
        Xơ {fmtNum(n.fiber * f, 1)} g · Đường {fmtNum(n.sugar * f, 1)} g · Natri {fmtNum(n.sodium * f)} mg · Béo bão hòa {fmtNum(n.satFat * f, 1)} g · Canxi {fmtNum(n.calcium * f)} mg · Sắt {fmtNum(n.iron * f, 1)} mg
      </small>
      <button className="btn">{submitLabel}</button>
    </form>
  );
}

/** Quét mã vạch bằng camera (ZXing), ảnh chụp bao bì, hoặc nhập tay. */
export function BarcodeScanner({ onFound }) {
  const videoRef = useRef(null);
  const controlsRef = useRef(null);
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);

  const lookup = async (barcode) => {
    setBusy(true);
    setStatus(`Đang tra cứu mã ${barcode}...`);
    try {
      const d = await api.get(`/foods/barcode/${encodeURIComponent(barcode)}`);
      setStatus('');
      onFound(d.food, d.source);
    } catch (e) {
      setStatus(e.message);
    } finally {
      setBusy(false);
    }
  };

  const stop = () => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setScanning(false);
  };
  useEffect(() => stop, []);

  const startCamera = async () => {
    if (!window.isSecureContext) {
      setStatus('Trình duyệt chỉ cho mở camera trên HTTPS hoặc localhost. Hãy dùng "Chụp ảnh mã vạch" hoặc nhập mã.');
      return;
    }
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const reader = new BrowserMultiFormatReader();
      setScanning(true);
      setStatus('Đưa mã vạch vào khung hình...');
      controlsRef.current = await reader.decodeFromVideoDevice(undefined, videoRef.current, (result) => {
        if (result) {
          stop();
          setCode(result.getText());
          lookup(result.getText());
        }
      });
    } catch (e) {
      setScanning(false);
      setStatus(`Không mở được camera: ${e.message}`);
    }
  };

  const fromImage = async (file) => {
    if (!file) return;
    setStatus('Đang đọc mã từ ảnh...');
    const url = URL.createObjectURL(file);
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const result = await new BrowserMultiFormatReader().decodeFromImageUrl(url);
      setCode(result.getText());
      lookup(result.getText());
    } catch {
      setStatus('Không đọc được mã vạch trong ảnh. Hãy chụp rõ, thẳng và đủ sáng hơn.');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className="stack">
      <div className="row">
        {!scanning ? (
          <button type="button" className="btn" onClick={startCamera}>📷 Quét bằng camera</button>
        ) : (
          <button type="button" className="btn danger" onClick={stop}>Dừng quét</button>
        )}
        <label className="btn ghost">
          🖼️ Chụp/tải ảnh mã vạch
          <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => fromImage(e.target.files?.[0])} />
        </label>
      </div>
      <video ref={videoRef} className="scanner-video" style={{ display: scanning ? 'block' : 'none' }} muted playsInline />
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (code) lookup(code.trim()); }}>
        <input className="grow" inputMode="numeric" placeholder="Hoặc nhập mã vạch (VD: 8934563138165)" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn soft" disabled={busy || !code}>Tra cứu</button>
      </form>
      {status && <div className="notice">{status}</div>}
      <small>Dữ liệu sản phẩm đóng gói lấy từ Open Food Facts (CSDL mở toàn cầu) và được lưu lại cho lần sau.</small>
    </div>
  );
}

/** Chụp ảnh bữa ăn -> AI nhận diện món + ước tính khối lượng -> người dùng xác nhận. */
export function PhotoRecognizer({ onConfirm }) {
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const analyze = async (file) => {
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setResult(null);
    setError('');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const d = await api.upload('/foods/recognize', fd);
      setResult(d);
      setRows(d.items.map((i) => ({ ...i, use: !!i.food })));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <label className="btn" style={{ alignSelf: 'flex-start' }}>
        📸 Chụp / chọn ảnh bữa ăn
        <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => analyze(e.target.files?.[0])} />
      </label>
      {preview && <img src={preview} alt="Bữa ăn" className="preview-img" />}
      {busy && <Loading text="AI đang phân tích món ăn..." />}
      {error && <div className="alert DANGER">{error}</div>}
      {result && (
        <>
          {result.mode === 'gemini' ? <div className="alert SUCCESS">✨ Nhận diện bởi Google Gemini. {result.note}</div> : <div className="alert WARNING">{result.warning || result.note}</div>}
          {rows.length === 0 && <Empty>Không nhận diện được món ăn nào.</Empty>}
          {rows.map((r, i) => (
            <div key={i} className="list-item">
              <input type="checkbox" checked={r.use} disabled={!r.food} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, use: e.target.checked } : x)))} />
              <div className="grow">
                <div style={{ fontWeight: 600 }}>{r.detected}</div>
                <small>
                  {r.food ? (
                    <>
                      → {r.food.name} {r.isNew && <span className="badge purple">AI ước tính</span>} {r.matchScore != null && <span className="badge">khớp {Math.round(r.matchScore * 100)}%</span>}
                    </>
                  ) : (
                    'Không có trong CSDL – hãy tìm thủ công'
                  )}{' '}
                  · độ tin cậy {Math.round(r.confidence * 100)}%
                </small>
              </div>
              <input type="number" style={{ width: 90 }} value={r.grams} min="5" onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, grams: Number(e.target.value) } : x)))} />
              <small>g</small>
              {r.food && <b style={{ width: 80, textAlign: 'right' }}>{fmtNum((r.food.nutrients.kcal * r.grams) / 100)} kcal</b>}
            </div>
          ))}
          {rows.some((r) => r.use) && (
            <button className="btn" onClick={() => onConfirm(rows.filter((r) => r.use).map((r) => ({ foodId: r.food.id, grams: r.grams })))}>
              Thêm {rows.filter((r) => r.use).length} món vào nhật ký
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** Hộp thoại thêm món vào nhật ký với 3 cách nhập. */
export function AddFoodPanel({ onAdd, onAddMany, mealType }) {
  const [tab, setTab] = useState('search');
  const [food, setFood] = useState(null);
  const [source, setSource] = useState('MANUAL');
  if (food) {
    return (
      <div className="stack">
        <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setFood(null)}>
          ← Chọn món khác
        </button>
        <QuantityForm food={food} onSubmit={(q) => onAdd(food, { ...q, source })} />
      </div>
    );
  }
  return (
    <>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'search', label: '🔎 Tìm kiếm' },
          { value: 'barcode', label: '▥ Quét mã vạch' },
          { value: 'photo', label: '📸 Ảnh AI' },
        ]}
      />
      {tab === 'search' && <FoodSearch mealType={mealType} onSelect={(f) => { setSource('MANUAL'); setFood(f); }} />}
      {tab === 'barcode' && <BarcodeScanner onFound={(f) => { setSource('BARCODE'); setFood(f); }} />}
      {tab === 'photo' && <PhotoRecognizer onConfirm={onAddMany} />}
    </>
  );
}
