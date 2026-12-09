import React, { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { MEDIA_BUCKET, supabase } from '../lib/supabase';
import { DEFAULT_CONTACT } from '../lib/SiteDataContext';
import {
  COMPLETED_PROJECTS,
  CURRENT_PROJECTS,
  FIELD_UPDATES,
  PARTNERS,
  PROJECT_CATEGORIES,
} from '../data/siteData';

/* ============================== أدوات مساعدة ============================== */

const bundledImages = import.meta.glob('/src/assets/images/*.jpg', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

/** تصغير الصور الكبيرة قبل الرفع لتسريع الموقع */
async function prepareImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.type === 'image/gif') {
    return file;
  }
  try {
    const bmp = await createImageBitmap(file);
    const MAX = 1800;
    const scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 900_000) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, type, 0.85));
    return blob ?? file;
  } catch {
    return file;
  }
}

async function uploadImage(file: File, folder: string): Promise<string> {
  const blob = await prepareImage(file);
  const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, blob, { cacheControl: '31536000', contentType: blob.type });
  if (error) throw error;
  return supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

const errMsg = (e: any) => e?.message || 'حدث خطأ غير متوقع';

/* ================================ الحقول ================================= */

type FieldType = 'text' | 'combo' | 'textarea' | 'number' | 'select' | 'image' | 'lines' | 'gallery' | 'project';
interface Field {
  key: string;
  label: string;
  type: FieldType;
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
}

const KNOWN_CATEGORY_LABELS = PROJECT_CATEGORIES.filter((c) => c.id !== 'all').map((c) => c.label);

const projectCommon: Field[] = [
  { key: 'title', label: 'اسم المشروع', type: 'text', required: true },
  { key: 'category', label: 'التصنيف (اكتب أي تصنيف تريده، أو اختر من المقترحات)', type: 'combo', required: true },
  { key: 'location', label: 'الموقع', type: 'text' },
  { key: 'year', label: 'السنة', type: 'text' },
  { key: 'image_url', label: 'الصورة الرئيسية', type: 'image' },
  { key: 'summary', label: 'وصف مختصر (يظهر على الكارت)', type: 'textarea' },
  { key: 'overview', label: 'نبذة تفصيلية', type: 'textarea' },
  { key: 'duration', label: 'مدة التنفيذ', type: 'text' },
  { key: 'structural_spec', label: 'المواصفة البارزة', type: 'text' },
  { key: 'area', label: 'المساحة', type: 'text' },
  { key: 'client_type', label: 'نوع العميل', type: 'text' },
  { key: 'scope', label: 'نطاق الأعمال', type: 'text' },
  { key: 'challenge', label: 'التحدي', type: 'textarea' },
  { key: 'solution', label: 'الحل', type: 'textarea' },
  { key: 'highlights', label: 'أبرز النقاط (كل نقطة في سطر)', type: 'lines' },
  { key: 'gallery', label: 'معرض الصور', type: 'gallery' },
  { key: 'sort_order', label: 'ترتيب الظهور (الأصغر يظهر أولاً)', type: 'number' },
];

const currentExtra: Field[] = [
  { key: 'progress', label: 'نسبة الإنجاز (0 - 100)', type: 'number' },
  { key: 'current_phase', label: 'المرحلة الحالية', type: 'text' },
  { key: 'expected_handover', label: 'موعد التسليم المتوقع', type: 'text' },
];

const updateFields: Field[] = [
  { key: 'title', label: 'عنوان التحديث', type: 'text', required: true },
  { key: 'category', label: 'التصنيف (مثال: المشاريع الحالية)', type: 'text' },
  { key: 'date_label', label: 'التاريخ (نص حر، مثال: تحديث ميداني · ديسمبر 2026)', type: 'text' },
  { key: 'project_id', label: 'المشروع المرتبط (اختياري)', type: 'project' },
  { key: 'excerpt', label: 'نص التحديث', type: 'textarea' },
  { key: 'image_url', label: 'الصورة', type: 'image' },
  { key: 'image_alt', label: 'وصف الصورة (اختياري)', type: 'text' },
];

const partnerFields: Field[] = [
  { key: 'name', label: 'اسم الشركة', type: 'text', required: true },
  { key: 'logo_url', label: 'اللوجو', type: 'image' },
  { key: 'bio', label: 'البايو (نبذة عن الشراكة)', type: 'textarea' },
  { key: 'sector', label: 'المجال (اختياري)', type: 'text' },
  { key: 'sort_order', label: 'ترتيب الظهور (الأصغر يظهر أولاً)', type: 'number' },
];

/* ============================== عناصر الواجهة ============================= */

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';

const ImageField: React.FC<{
  value: string | null;
  onChange: (url: string | null) => void;
  folder: string;
}> = ({ value, onChange, folder }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = async (f?: File | null) => {
    if (!f) return;
    setBusy(true);
    setErr('');
    try {
      onChange(await uploadImage(f, folder));
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      {value ? (
        <img src={value} alt="" className="h-20 w-28 rounded-lg border border-slate-200 object-cover bg-white" />
      ) : (
        <div className="flex h-20 w-28 items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-400">
          لا توجد صورة
        </div>
      )}
      <label className={btnGhost + ' cursor-pointer'}>
        {busy ? 'جاري الرفع...' : value ? 'تغيير الصورة' : 'رفع صورة'}
        <input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      {value && (
        <button type="button" className="text-xs font-semibold text-red-600" onClick={() => onChange(null)}>
          إزالة
        </button>
      )}
      {err && <span className="text-xs text-red-600">{err}</span>}
    </div>
  );
};

interface GalleryItem {
  src: string;
  alt: string;
  caption: string;
  phase: string;
}

const GalleryField: React.FC<{ value: GalleryItem[]; onChange: (v: GalleryItem[]) => void }> = ({
  value,
  onChange,
}) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setErr('');
    const added: GalleryItem[] = [];
    try {
      for (const f of Array.from(files)) {
        added.push({ src: await uploadImage(f, 'gallery'), alt: '', caption: '', phase: '' });
      }
    } catch (e) {
      setErr(errMsg(e));
    }
    onChange([...value, ...added]);
    setBusy(false);
  };
  const patch = (i: number, p: Partial<GalleryItem>) =>
    onChange(value.map((g, idx) => (idx === i ? { ...g, ...p } : g)));
  return (
    <div className="flex flex-col gap-3">
      {value.map((g, i) => (
        <div key={i} className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <img src={g.src} alt="" className="h-20 w-28 shrink-0 rounded-lg object-cover" />
          <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              className={inputCls}
              placeholder="تعليق على الصورة"
              value={g.caption}
              onChange={(e) => patch(i, { caption: e.target.value, alt: e.target.value })}
            />
            <input
              className={inputCls}
              placeholder="المرحلة (مثال: التسليم النهائي)"
              value={g.phase}
              onChange={(e) => patch(i, { phase: e.target.value })}
            />
          </div>
          <button
            type="button"
            className="self-start text-xs font-semibold text-red-600"
            onClick={() => onChange(value.filter((_, idx) => idx !== i))}
          >
            حذف
          </button>
        </div>
      ))}
      <label className={btnGhost + ' w-fit cursor-pointer'}>
        {busy ? 'جاري الرفع...' : '+ إضافة صور للمعرض'}
        <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => add(e.target.files)} />
      </label>
      {err && <span className="text-xs text-red-600">{err}</span>}
    </div>
  );
};

/* ============================ تبويب CRUD عام ============================== */

interface CrudProps {
  table: string;
  fields: Field[];
  fixed?: Record<string, any>;
  addLabel: string;
  folder: string;
  rowTitle: (r: any) => string;
  rowSub?: (r: any) => string;
  rowImage?: (r: any) => string | null;
  projects?: { id: string; title: string }[];
}

const CrudTab: React.FC<CrudProps> = ({
  table,
  fields,
  fixed,
  addLabel,
  folder,
  rowTitle,
  rowSub,
  rowImage,
  projects,
}) => {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<'new' | any | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase.from(table).select('*');
    if (fixed) q = q.match(fixed);
    const { data, error: e } = await q.order('created_at', { ascending: false });
    if (e) setError(errMsg(e));
    setRows(data ?? []);
    setLoading(false);
  }, [table, fixed]);

  useEffect(() => {
    load();
  }, [load]);

  const openForm = (row: any | 'new') => {
    setError('');
    setEditing(row);
    if (row === 'new') {
      setForm({ highlights: [], gallery: [] });
    } else {
      setForm({ ...row });
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const payload: Record<string, any> = { ...(fixed ?? {}) };
    for (const f of fields) {
      let v = form[f.key];
      if (f.type === 'lines') {
        v = Array.isArray(v) ? v : String(v ?? '').split('\n');
        v = v.map((s: string) => s.trim()).filter(Boolean);
      } else if (f.type === 'gallery') {
        v = Array.isArray(v) ? v : [];
      } else if (f.type === 'number') {
        v = v === '' || v == null ? null : Number(v);
      } else if (v === '' || v === undefined) {
        v = null;
      }
      payload[f.key] = v;
    }
    const res =
      editing === 'new'
        ? await supabase.from(table).insert(payload)
        : await supabase.from(table).update(payload).eq('id', editing.id);
    setSaving(false);
    if (res.error) {
      setError(errMsg(res.error));
      return;
    }
    setEditing(null);
    load();
  };

  const remove = async (row: any) => {
    if (!window.confirm(`هل تريد حذف "${rowTitle(row)}" نهائياً؟`)) return;
    const { error: e } = await supabase.from(table).delete().eq('id', row.id);
    if (e) setError(errMsg(e));
    else load();
  };

  if (editing) {
    return (
      <form onSubmit={save} className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
        <h2 className="text-xl font-extrabold text-slate-900">
          {editing === 'new' ? addLabel : `تعديل: ${rowTitle(editing)}`}
        </h2>
        {fields.map((f) => (
          <label key={f.key} className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-slate-700">
              {f.label}
              {f.required && <span className="text-red-600"> *</span>}
            </span>
            {f.type === 'text' && (
              <input
                className={inputCls}
                required={f.required}
                value={form[f.key] ?? ''}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
            )}
            {f.type === 'combo' && (
              <>
                <input
                  className={inputCls}
                  required={f.required}
                  list={`list-${f.key}`}
                  value={form[f.key] ?? ''}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                />
                <datalist id={`list-${f.key}`}>
                  {Array.from(
                    new Set([...KNOWN_CATEGORY_LABELS, ...rows.map((r) => r[f.key]).filter(Boolean)]),
                  ).map((o: any) => (
                    <option key={o} value={o} />
                  ))}
                </datalist>
              </>
            )}
            {f.type === 'number' && (
              <input
                type="number"
                className={inputCls}
                value={form[f.key] ?? ''}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
            )}
            {f.type === 'textarea' && (
              <textarea
                rows={4}
                className={inputCls}
                value={form[f.key] ?? ''}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
            )}
            {f.type === 'lines' && (
              <textarea
                rows={5}
                className={inputCls}
                value={Array.isArray(form[f.key]) ? form[f.key].join('\n') : form[f.key] ?? ''}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value.split('\n') })}
              />
            )}
            {f.type === 'select' && (
              <select
                className={inputCls}
                required={f.required}
                value={form[f.key] ?? ''}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              >
                <option value="">اختر...</option>
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
            {f.type === 'project' && (
              <select
                className={inputCls}
                value={form[f.key] ?? ''}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              >
                <option value="">بدون ربط</option>
                {projects?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            )}
            {f.type === 'image' && (
              <ImageField
                value={form[f.key] ?? null}
                folder={folder}
                onChange={(url) => setForm({ ...form, [f.key]: url })}
              />
            )}
            {f.type === 'gallery' && (
              <GalleryField
                value={Array.isArray(form[f.key]) ? form[f.key] : []}
                onChange={(v) => setForm({ ...form, [f.key]: v })}
              />
            )}
          </label>
        ))}
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="flex gap-3">
          <button className={btnPrimary} disabled={saving}>
            {saving ? 'جاري الحفظ...' : 'حفظ'}
          </button>
          <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
            إلغاء
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-500">{loading ? 'جاري التحميل...' : `${rows.length} عنصر`}</span>
        <button className={btnPrimary} onClick={() => openForm('new')}>
          + {addLabel}
        </button>
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {rows.map((r) => (
        <div key={r.id} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          {rowImage?.(r) ? (
            <img src={rowImage(r)!} alt="" className="h-16 w-24 shrink-0 rounded-lg object-cover bg-slate-100" />
          ) : (
            <div className="h-16 w-24 shrink-0 rounded-lg bg-slate-100" />
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold text-slate-900">{rowTitle(r)}</div>
            {rowSub && <div className="truncate text-xs text-slate-500">{rowSub(r)}</div>}
          </div>
          <button className={btnGhost} onClick={() => openForm(r)}>
            تعديل
          </button>
          <button className={btnGhost + ' !text-red-600'} onClick={() => remove(r)}>
            حذف
          </button>
        </div>
      ))}
      {!loading && rows.length === 0 && (
        <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          لا توجد عناصر بعد. اضغط "{addLabel}" للبدء.
        </p>
      )}
    </div>
  );
};

/* ================================ التواصل ================================= */

const ContactTab: React.FC = () => {
  const [form, setForm] = useState({
    phone: '',
    whatsapp: '',
    whatsapp_message: '',
    email: '',
    address: '',
  });
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from('contact_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) =>
        setForm({
          phone: data?.phone || DEFAULT_CONTACT.phone,
          whatsapp: data?.whatsapp || DEFAULT_CONTACT.whatsapp,
          whatsapp_message: data?.whatsapp_message || DEFAULT_CONTACT.whatsappMessage,
          email: data?.email || DEFAULT_CONTACT.email,
          address: data?.address || '',
        }),
      );
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    const { error } = await supabase.from('contact_settings').upsert({ id: 1, ...form });
    setSaving(false);
    setMsg(error ? errMsg(error) : 'تم الحفظ، والتغييرات ظاهرة الآن في الموقع.');
  };

  const row = (key: keyof typeof form, label: string, ltr = false, area = false) => (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      {area ? (
        <textarea
          rows={3}
          className={inputCls}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        />
      ) : (
        <input
          dir={ltr ? 'ltr' : undefined}
          className={inputCls}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        />
      )}
    </label>
  );

  return (
    <form onSubmit={save} className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
      <h2 className="text-xl font-extrabold text-slate-900">بيانات التواصل</h2>
      {row('phone', 'رقم الهاتف (مع كود الدولة، مثال: +201283110146)', true)}
      {row('whatsapp', 'رقم الواتساب (مع كود الدولة)', true)}
      {row('whatsapp_message', 'الرسالة الجاهزة عند فتح الواتساب', false, true)}
      {row('email', 'البريد الإلكتروني', true)}
      {row('address', 'العنوان (اختياري)')}
      {msg && <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">{msg}</p>}
      <button className={btnPrimary + ' w-fit'} disabled={saving}>
        {saving ? 'جاري الحفظ...' : 'حفظ'}
      </button>
    </form>
  );
};

/* ===================== استيراد بيانات الموقع الحالية ====================== */

const migrateImage = async (path: string, cache: Map<string, string>): Promise<string> => {
  if (!path || !path.startsWith('/src/assets/')) return path;
  if (cache.has(path)) return cache.get(path)!;
  const resolved = bundledImages[path];
  if (!resolved) return path;
  const blob = await (await fetch(resolved)).blob();
  const name = path.split('/').pop()!;
  const storagePath = `seed/${name}`;
  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(storagePath, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  const url = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(storagePath).data.publicUrl;
  cache.set(path, url);
  return url;
};

const ImportPanel: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [state, setState] = useState<'idle' | 'busy'>('idle');
  const [msg, setMsg] = useState('');

  const run = async () => {
    if (!window.confirm('سيتم نقل المشاريع والمستجدات والشركاء الموجودة حالياً في الموقع إلى قاعدة البيانات. متابعة؟'))
      return;
    setState('busy');
    setMsg('جاري رفع الصور ونقل البيانات... قد يستغرق دقيقة.');
    try {
      const cache = new Map<string, string>();
      const all = [...COMPLETED_PROJECTS, ...CURRENT_PROJECTS];
      const rows: any[] = [];
      for (let i = 0; i < all.length; i++) {
        const p = all[i];
        const gallery = [];
        for (const g of p.gallery) gallery.push({ ...g, src: await migrateImage(g.src, cache) });
        rows.push({
          status: p.status,
          title: p.title,
          category: p.categoryLabel,
          location: p.location,
          year: p.year,
          duration: p.duration,
          structural_spec: p.structuralSpec,
          scope: p.scope,
          client_type: p.clientType,
          area: p.area,
          progress: p.progress ?? null,
          current_phase: p.currentPhase ?? null,
          expected_handover: p.expectedHandover ?? null,
          summary: p.summary,
          overview: p.overview,
          challenge: p.challenge,
          solution: p.solution,
          highlights: p.highlights,
          image_url: await migrateImage(p.image, cache),
          image_alt: p.imageAlt,
          gallery,
          sort_order: i,
        });
      }
      const ins = await supabase.from('projects').insert(rows).select('id,title');
      if (ins.error) throw ins.error;
      const idByTitle = new Map((ins.data ?? []).map((r: any) => [r.title, r.id]));

      const ups: any[] = [];
      for (const u of FIELD_UPDATES) {
        const proj = all.find((p) => p.id === u.projectId);
        ups.push({
          project_id: proj ? idByTitle.get(proj.title) ?? null : null,
          title: u.title,
          excerpt: u.excerpt,
          category: u.category,
          date_label: u.date,
          image_url: await migrateImage(u.image, cache),
          image_alt: u.imageAlt,
        });
      }
      const u2 = await supabase.from('field_updates').insert(ups);
      if (u2.error) throw u2.error;

      const pa = await supabase.from('partners').insert(
        PARTNERS.map((p, i) => ({ name: p.name, sector: p.sector, bio: p.collaboration, sort_order: i })),
      );
      if (pa.error) throw pa.error;

      setMsg('تم الاستيراد بنجاح.');
      onDone();
    } catch (e) {
      setMsg('فشل الاستيراد: ' + errMsg(e) + ' (تأكد من تشغيل ملف SQL الإضافي الخاص بالأعمدة الجديدة).');
    }
    setState('idle');
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5">
      <h2 className="text-lg font-extrabold text-slate-900">الخطوة الأولى: نقل بيانات الموقع الحالية</h2>
      <p className="text-sm text-slate-700">
        قاعدة البيانات فارغة. اضغط الزر لنقل المشاريع والمستجدات والشركاء الموجودة حالياً في الموقع (مع صورها)، ثم
        عدّل عليها أو أضف إليها كما تشاء.
      </p>
      <button className={btnPrimary + ' w-fit'} onClick={run} disabled={state === 'busy'}>
        {state === 'busy' ? 'جاري النقل...' : 'نقل بيانات الموقع الحالية'}
      </button>
      {msg && <p className="text-sm text-slate-800">{msg}</p>}
    </div>
  );
};

/* ================================ التطبيق ================================= */

const TABS = [
  { id: 'completed', label: 'المشاريع المنفذة' },
  { id: 'current', label: 'المشاريع الحالية' },
  { id: 'updates', label: 'مستجدات التنفيذ والتسليم' },
  { id: 'partners', label: 'شركاء النجاح' },
  { id: 'contact', label: 'التواصل' },
] as const;

const completedFixed = { status: 'completed' };
const currentFixed = { status: 'current' };
const completedFields = projectCommon;
const currentFields = [...projectCommon.slice(0, 5), ...currentExtra, ...projectCommon.slice(5)];

const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (err) setError('البريد أو كلمة المرور غير صحيحة.');
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-5" dir="rtl">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4 rounded-2xl bg-white p-7 shadow-lg">
        <h1 className="text-2xl font-extrabold text-slate-900">لوحة تحكم المناهري</h1>
        <input
          type="email"
          required
          dir="ltr"
          placeholder="البريد الإلكتروني"
          className={inputCls}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          type="password"
          required
          dir="ltr"
          placeholder="كلمة المرور"
          className={inputCls}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className={btnPrimary} disabled={busy}>
          {busy ? 'جاري الدخول...' : 'دخول'}
        </button>
      </form>
    </div>
  );
};

export const AdminApp: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('completed');
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([]);
  const [empty, setEmpty] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    document.title = 'لوحة التحكم | المناهري';
  }, []);

  useEffect(() => {
    if (!session) return;
    supabase
      .from('projects')
      .select('id,title')
      .order('created_at')
      .then(({ data }) => {
        setProjects(data ?? []);
        setEmpty((data ?? []).length === 0);
      });
  }, [session, tab, version]);

  if (!ready) return null;
  if (!session) return <Login />;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900" dir="rtl">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <h1 className="text-lg font-extrabold">لوحة تحكم المناهري</h1>
          <div className="flex items-center gap-2">
            <a href="/" target="_blank" rel="noreferrer" className={btnGhost}>
              عرض الموقع
            </a>
            <button className={btnGhost} onClick={() => supabase.auth.signOut()}>
              خروج
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-bold ${
                tab === t.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6">
        {empty && <ImportPanel onDone={() => setVersion((v) => v + 1)} />}

        {tab === 'completed' && (
          <CrudTab
            key={`c${version}`}
            table="projects"
            fixed={completedFixed}
            fields={completedFields}
            addLabel="إضافة مشروع منفذ"
            folder="projects"
            rowTitle={(r) => r.title}
            rowSub={(r) => [r.location, r.year].filter(Boolean).join(' · ')}
            rowImage={(r) => r.image_url}
          />
        )}
        {tab === 'current' && (
          <CrudTab
            key={`n${version}`}
            table="projects"
            fixed={currentFixed}
            fields={currentFields}
            addLabel="إضافة مشروع حالي"
            folder="projects"
            rowTitle={(r) => r.title}
            rowSub={(r) => [r.location, r.progress != null ? `${r.progress}%` : ''].filter(Boolean).join(' · ')}
            rowImage={(r) => r.image_url}
          />
        )}
        {tab === 'updates' && (
          <CrudTab
            key={`u${version}`}
            table="field_updates"
            fields={updateFields}
            addLabel="إضافة تحديث"
            folder="updates"
            projects={projects}
            rowTitle={(r) => r.title}
            rowSub={(r) => r.date_label || r.category || ''}
            rowImage={(r) => r.image_url}
          />
        )}
        {tab === 'partners' && (
          <CrudTab
            key={`p${version}`}
            table="partners"
            fields={partnerFields}
            addLabel="إضافة شريك"
            folder="partners"
            rowTitle={(r) => r.name}
            rowSub={(r) => r.bio || ''}
            rowImage={(r) => r.logo_url}
          />
        )}
        {tab === 'contact' && <ContactTab />}
      </main>
    </div>
  );
};

export default AdminApp;
