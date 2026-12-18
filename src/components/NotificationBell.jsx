import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { supabase } from '../supabaseClient';

export default function NotificationBell({ role = 'citizen' }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  const unreadCount = items.filter((n) => !n.is_read).length;

  async function loadNotifications() {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('target_role', role)
      .order('created_at', { ascending: false })
      .limit(20);

    if (!error && data) {
      setItems(data);
    }
  }

  useEffect(() => {
    let active = true;
    loadNotifications();

    const channelName = `realtime:notifications-${role}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `target_role=eq.${role}`,
        },
        (payload) => {
          if (!active || !payload?.new) return;
          setItems((prev) => {
            if (prev.some((item) => item.id === payload.new.id)) return prev;
            return [payload.new, ...prev].slice(0, 20);
          });
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [role]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  async function markAllAsRead() {
    const unreadIds = items.filter((n) => !n.is_read).map((n) => n.id);
    if (unreadIds.length === 0) return;

    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await supabase.from('notifications').update({ is_read: true }).in('id', unreadIds);
  }

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-800 transition hover:bg-stone-100"
        aria-label="การแจ้งเตือน"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 rounded-2xl border border-stone-200 bg-white p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between border-b border-stone-100 pb-2">
            <span className="text-sm font-bold text-stone-900">การแจ้งเตือน</span>
            <button
              type="button"
              onClick={markAllAsRead}
              className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-stone-900"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              อ่านทั้งหมด
            </button>
          </div>

          {items.length === 0 ? (
            <p className="py-6 text-center text-xs text-stone-500">ยังไม่มีการแจ้งเตือน</p>
          ) : (
            <div className="max-h-72 space-y-1.5 overflow-y-auto">
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    item.is_read
                      ? 'border-stone-100 bg-white text-stone-600'
                      : 'border-red-200 bg-red-50/60 text-stone-900'
                  }`}
                >
                  <p className="font-semibold">{item.title}</p>
                  {item.message && <p className="mt-0.5 text-stone-600">{item.message}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}