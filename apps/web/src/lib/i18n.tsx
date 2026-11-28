'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type Lang = 'en' | 'ar';

// English UI text -> Arabic. Text without an entry is shown in English.
const AR: Record<string, string> = {
  // navigation
  Home: 'الرئيسية', Dashboard: 'لوحة التحكم', Leads: 'العملاء المحتملون', Accounts: 'الحسابات', Contacts: 'جهات الاتصال', Opportunities: 'الفرص',
  Pipeline: 'مسار المبيعات', Activities: 'الأنشطة', Campaigns: 'الحملات', Products: 'المنتجات', Quotes: 'عروض الأسعار', Reports: 'التقارير',
  Forecast: 'التوقعات', Duplicates: 'التكرارات', Settings: 'الإعدادات', Custom: 'مخصص', Users: 'المستخدمون', 'Roles & permissions': 'الأدوار والصلاحيات',
  Teams: 'الفرق', 'Pipeline stages': 'مراحل المبيعات', 'Custom fields': 'الحقول المخصصة', 'Custom objects': 'الكائنات المخصصة', Workflows: 'سير العمل',
  'Audit log': 'سجل التدقيق', Organization: 'المؤسسة', 'Web forms': 'نماذج الويب', 'Lead queues': 'قوائم توزيع العملاء', 'Email templates': 'قوالب البريد',
  Profile: 'الملف الشخصي', 'Sign out': 'تسجيل الخروج', Notifications: 'الإشعارات', 'Mark all read': 'تحديد الكل كمقروء', 'View all': 'عرض الكل', 'Nothing yet': 'لا شيء بعد',
  'Search leads, accounts, contacts, opportunities…': 'ابحث في العملاء والحسابات وجهات الاتصال والفرص…', 'No results': 'لا نتائج',
  // actions
  New: 'جديد', Edit: 'تعديل', Delete: 'حذف', Save: 'حفظ', Cancel: 'إلغاء', Close: 'إغلاق', Search: 'بحث', Actions: 'الإجراءات', Add: 'إضافة', Remove: 'إزالة',
  'Import CSV': 'استيراد CSV', 'Export CSV': 'تصدير CSV', Import: 'استيراد', Previous: 'السابق', Next: 'التالي', Convert: 'تحويل', Assign: 'إسناد', Send: 'إرسال',
  'Send email': 'إرسال بريد', Merge: 'دمج', Run: 'تشغيل', Clear: 'مسح', all: 'الكل', Views: 'العروض', 'Save view': 'حفظ العرض', 'New quote': 'عرض سعر جديد',
  'Mark complete': 'وضع علامة مكتمل', Yes: 'نعم', No: 'لا', Loading: 'جارٍ التحميل',
  // singular / labels
  Lead: 'عميل محتمل', Account: 'حساب', Contact: 'جهة اتصال', Opportunity: 'فرصة', Activity: 'نشاط', Campaign: 'حملة', Product: 'منتج', Quote: 'عرض سعر',
  // tabs
  Details: 'التفاصيل', Related: 'ذات صلة', Files: 'الملفات', History: 'السجل', 'Members & performance': 'الأعضاء والأداء', Emails: 'رسائل البريد',
  // fields
  'First name': 'الاسم الأول', 'Last name': 'اسم العائلة', Company: 'الشركة', Email: 'البريد الإلكتروني', Phone: 'الهاتف', Source: 'المصدر', Status: 'الحالة',
  Rating: 'التقييم', Owner: 'المالك', Description: 'الوصف', Name: 'الاسم', Industry: 'القطاع', Website: 'الموقع', 'Annual revenue': 'الإيرادات السنوية',
  Employees: 'الموظفون', Street: 'الشارع', City: 'المدينة', Country: 'الدولة', 'Postal code': 'الرمز البريدي', 'Job title': 'المسمى الوظيفي', Department: 'القسم',
  Amount: 'المبلغ', Currency: 'العملة', Stage: 'المرحلة', 'Prob.': 'الاحتمال', 'Close date': 'تاريخ الإغلاق', 'Expected close date': 'تاريخ الإغلاق المتوقع',
  'Probability %': 'الاحتمال %', Competitors: 'المنافسون', Notes: 'ملاحظات', Subject: 'الموضوع', Type: 'النوع', Priority: 'الأولوية', Due: 'الاستحقاق',
  Reminder: 'تذكير', 'Assigned to': 'مسند إلى', Assignee: 'المسؤول', Budget: 'الميزانية', 'Expected revenue': 'الإيرادات المتوقعة', 'Actual cost': 'التكلفة الفعلية',
  'Start date': 'تاريخ البدء', 'End date': 'تاريخ الانتهاء', Start: 'البدء', 'Target audience': 'الجمهور المستهدف', Price: 'السعر', SKU: 'رمز المنتج', Category: 'الفئة',
  Active: 'نشط', Score: 'النقاط', Created: 'تاريخ الإنشاء', 'Last modified': 'آخر تعديل', 'Parent account': 'الحساب الأم', 'Primary contact': 'جهة الاتصال الرئيسية',
  Password: 'كلمة المرور', Number: 'الرقم', Total: 'الإجمالي', 'Valid until': 'صالح حتى',
  // statuses
  Contacted: 'تم التواصل', Working: 'قيد العمل', Qualified: 'مؤهل', Unqualified: 'غير مؤهل', Converted: 'محوّل', Open: 'مفتوح', 'In Progress': 'قيد التنفيذ',
  Completed: 'مكتمل', Cancelled: 'ملغي', High: 'عالية', Normal: 'عادية', Low: 'منخفضة', Planned: 'مخطط', Draft: 'مسودة', Sent: 'مرسل', Accepted: 'مقبول', Rejected: 'مرفوض',
  Expired: 'منتهي', Task: 'مهمة', Call: 'مكالمة', Meeting: 'اجتماع', 'Follow-up': 'متابعة', Hot: 'ساخن', Warm: 'دافئ', Cold: 'بارد',
  Prospecting: 'استكشاف', Qualification: 'التأهيل', 'Needs Analysis': 'تحليل الاحتياجات', Proposal: 'العرض', Negotiation: 'التفاوض', 'Closed Won': 'مغلقة - ربح', 'Closed Lost': 'مغلقة - خسارة',
  // pages
  'Sign in': 'تسجيل الدخول', 'Create one': 'أنشئ حساباً', 'Forgot password?': 'نسيت كلمة المرور؟', 'No account?': 'ليس لديك حساب؟', 'Create account': 'إنشاء حساب',
  'Create your organization': 'أنشئ مؤسستك', 'Organization name': 'اسم المؤسسة', 'Your name': 'اسمك', 'Or continue with': 'أو تابع باستخدام',
  'Verification code': 'رمز التحقق', 'Recovery code': 'رمز الاسترداد', Verify: 'تحقق', 'Two-factor authentication': 'المصادقة الثنائية',
  'Total leads': 'إجمالي العملاء المحتملين', 'Qualified leads': 'العملاء المؤهلون', 'Open opportunities': 'الفرص المفتوحة', 'Pipeline value': 'قيمة المسار',
  'Won deals': 'الصفقات الرابحة', 'Lost deals': 'الصفقات الخاسرة', 'Pipeline by stage': 'المسار حسب المرحلة', 'Leads by source': 'العملاء حسب المصدر',
  'Upcoming tasks (mine)': 'مهامي القادمة', 'Recent activities': 'الأنشطة الأخيرة', From: 'من', To: 'إلى',
  'Sales pipeline': 'مسار المبيعات', 'Drag cards between stages': 'اسحب البطاقات بين المراحل', 'Table view': 'عرض الجدول',
  Quota: 'الحصة', Closed: 'مغلق', Commit: 'ملتزم', 'Best case': 'أفضل حالة', 'Weighted': 'مرجّح', Attainment: 'نسبة التحقق', Period: 'الفترة',
  'Set quotas': 'تحديد الحصص', 'Sales forecast': 'توقعات المبيعات', Language: 'اللغة', 'Possible duplicates': 'تكرارات محتملة',
  'Base currency': 'العملة الأساسية', 'Exchange rates': 'أسعار الصرف', 'Default VAT %': 'ضريبة القيمة المضافة %',
  Subtotal: 'المجموع الفرعي', Discount: 'الخصم', 'Quote name': 'اسم العرض', Qty: 'الكمية', 'Unit price': 'سعر الوحدة', 'Line total': 'إجمالي البند',
  'No records found': 'لا توجد سجلات', record: 'سجل', records: 'سجلات', page: 'صفحة', of: 'من',
  'You do not have access to this section.': 'ليس لديك صلاحية الوصول إلى هذا القسم.',
};
export const EN_ARABIC_KEYS = AR;

interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: (s: string) => string; dir: 'ltr' | 'rtl' }
const I18nCtx = createContext<Ctx>({ lang: 'en', setLang: () => {}, t: (s) => s, dir: 'ltr' });
export const useI18n = () => useContext(I18nCtx);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');
  useEffect(() => { try { const l = localStorage.getItem('lang'); if (l === 'ar' || l === 'en') setLangState(l); } catch {} }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  const setLang = useCallback((l: Lang) => { setLangState(l); try { localStorage.setItem('lang', l); } catch {} }, []);
  const t = useCallback((s: string) => (lang === 'ar' ? AR[s] || s : s), [lang]);
  return <I18nCtx.Provider value={{ lang, setLang, t, dir: lang === 'ar' ? 'rtl' : 'ltr' }}>{children}</I18nCtx.Provider>;
}

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { lang, setLang } = useI18n();
  return (
    <button type="button" className={`rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 ${className}`}
      onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} title="Language / اللغة">{lang === 'ar' ? 'English' : 'العربية'}</button>
  );
}
