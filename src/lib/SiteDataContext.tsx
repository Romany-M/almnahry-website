import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import {
  COMPLETED_PROJECTS,
  CURRENT_PROJECTS,
  FIELD_UPDATES,
  PARTNERS,
  PROJECT_CATEGORIES,
  type FieldUpdateItem,
  type PartnerItem,
  type ProjectItem,
} from '../data/siteData';

export interface ContactInfo {
  phone: string;
  whatsapp: string;
  whatsappMessage: string;
  email: string;
  address: string;
}

export const DEFAULT_CONTACT: ContactInfo = {
  phone: '+201283110146',
  whatsapp: '+201283110146',
  whatsappMessage: 'مرحباً، أريد الاستفسار عن خدمات شركة المناهري للمقاولات العمومية.',
  email: 'almnahry.co@gmail.com',
  address: '',
};

export interface PartnerView extends PartnerItem {
  logoUrl?: string;
}

/* ---------- تحويل صفوف قاعدة البيانات إلى الأشكال التي يستخدمها الموقع ---------- */
const resolveCategory = (raw: string | null | undefined) => {
  const text = (raw ?? '').trim();
  const known = PROJECT_CATEGORIES.find((c) => c.id !== 'all' && (c.id === text || c.label === text));
  return known
    ? { category: known.id, label: known.label }
    : { category: text || 'أخرى', label: text || 'أخرى' };
};

export const rowToProject = (r: any): ProjectItem => ({
  id: r.id,
  title: r.title ?? '',
  category: resolveCategory(r.category).category,
  categoryLabel: resolveCategory(r.category).label,
  location: r.location ?? '',
  year: r.year ?? '',
  duration: r.duration ?? '',
  structuralSpec: r.structural_spec ?? '',
  scope: r.scope ?? '',
  clientType: r.client_type ?? '',
  area: r.area ?? '',
  status: r.status,
  progress: r.progress ?? undefined,
  currentPhase: r.current_phase ?? undefined,
  expectedHandover: r.expected_handover ?? undefined,
  summary: r.summary ?? '',
  overview: r.overview ?? '',
  challenge: r.challenge ?? '',
  solution: r.solution ?? '',
  highlights: Array.isArray(r.highlights) ? r.highlights : [],
  image: r.image_url ?? '',
  imageAlt: r.image_alt || r.title || '',
  gallery: Array.isArray(r.gallery) ? r.gallery : [],
});

const rowToUpdate = (r: any): FieldUpdateItem => ({
  id: r.id,
  projectId: r.project_id ?? '',
  date: r.date_label || r.update_date || '',
  category: r.category ?? '',
  title: r.title ?? '',
  excerpt: r.excerpt ?? '',
  image: r.image_url ?? '',
  imageAlt: r.image_alt || r.title || '',
});

const rowToPartner = (r: any): PartnerView => ({
  id: r.id,
  name: r.name ?? '',
  sector: r.sector ?? '',
  collaboration: r.bio ?? '',
  monogram: (r.name ?? '').trim().slice(0, 2),
  logoUrl: r.logo_url ?? undefined,
});

interface SiteData {
  completedProjects: ProjectItem[];
  currentProjects: ProjectItem[];
  allProjects: ProjectItem[];
  fieldUpdates: FieldUpdateItem[];
  partners: PartnerView[];
  contact: ContactInfo;
  refresh: () => Promise<void>;
}

const staticData = (): Omit<SiteData, 'refresh'> => ({
  completedProjects: COMPLETED_PROJECTS,
  currentProjects: CURRENT_PROJECTS,
  allProjects: [...COMPLETED_PROJECTS, ...CURRENT_PROJECTS],
  fieldUpdates: FIELD_UPDATES,
  partners: PARTNERS,
  contact: DEFAULT_CONTACT,
});

const Ctx = createContext<SiteData | null>(null);

export const SiteDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<Omit<SiteData, 'refresh'>>(staticData);

  const refresh = useCallback(async () => {
    try {
      const [p, u, pa, c] = await Promise.all([
        supabase.from('projects').select('*').order('sort_order').order('created_at'),
        supabase.from('field_updates').select('*').order('created_at', { ascending: false }),
        supabase.from('partners').select('*').order('sort_order').order('created_at'),
        supabase.from('contact_settings').select('*').eq('id', 1).maybeSingle(),
      ]);

      if (p.error || u.error || pa.error) return; // نبقى على البيانات الافتراضية عند أي خطأ

      const contact: ContactInfo = c.data
        ? {
            phone: c.data.phone || DEFAULT_CONTACT.phone,
            whatsapp: c.data.whatsapp || DEFAULT_CONTACT.whatsapp,
            whatsappMessage: c.data.whatsapp_message || DEFAULT_CONTACT.whatsappMessage,
            email: c.data.email || DEFAULT_CONTACT.email,
            address: c.data.address || '',
          }
        : DEFAULT_CONTACT;

      const neverConfigured = !p.data?.length && !u.data?.length && !pa.data?.length;
      if (neverConfigured) {
        setData({ ...staticData(), contact });
        return;
      }

      const projects = (p.data ?? []).map(rowToProject);
      setData({
        completedProjects: projects.filter((x) => x.status === 'completed'),
        currentProjects: projects.filter((x) => x.status === 'current'),
        allProjects: projects,
        fieldUpdates: (u.data ?? []).map(rowToUpdate),
        partners: (pa.data ?? []).map(rowToPartner),
        contact,
      });
    } catch {
      /* نبقى على البيانات الافتراضية */
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const value = useMemo(() => ({ ...data, refresh }), [data, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export const useSiteData = (): SiteData => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSiteData must be used inside SiteDataProvider');
  return v;
};

/* روابط الاتصال والواتساب */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
export const whatsappHref = (number: string, message: string) =>
  `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
