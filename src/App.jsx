import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  FilePlus2,
  Search,
  Map as MapIcon,
  MessageSquare,
  Store,
  PhoneCall,
} from 'lucide-react';
import { supabase } from './supabaseClient';
import NotificationBell from './components/NotificationBell';
import ReceiverDashboard from './components/ReceiverDashboard';
import ReportForm from './components/ReportForm';
import TrackStatus from './components/TrackStatus';
import ComplaintsMap from './components/ComplaintsMap';
import CommunityFeed from './components/CommunityFeed';
import CommunityMarket from './components/CommunityMarket';

const EMERGENCY_CONTACTS = [
  { name: 'สายด่วนฉุกเฉิน / เหตุด่วนเหตุร้าย', phone: '191' },
  { name: 'เจ็บป่วยฉุกเฉิน / กู้ชีพ', phone: '1669' },
  { name: 'แจ้งเหตุเพลิงไหม้ / ดับเพลิง', phone: '199' },
  { name: 'สภ.คลองหลวง (พื้นที่ใกล้เคียง)', phone: '025168018' },
];

export default function App() {
  // เริ่มต้นที่หน้าผู้รับเรื่อง แต่สลับไปใช้ส่วนอื่นได้ครบตามปกติ
  const [activeTab, setActiveTab] = useState('receiver');
  const [categories, setCategories] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [fontScale, setFontScale] = useState(16);

  useEffect(() => {
    refreshAllData();
  }, []);

  useEffect(() => {
    document.documentElement.style.fontSize = `${fontScale}px`;
  }, [fontScale]);

  async function fetchCategories() {
    const { data, error } = await supabase.from('categories').select('*').order('id');
    if (!error && data) setCategories(data);
  }

  async function fetchComplaints() {
    const { data, error } = await supabase
      .from('complaints')
      .select('*, categories(category_name)')
      .order('created_at', { ascending: false });
    if (!error && data) setComplaints(data);
  }

  async function refreshAllData() {
    await Promise.all([fetchCategories(), fetchComplaints()]);
  }

  const stats = useMemo(
    () => ({
      total: complaints.length,
      pending: complaints.filter((c) => c.status === 'pending').length,
      in_progress: complaints.filter((c) => c.status === 'in_progress').length,
      resolved: complaints.filter((c) => c.status === 'resolved').length,
    }),
    [complaints]
  );

  const showStats =
    activeTab === 'receiver' ||
    activeTab === 'report' ||
    activeTab === 'track' ||
    activeTab === 'map';

  const navItems = [
    { id: 'receiver', label: 'ผู้รับเรื่อง', icon: ClipboardCheck },
    { id: 'report', label: 'แจ้งปัญหา', icon: FilePlus2 },
    { id: 'track', label: 'ติดตามสถานะ', icon: Search },
    { id: 'map', label: 'แผนที่', icon: MapIcon },
    { id: 'feed', label: 'ข่าวสารชุมชน', icon: MessageSquare },
    { id: 'market', label: 'ตลาดนัด', icon: Store },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f6f4] text-stone-900">
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-stone-900 sm:text-xl">
              ระบบผู้รับเรื่อง (ผู้ใหญ่บ้าน / ผู้ช่วย)
            </h1>
            <p className="text-xs font-medium text-stone-500">
              กรณีศึกษา หมู่ 9 ตำบลคลองห้า อำเภอคลองหลวง จังหวัดปทุมธานี
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 p-1">
              <span className="px-2 text-xs font-medium text-stone-600">ขนาดตัวอักษร</span>
              <button
                type="button"
                onClick={() => setFontScale(16)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  fontScale === 16 ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-200'
                }`}
              >
                ก
              </button>
              <button
                type="button"
                onClick={() => setFontScale(18)}
                className={`rounded-lg px-2.5 py-1 text-sm font-bold transition ${
                  fontScale === 18 ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-200'
                }`}
              >
                ก+
              </button>
              <button
                type="button"
                onClick={() => setFontScale(20)}
                className={`rounded-lg px-2.5 py-1 text-base font-bold transition ${
                  fontScale === 20 ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-200'
                }`}
              >
                ก++
              </button>
            </div>

            <NotificationBell role="receiver" />
          </div>
        </div>

        <div className="border-t border-stone-100 bg-stone-50/70">
          <nav className="mx-auto grid max-w-6xl grid-cols-2 gap-2 px-4 py-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                    active
                      ? 'border-stone-900 bg-stone-900 text-white shadow-sm'
                      : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400 hover:bg-stone-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-7">
        {showStats && (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-stone-500">เรื่องทั้งหมด</p>
              <p className="mt-1 text-3xl font-bold text-stone-900">{stats.total}</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-stone-500">รอดำเนินการ</p>
              <p className="mt-1 text-3xl font-bold text-stone-800">{stats.pending}</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-stone-500">กำลังแก้ไข</p>
              <p className="mt-1 text-3xl font-bold text-stone-800">{stats.in_progress}</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <p className="text-sm font-medium text-stone-500">เสร็จสิ้นแล้ว</p>
              <p className="mt-1 text-3xl font-bold text-stone-900">{stats.resolved}</p>
            </div>
          </section>
        )}

        {activeTab === 'receiver' && (
          <ReceiverDashboard complaints={complaints} onRefreshAll={refreshAllData} />
        )}

        {activeTab === 'report' && (
          <ReportForm
            categories={categories}
            complaints={complaints}
            onCreated={refreshAllData}
          />
        )}

        {activeTab === 'track' && <TrackStatus />}

        {activeTab === 'map' && <ComplaintsMap complaints={complaints} />}

        {activeTab === 'feed' && <CommunityFeed />}

        {activeTab === 'market' && <CommunityMarket />}
      </main>

      <footer className="mt-10 border-t border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-stone-900">
            <PhoneCall className="h-4 w-4" />
            <span>เบอร์โทรศัพท์ฉุกเฉินและหน่วยงานสำคัญ</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {EMERGENCY_CONTACTS.map((item) => (
              <a
                key={item.phone}
                href={`tel:${item.phone}`}
                className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 transition hover:border-stone-400 hover:bg-stone-100"
              >
                <span className="text-xs font-medium text-stone-700">{item.name}</span>
                <span className="font-mono text-sm font-bold text-stone-900">{item.phone}</span>
              </a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}