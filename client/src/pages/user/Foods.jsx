import { useEffect, useState } from 'react';
import { api, qs } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { FoodSearch } from '../../components/FoodPicker.jsx';
import { Empty, ErrorBox, Field, Loading, Modal, NutrientTable, useAsync, useToast } from '../../components/ui.jsx';
import { fmtNum, SOURCE_LABEL } from '../../utils.js';

const EMPTY_NUTR = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0, satFat: 0, cholesterol: 0, calcium: 0, iron: 0, vitaminD: 0, vitaminC: 0 };

function FoodForm({ initial, meta, onDone }) {
  const toast = useToast();
  const [f, setF] = useState(initial || { name: '', brand: '', category: 'Đồ đóng gói', kind: 'PACKAGED', unit: 'g', servingG: 100, servingLabel: '1 phần', barcode: '', priceVnd: 0, purine: 'LOW', vegan: false, vegetarian: false, nutrients: EMPTY_NUTR });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const setN = (k) => (e) => setF({ ...f, nutrients: { ...f.nutrients, [k]: e.target.value } });
  const save = async (e) => {
    e.preventDefault();
    try {
      const body = { ...f, barcode: f.barcode || null, nutrients: Object.fromEntries(Object.entries(f.nutrients).map(([k, v]) => [k, Number(v) || 0])) };
      const saved = initial?.id ? await api.put(`/foods/${initial.id}`, body) : await api.post('/foods', body);
      toast(`Đã lưu ${saved.name}`);
      onDone(saved);
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  return (
    <form className="stack" onSubmit={save}>
      <div className="grid g2">
        <Field label="Tên thực phẩm"><input value={f.name} onChange={set('name')} required /></Field>
        <Field label="Thương hiệu"><input value={f.brand || ''} onChange={set('brand')} /></Field>
        <Field label="Danh mục">
          <select value={f.category} onChange={set('category')}>
            {meta.categories.filter((c) => c !== 'Món ăn').map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Mã vạch (nếu có)"><input value={f.barcode || ''} onChange={set('barcode')} inputMode="numeric" /></Field>
        <Field label="Tên khẩu phần"><input value={f.servingLabel} onChange={set('servingLabel')} placeholder="1 gói, 1 hộp, 1 ly..." /></Field>
        <Field label={`Khối lượng 1 khẩu phần (${f.unit})`}><input type="number" value={f.servingG} onChange={set('servingG')} /></Field>
        <Field label="Đơn vị"><select value={f.unit} onChange={set('unit')}><option value="g">gram</option><option value="ml">ml</option></select></Field>
        <Field label="Giá tham khảo / 100 g (đ)"><input type="number" value={f.priceVnd} onChange={set('priceVnd')} /></Field>
      </div>
      <h3 className="mt">Giá trị dinh dưỡng trên 100 {f.unit}</h3>
      <div className="grid g4">
        {Object.entries(meta.nutrients).map(([k, m]) => (
          <Field key={k} label={`${m.label} (${m.unit})`}>
            <input type="number" step="0.01" min="0" value={f.nutrients[k]} onChange={setN(k)} />
          </Field>
        ))}
      </div>
      <div className="row">
        <label className="check"><input type="checkbox" checked={f.vegan} onChange={set('vegan')} /> Thuần chay</label>
        <label className="check"><input type="checkbox" checked={f.vegetarian} onChange={set('vegetarian')} /> Ăn chay được</label>
        <Field label="Purin"><select value={f.purine} onChange={set('purine')}><option value="LOW">Thấp</option><option value="MEDIUM">Trung bình</option><option value="HIGH">Cao</option></select></Field>
      </div>
      <button className="btn">Lưu thực phẩm</button>
    </form>
  );
}

function RecipeBuilder({ initial, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ name: initial?.name || '', servings: initial?.recipe?.servings || 1, servingLabel: initial?.servingLabel || '1 phần', role: initial?.recipe?.role || 'ONE_DISH', mealTypes: initial?.recipe?.mealTypes || ['LUNCH', 'DINNER'], instructions: initial?.recipe?.instructions || '' });
  const [ings, setIngs] = useState([]);
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    if (!initial?.recipe) return;
    Promise.all(initial.recipe.ingredients.map((i) => api.get(`/foods/${i.foodId}`).then((food) => ({ food, grams: i.grams })))).then(setIngs);
  }, [initial]);
  const total = ings.reduce((acc, { food, grams }) => {
    for (const k of Object.keys(EMPTY_NUTR)) acc[k] = (acc[k] || 0) + (food.nutrients[k] * grams) / 100;
    return acc;
  }, {});
  const weight = ings.reduce((s, i) => s + Number(i.grams || 0), 0);
  const per = (k) => (total[k] || 0) / (Number(f.servings) || 1);
  const save = async (e) => {
    e.preventDefault();
    try {
      const body = { ...f, servings: Number(f.servings), ingredients: ings.map((i) => ({ foodId: i.food.id, grams: Number(i.grams) })) };
      const saved = initial?.id ? await api.put(`/foods/${initial.id}`, body) : await api.post('/foods/recipes', body);
      toast(`Đã lưu công thức ${saved.name}`);
      onDone(saved);
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  const toggleMeal = (m) => setF({ ...f, mealTypes: f.mealTypes.includes(m) ? f.mealTypes.filter((x) => x !== m) : [...f.mealTypes, m] });
  return (
    <form className="stack" onSubmit={save}>
      <div className="grid g3">
        <Field label="Tên món"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
        <Field label="Số khẩu phần"><input type="number" min="1" value={f.servings} onChange={(e) => setF({ ...f, servings: e.target.value })} /></Field>
        <Field label="Tên khẩu phần"><input value={f.servingLabel} onChange={(e) => setF({ ...f, servingLabel: e.target.value })} /></Field>
        <Field label="Loại món">
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="ONE_DISH">Món một tô/đĩa</option><option value="PROTEIN">Món mặn (ăn với cơm)</option><option value="VEG">Món rau</option><option value="SOUP">Món canh</option><option value="SNACK">Món phụ</option>
          </select>
        </Field>
        <div className="span2">
          <div className="field"><span>Phù hợp bữa</span></div>
          <div className="chips" style={{ marginTop: 6 }}>
            {[['BREAKFAST', 'Sáng'], ['LUNCH', 'Trưa'], ['DINNER', 'Tối'], ['SNACK', 'Phụ']].map(([k, v]) => (
              <button type="button" key={k} className={`chip ${f.mealTypes.includes(k) ? 'on' : ''}`} onClick={() => toggleMeal(k)}>{v}</button>
            ))}
          </div>
        </div>
      </div>
      <div className="card-head mt">
        <h3>Nguyên liệu ({ings.length})</h3>
        <button type="button" className="btn soft sm" onClick={() => setPicking(true)}>+ Thêm nguyên liệu</button>
      </div>
      {ings.length === 0 ? <Empty>Chưa có nguyên liệu.</Empty> : (
        <table>
          <thead><tr><th>Nguyên liệu</th><th className="num">Khối lượng (g)</th><th className="num">kcal</th><th /></tr></thead>
          <tbody>
            {ings.map((i, idx) => (
              <tr key={idx}>
                <td>{i.food.name}</td>
                <td className="num"><input type="number" style={{ width: 90 }} value={i.grams} onChange={(e) => setIngs(ings.map((x, j) => (j === idx ? { ...x, grams: e.target.value } : x)))} /></td>
                <td className="num">{fmtNum((i.food.nutrients.kcal * i.grams) / 100)}</td>
                <td><button type="button" className="btn ghost icon sm" onClick={() => setIngs(ings.filter((_, j) => j !== idx))}>🗑</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {ings.length > 0 && (
        <div className="notice">
          <b>Tự động tính:</b> tổng {fmtNum(weight)} g, {fmtNum(total.kcal)} kcal → mỗi khẩu phần ({fmtNum(weight / (Number(f.servings) || 1))} g): <b>{fmtNum(per('kcal'))} kcal</b>, đạm {fmtNum(per('protein'), 1)} g, tinh bột {fmtNum(per('carbs'), 1)} g, béo {fmtNum(per('fat'), 1)} g, xơ {fmtNum(per('fiber'), 1)} g, natri {fmtNum(per('sodium'))} mg.
        </div>
      )}
      <Field label="Cách chế biến"><textarea rows={3} value={f.instructions} onChange={(e) => setF({ ...f, instructions: e.target.value })} /></Field>
      <button className="btn" disabled={!ings.length}>Lưu công thức</button>
      {picking && (
        <Modal title="Chọn nguyên liệu" onClose={() => setPicking(false)}>
          <FoodSearch onSelect={(food) => { setIngs([...ings, { food, grams: food.servingG }]); setPicking(false); }} />
        </Modal>
      )}
    </form>
  );
}

function FoodDetail({ id, meta, user, onEdit, onDeleted }) {
  const toast = useToast();
  const d = useAsync(() => api.get(`/foods/${id}`), [id]);
  if (d.loading) return <Loading />;
  if (d.error) return <ErrorBox error={d.error} />;
  const f = d.data;
  const canEdit = user.role === 'ADMIN' || (f.ownerId === user.id && f.source !== 'SYSTEM');
  const remove = async () => {
    try {
      await api.del(`/foods/${f.id}`);
      toast('Đã xóa');
      onDeleted();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <div className="stack">
      <div className="row">
        <span className="badge green">{f.category}</span>
        <span className="badge">{SOURCE_LABEL[f.source]}</span>
        {f.vegan && <span className="badge green">Thuần chay</span>}
        {f.purine === 'HIGH' && <span className="badge red">Purin cao</span>}
        {f.barcode && <span className="badge blue">Mã vạch {f.barcode}</span>}
        {f.priceVnd > 0 && <span className="badge">~{fmtNum(f.priceVnd)} đ/100 g</span>}
      </div>
      {f.imageUrl && <img src={f.imageUrl} alt={f.name} style={{ maxHeight: 120, alignSelf: 'flex-start', borderRadius: 8 }} />}
      <div className="grid g2">
        <div>
          <h3>Trên 100 {f.unit}</h3>
          <NutrientTable nutrients={f.nutrients} meta={meta.nutrients} />
        </div>
        <div>
          <h3>Mỗi khẩu phần ({f.servingLabel} = {fmtNum(f.servingG)} {f.unit})</h3>
          <NutrientTable nutrients={Object.fromEntries(Object.entries(f.nutrients).map(([k, v]) => [k, (v * f.servingG) / 100]))} meta={meta.nutrients} />
        </div>
      </div>
      {f.recipe && (
        <div>
          <h3>Công thức ({f.recipe.servings} khẩu phần, tổng {fmtNum(f.recipe.totalWeight)} g)</h3>
          <table>
            <tbody>
              {f.recipe.ingredients.map((i) => (
                <tr key={i.foodId}><td>{i.name}</td><td className="num">{fmtNum(i.grams)} g</td><td className="num">{fmtNum(i.nutrients.kcal)} kcal</td></tr>
              ))}
            </tbody>
          </table>
          {f.recipe.instructions && <p className="mt">{f.recipe.instructions}</p>}
        </div>
      )}
      {canEdit && (
        <div className="row">
          <button className="btn ghost" onClick={() => onEdit(f)}>✎ Sửa</button>
          <button className="btn danger" onClick={remove}>🗑 Xóa</button>
        </div>
      )}
    </div>
  );
}

export default function Foods() {
  const { user, meta } = useAuth();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [diet, setDiet] = useState('');
  const [mine, setMine] = useState(false);
  const [page, setPage] = useState(1);
  const [view, setView] = useState(null); // {type, food}
  const list = useAsync(() => api.get(`/foods${qs({ q, category, diet, mine: mine || undefined, page, pageSize: 24 })}`), [q, category, diet, mine, page]);
  useEffect(() => {
    setPage(1);
  }, [q, category, diet, mine]);
  if (!meta) return <Loading />;
  const done = () => {
    setView(null);
    list.reload();
  };
  return (
    <>
      <div className="page-head">
        <div>
          <h1>🥦 {user.role === 'ADMIN' ? 'Quản lý CSDL thực phẩm' : 'Thực phẩm & công thức'}</h1>
          <p>Tra cứu calo, macro và vi chất; {user.role === 'ADMIN' ? 'thêm/sửa thực phẩm hệ thống.' : 'tự thêm thực phẩm hoặc tạo công thức riêng.'}</p>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={() => setView({ type: 'new-food' })}>+ Thực phẩm</button>
          <button className="btn" onClick={() => setView({ type: 'new-recipe' })}>+ Công thức món ăn</button>
        </div>
      </div>
      <div className="card mb">
        <div className="row">
          <input className="grow" placeholder="Tìm theo tên, thương hiệu..." value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={diet} onChange={(e) => setDiet(e.target.value)}>
            <option value="">Mọi chế độ ăn</option><option value="VEGAN">Thuần chay</option><option value="KETO">Keto</option><option value="LOW_CARB">Low-carb</option>
          </select>
          {user.role !== 'ADMIN' && <label className="check"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Của tôi</label>}
        </div>
        <div className="chips mt" style={{ marginTop: 10 }}>
          <button className={`chip ${category === '' ? 'on' : ''}`} onClick={() => setCategory('')}>Tất cả</button>
          {meta.categories.map((c) => (
            <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>{c}</button>
          ))}
        </div>
      </div>
      <ErrorBox error={list.error} />
      {list.data && (
        <div className="card">
          <div className="card-head"><small>{list.data.total} kết quả</small></div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Tên</th><th>Danh mục</th><th>Khẩu phần</th><th className="num">kcal/100</th><th className="num">Đạm</th><th className="num">T.bột</th><th className="num">Béo</th><th>Nguồn</th></tr>
              </thead>
              <tbody>
                {list.data.items.map((f) => (
                  <tr key={f.id} style={{ cursor: 'pointer' }} onClick={() => setView({ type: 'detail', food: f })}>
                    <td><b>{f.name}</b>{f.brand && <small> · {f.brand}</small>}</td>
                    <td><small>{f.category}</small></td>
                    <td><small>{f.servingLabel}</small></td>
                    <td className="num">{fmtNum(f.nutrients.kcal)}</td>
                    <td className="num">{fmtNum(f.nutrients.protein, 1)}</td>
                    <td className="num">{fmtNum(f.nutrients.carbs, 1)}</td>
                    <td className="num">{fmtNum(f.nutrients.fat, 1)}</td>
                    <td><span className="badge">{SOURCE_LABEL[f.source]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row between mt">
            <button className="btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Trước</button>
            <small>Trang {page} / {Math.max(1, Math.ceil(list.data.total / 24))}</small>
            <button className="btn ghost sm" disabled={page * 24 >= list.data.total} onClick={() => setPage(page + 1)}>Sau →</button>
          </div>
        </div>
      )}
      {view?.type === 'detail' && (
        <Modal title={view.food.name} onClose={() => setView(null)}>
          <FoodDetail id={view.food.id} meta={meta} user={user} onDeleted={done} onEdit={(f) => setView({ type: f.recipe ? 'edit-recipe' : 'edit-food', food: f })} />
        </Modal>
      )}
      {(view?.type === 'new-food' || view?.type === 'edit-food') && (
        <Modal title={view.food ? `Sửa: ${view.food.name}` : 'Thêm thực phẩm mới'} onClose={() => setView(null)} width={860}>
          <FoodForm initial={view.food} meta={meta} onDone={done} />
        </Modal>
      )}
      {(view?.type === 'new-recipe' || view?.type === 'edit-recipe') && (
        <Modal title={view.food ? `Sửa công thức: ${view.food.name}` : 'Tạo công thức món ăn'} onClose={() => setView(null)} width={860}>
          <RecipeBuilder initial={view.food} onDone={done} />
        </Modal>
      )}
    </>
  );
}
