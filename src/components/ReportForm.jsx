import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Copy, Check, MapPin, Trash2 } from 'lucide-react';
import { supabase, uploadComplaintImage } from '../supabaseClient';
import { STATUS_META, notifyNewComplaint } from '../constants/complaintMeta';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const initialForm = {
  category_id: '',
  custom_category: '',
  title: '',
  description: '',
  location_name: '',
  klong: 'หมู่ 9',
  tambon: 'คลองห้า',
  amphoe: 'คลองหลวง',
  province: 'ปทุมธานี',
  latitude: '',
  longitude: '',
  reporter_name: '',
  reporter_phone: '',
};

function LocationPickerMap({ latitude, longitude, onPick }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initLat =
      latitude !== '' && !Number.isNaN(Number(latitude)) ? Number(latitude) : 14.0373132;
    const initLng =
      longitude !== '' && !Number.isNaN(Number(longitude)) ? Number(longitude) : 100.7308388;

    const map = L.map(containerRef.current).setView([initLat, initLng], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    map.on('click', (e) => {
      const lat = e.latlng.lat.toFixed(8);
      const lng = e.latlng.lng.toFixed(8);
      onPick(lat, lng);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const hasValidCoords =
      latitude !== '' &&
      longitude !== '' &&
      !Number.isNaN(Number(latitude)) &&
      !Number.isNaN(Number(longitude));

    if (!hasValidCoords) {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      return;
    }

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (!markerRef.current) {
      markerRef.current = L.marker([lat, lng]).addTo(map);
    } else {
      markerRef.current.setLatLng([lat, lng]);
    }
    map.setView([lat, lng], Math.max(map.getZoom() || 14, 15));
  }, [latitude, longitude]);

  return (
    <div
      ref={containerRef}
      className="z-0 mt-3 h-56 w-full overflow-hidden rounded-xl border border-neutral-200"
    />
  );
}

export default function ReportForm({ categories = [], complaints = [], onCreated }) {
  const [form, setForm] = useState(initialForm);
  const [reportImage, setReportImage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdTicket, setCreatedTicket] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedRecentId, setCopiedRecentId] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const previewUrl = useMemo(() => {
    if (!reportImage) return null;
    return URL.createObjectURL(reportImage);
  }, [reportImage]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleGetCurrentLocation() {
    if (!navigator.geolocation) {
      alert('เบราว์เซอร์นี้ไม่รองรับการดึงพิกัด GPS');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(8),
          longitude: pos.coords.longitude.toFixed(8),
        }));
        setGpsLoading(false);
      },
      (err) => {
        alert(`ดึงพิกัดไม่สำเร็จ: ${err.message}`);
        setGpsLoading(false);
      },
      { enableHighAccuracy: true }
    );
  }

  async function handleCopyTicket(code) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      alert(`รหัสตั๋ว: ${code}`);
    }
  }

  async function handleCopyRecentTicket(id, code) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedRecentId(id);
      setTimeout(() => setCopiedRecentId(null), 2000);
    } catch {
      alert(`รหัสตั๋ว: ${code}`);
    }
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      alert('กรุณากรอกหัวข้อและรายละเอียดปัญหา');
      return;
    }

    if (!form.reporter_name.trim() || !form.reporter_phone.trim()) {
      alert('กรุณากรอกชื่อผู้แจ้งและเบอร์โทรศัพท์เพื่อยืนยันตัวตน');
      return;
    }

    setSubmitting(true);
    try {
      const ticketCode = String(Math.floor(10000000 + Math.random() * 90000000));
      const uploadedUrl = reportImage
        ? await uploadComplaintImage(reportImage, 'evidence')
        : null;

      const payload = {
        ticket_code: ticketCode,
        category_id: form.category_id ? Number(form.category_id) : null,
        custom_category: form.custom_category.trim() || null,
        title: form.title.trim(),
        description: form.description.trim(),
        location_name: form.location_name.trim() || null,
        klong: 'หมู่ 9',
        tambon: 'คลองห้า',
        amphoe: 'คลองหลวง',
        province: 'ปทุมธานี',
        latitude: form.latitude !== '' ? Number(form.latitude) : null,
        longitude: form.longitude !== '' ? Number(form.longitude) : null,
        image_path: uploadedUrl,
        reporter_name: form.reporter_name.trim(),
        reporter_phone: form.reporter_phone.trim(),
        reporter_device: navigator.userAgent,
        status: 'pending',
      };

      const { data, error } = await supabase
        .from('complaints')
        .insert([payload])
        .select('*, categories(category_name)')
        .single();

      if (error) throw error;

      // ส่งแจ้งเตือนจุดสีแดงเฉพาะฝั่ง "ผู้รับเรื่อง" (ผู้ใหญ่บ้าน/ผู้ช่วย)
      const { error: notiError } = await supabase.from('notifications').insert([
        {
          target_role: 'receiver',
          category: 'new_complaint',
          title: `มีเหตุแจ้งปัญหาใหม่ (#${data.ticket_code})`,
          message: `${data.title}${data.location_name ? ` — ${data.location_name}` : ''}`,
          ref_id: String(data.ticket_code),
        },
      ]);
      if (notiError) {
        console.warn('Notification insert error:', notiError.message);
      }

      if (typeof notifyNewComplaint === 'function') {
        await notifyNewComplaint(data, data.categories?.category_name);
      }

      setCreatedTicket(data);
      setCopiedCode(false);
      setForm(initialForm);
      setReportImage(null);
      if (onCreated) await onCreated();
    } catch (err) {
      alert(err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setSubmitting(false);
    }
  }

  const recentComplaints = complaints.slice(0, 6);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-neutral-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-neutral-900">
          แบบฟอร์มแจ้งปัญหาชุมชน (หมู่ 9 ตำบลคลองห้า)
        </h2>

        {createdTicket && (
          <div className="mb-6 rounded-xl border border-neutral-900 bg-neutral-50 p-4 text-neutral-900">
            <p className="font-semibold">บันทึกเรื่องร้องเรียนสำเร็จ</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-neutral-700">
              <span>รหัสติดตามเรื่องของคุณคือ:</span>
              <span className="rounded border border-neutral-300 bg-white px-2.5 py-0.5 font-mono text-base font-bold text-neutral-900 select-all">
                {createdTicket.ticket_code}
              </span>
              <button
                type="button"
                onClick={() => handleCopyTicket(createdTicket.ticket_code)}
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 hover:bg-neutral-100"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCode ? 'คัดลอกแล้ว' : 'คัดลอก'}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleReportSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                หมวดหมู่ปัญหา
              </label>
              <select
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              >
                <option value="">-- เลือกหมวดหมู่ --</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.category_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                หมวดหมู่อื่นๆ (ระบุเองหากไม่อยู่ในรายการ)
              </label>
              <input
                type="text"
                value={form.custom_category}
                onChange={(e) => setForm({ ...form, custom_category: e.target.value })}
                placeholder="เช่น ต้นไม้กีดขวางทาง"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700">หัวข้อเรื่อง *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="เช่น ไฟทางมืดมาก / ถนนเป็นหลุม"
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700">
              รายละเอียดปัญหา *
            </label>
            <textarea
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="อธิบายรายละเอียดเพิ่มเติม..."
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                ชื่อสถานที่เกิดเหตุ
              </label>
              <input
                type="text"
                value={form.location_name}
                onChange={(e) => setForm({ ...form, location_name: e.target.value })}
                placeholder="เช่น ปากซอยวัด / หน้าโรงเรียน"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                หมู่ / คลอง / ซอย (ล็อกขอบเขต)
              </label>
              <input
                type="text"
                value={form.klong}
                readOnly
                className="w-full cursor-not-allowed rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-sm text-neutral-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">ตำบล/แขวง</label>
              <input
                type="text"
                value={form.tambon}
                readOnly
                className="w-full cursor-not-allowed rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-sm text-neutral-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">อำเภอ/เขต</label>
              <input
                type="text"
                value={form.amphoe}
                readOnly
                className="w-full cursor-not-allowed rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-sm text-neutral-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">จังหวัด</label>
              <input
                type="text"
                value={form.province}
                readOnly
                className="w-full cursor-not-allowed rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-sm text-neutral-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-700">
                พิกัดตำแหน่ง (Latitude / Longitude) — คลิกบนแผนที่เพื่อปักหมุดได้
              </span>
              <button
                type="button"
                onClick={handleGetCurrentLocation}
                disabled={gpsLoading}
                className="flex items-center gap-1 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800"
              >
                <MapPin className="h-3.5 w-3.5" />
                {gpsLoading ? 'กำลังดึงพิกัด...' : 'ดึงพิกัดปัจจุบัน'}
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="number"
                step="any"
                value={form.latitude}
                onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                placeholder="Latitude (เช่น 14.03731320)"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
              <input
                type="number"
                step="any"
                value={form.longitude}
                onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                placeholder="Longitude (เช่น 100.73083880)"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>

            <LocationPickerMap
              latitude={form.latitude}
              longitude={form.longitude}
              onPick={(lat, lng) => setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }))}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                ชื่อผู้แจ้ง * (ต้องระบุตัวตน — คนนอกแจ้งได้)
              </label>
              <input
                type="text"
                required
                value={form.reporter_name}
                onChange={(e) => setForm({ ...form, reporter_name: e.target.value })}
                placeholder="กรุณากรอกชื่อ-นามสกุล"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                เบอร์โทรศัพท์ * (9-10 หลัก)
              </label>
              <input
                type="tel"
                required
                pattern="[0-9]{9,10}"
                value={form.reporter_phone}
                onChange={(e) => setForm({ ...form, reporter_phone: e.target.value })}
                placeholder="เช่น 0812345678"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700">
              แนบรูปภาพหลักฐาน
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setReportImage(e.target.files?.[0] || null)}
              className="block w-full text-xs text-neutral-600 file:mr-4 file:rounded-lg file:border file:border-neutral-300 file:bg-neutral-100 file:px-3.5 py-1.5 file:text-xs file:font-medium file:text-neutral-800 hover:file:bg-neutral-200"
            />

            {previewUrl && (
              <div className="mt-3 flex items-start gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3">
                <img
                  src={previewUrl}
                  alt="ตัวอย่างรูปหลักฐาน"
                  className="h-24 w-32 rounded-lg border border-neutral-200 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setReportImage(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ลบรูปที่เลือก
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-neutral-900 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
          >
            {submitting ? 'กำลังส่งข้อมูล...' : 'ส่งเรื่องร้องเรียน'}
          </button>
        </form>
      </div>

      {/* รายการเรื่องร้องเรียนล่าสุด */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-6">
        <h3 className="mb-3 text-base font-bold text-neutral-900">รายการแจ้งปัญหาล่าสุด</h3>
        {recentComplaints.length === 0 ? (
          <p className="text-sm text-neutral-500">ยังไม่มีรายการแจ้งปัญหาในระบบ</p>
        ) : (
          <div className="divide-y divide-neutral-200">
            {recentComplaints.map((item) => {
              const isCopied = copiedRecentId === item.id;
              return (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyRecentTicket(item.id, item.ticket_code)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-2 py-0.5 font-mono text-xs font-semibold text-neutral-700 transition hover:border-neutral-400 hover:bg-neutral-100 select-text"
                        title="คลิกเพื่อคัดลอกรหัส 8 หลัก"
                      >
                        <span>#{item.ticket_code}</span>
                        {isCopied ? (
                          <>
                            <Check className="h-3 w-3 text-neutral-900" />
                            <span className="font-sans text-[11px] text-neutral-900">
                              คัดลอกแล้ว
                            </span>
                          </>
                        ) : (
                          <Copy className="h-3 w-3 text-neutral-500" />
                        )}
                      </button>
                      <span className="text-sm font-semibold text-neutral-900">{item.title}</span>
                    </div>
                    <p className="mt-1 text-xs text-neutral-500">
                      {item.categories?.category_name || item.custom_category || '-'} •{' '}
                      {item.location_name || '-'}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      STATUS_META[item.status]?.badge || 'bg-neutral-100'
                    }`}
                  >
                    {STATUS_META[item.status]?.label || item.status}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}