import React, { useEffect, useRef, useState } from 'react';
import {
  ClipboardCheck,
  Eraser,
  CheckCircle2,
  Megaphone,
  Send,
  Clock,
  UserCheck,
  ImagePlus,
} from 'lucide-react';
import { supabase, uploadComplaintImage } from '../supabaseClient';
import NotificationBell from './NotificationBell';
import BeforeAfterGallery from './BeforeAfterGallery';

const ROLES = [
  'ผู้ใหญ่บ้าน หมู่ 9',
  'ผู้ช่วยผู้ใหญ่บ้าน หมู่ 9',
  'คณะกรรมการหมู่บ้าน หมู่ 9',
];

export default function ReceiverDashboard({ complaints = [], onRefreshAll }) {
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [receiverRole, setReceiverRole] = useState(ROLES[0]);
  const [receiverName, setReceiverName] = useState('');
  const [accepting, setAccepting] = useState(false);

  const [afterImage, setAfterImage] = useState(null);
  const [resolveNotes, setResolveNotes] = useState('');
  const [resolving, setResolving] = useState(false);

  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);

  const [newsRole, setNewsRole] = useState(ROLES[0]);
  const [newsAuthor, setNewsAuthor] = useState('');
  const [newsTag, setNewsTag] = useState('ข่าวสาร');
  const [newsTitle, setNewsTitle] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [postingNews, setPostingNews] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#171717';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, [selectedComplaint]);

  function getPos(e) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function startDraw(e) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasSignature(true);
  }

  function draw(e) {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function stopDraw() {
    setIsDrawing(false);
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  }

  async function handleAcceptComplaint(e) {
    e.preventDefault();
    if (!selectedComplaint) return;
    if (!receiverName.trim()) {
      alert('กรุณากรอกชื่อผู้รับเรื่อง');
      return;
    }
    if (!hasSignature) {
      alert('กรุณาเซ็นชื่อในกรอบลายเซ็นก่อนยืนยันรับเรื่อง');
      return;
    }

    setAccepting(true);
    try {
      const signatureDataUrl = canvasRef.current.toDataURL('image/png');
      const acceptedBy = `${receiverRole} (${receiverName.trim()})`;

      const { error } = await supabase
        .from('complaints')
        .update({
          status: 'in_progress',
          progress_notes: `รับเรื่องแล้วโดย ${acceptedBy}`,
          receiver_name: acceptedBy,
          receiver_signature: signatureDataUrl,
          accepted_at: new Date().toISOString(),
        })
        .eq('id', selectedComplaint.id);

      if (error) throw error;

      await supabase.from('notifications').insert([
        {
          target_role: 'citizen',
          category: 'status_update',
          title: `เรื่อง #${selectedComplaint.ticket_code} รับเรื่องแล้ว`,
          message: `${selectedComplaint.title} — รับเรื่องโดย ${acceptedBy}`,
          ref_id: String(selectedComplaint.ticket_code),
        },
      ]);

      alert(`รับเรื่อง #${selectedComplaint.ticket_code} เรียบร้อยแล้ว`);
      setReceiverName('');
      clearSignature();
      if (onRefreshAll) await onRefreshAll();
      setSelectedComplaint((prev) =>
        prev ? { ...prev, status: 'in_progress', progress_notes: `รับเรื่องแล้วโดย ${acceptedBy}` } : null
      );
    } catch (err) {
      alert(`บันทึกรับเรื่องไม่สำเร็จ: ${err.message}`);
    } finally {
      setAccepting(false);
    }
  }

  async function handleUploadAfterWork(e) {
    e.preventDefault();
    if (!selectedComplaint) return;
    if (!afterImage && !resolveNotes.trim()) {
      alert('กรุณาแนบรูปหลังแก้ไข หรือกรอกหมายเหตุสรุปงาน');
      return;
    }

    setResolving(true);
    try {
      const uploadedUrl = afterImage
        ? await uploadComplaintImage(afterImage, 'progress')
        : selectedComplaint.progress_image || null;

      const updatedNotes =
        resolveNotes.trim() || selectedComplaint.progress_notes || 'ดำเนินการแก้ไขเสร็จสิ้นแล้ว';

      const { error } = await supabase
        .from('complaints')
        .update({
          status: 'resolved',
          progress_image: uploadedUrl,
          progress_notes: updatedNotes,
        })
        .eq('id', selectedComplaint.id);

      if (error) throw error;

      await supabase.from('notifications').insert([
        {
          target_role: 'citizen',
          category: 'status_update',
          title: `เรื่อง #${selectedComplaint.ticket_code} แก้ไขเสร็จสิ้นแล้ว`,
          message: `${selectedComplaint.title} — ${updatedNotes}`,
          ref_id: String(selectedComplaint.ticket_code),
        },
      ]);

      alert('อัปโหลดรูปหลังแก้ไขและปิดงานเรียบร้อยแล้ว');
      setSelectedComplaint((prev) =>
        prev
          ? {
              ...prev,
              status: 'resolved',
              progress_image: uploadedUrl,
              progress_notes: updatedNotes,
            }
          : null
      );
      setAfterImage(null);
      setResolveNotes('');
      if (onRefreshAll) await onRefreshAll();
    } catch (err) {
      alert(`อัปโหลดรูปหลังแก้ไขไม่สำเร็จ: ${err.message}`);
    } finally {
      setResolving(false);
    }
  }

  async function handlePostNews(e) {
    e.preventDefault();
    if (!newsTitle.trim() || !newsContent.trim()) {
      alert('กรุณากรอกหัวข้อและรายละเอียดประกาศ');
      return;
    }

    setPostingNews(true);
    try {
      const authorDisplay = newsAuthor.trim()
        ? `${newsRole} (${newsAuthor.trim()})`
        : newsRole;

      const { error } = await supabase.from('community_posts').insert([
        {
          author_name: authorDisplay,
          author_device: navigator.userAgent,
          is_official: true,
          official_role: newsRole,
          tag: newsTag,
          title: newsTitle.trim(),
          content: newsContent.trim(),
          likes_count: 0,
        },
      ]);

      if (error) throw error;

      await supabase.from('notifications').insert([
        {
          target_role: 'citizen',
          category: 'community_news',
          title: `ประกาศทางการจาก${newsRole} (${newsTag})`,
          message: newsTitle.trim(),
        },
      ]);

      alert('ส่งประกาศข่าวสารชุมชนเรียบร้อยแล้ว');
      setNewsTitle('');
      setNewsContent('');
      setNewsAuthor('');
    } catch (err) {
      alert(`โพสต์ไม่สำเร็จ: ${err.message}`);
    } finally {
      setPostingNews(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-900 text-white">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-stone-900">
              ระบบผู้รับเรื่อง (ผู้ใหญ่บ้าน / ผู้ช่วย)
            </h2>
            <p className="text-xs text-stone-500">หมู่ 9 ตำบลคลองห้า อำเภอคลองหลวง จังหวัดปทุมธานี</p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-stone-600">
          <span>แจ้งเตือนเหตุใหม่</span>
          <NotificationBell role="receiver" />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-stone-900">
            <Clock className="h-4 w-4" />
            <span>รายการแจ้งปัญหา ({complaints.length})</span>
          </div>

          {complaints.length === 0 ? (
            <p className="py-8 text-center text-xs text-stone-500">ยังไม่มีรายการแจ้งปัญหา</p>
          ) : (
            <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
              {complaints.map((item) => {
                const isSelected = selectedComplaint?.id === item.id;
                const isResolved = item.status === 'resolved';
                const isAccepted = item.status !== 'pending';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedComplaint(item);
                      setAfterImage(null);
                      setResolveNotes(item.progress_notes || '');
                      clearSignature();
                    }}
                    className={`w-full rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? 'border-stone-900 bg-stone-50 shadow-xs'
                        : 'border-stone-200 bg-white hover:border-stone-400'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-stone-900">{item.title}</p>
                        <p className="mt-0.5 text-[11px] text-stone-500">
                          รหัส: {item.ticket_code} •{' '}
                          {item.created_at
                            ? new Date(item.created_at).toLocaleString('th-TH')
                            : '-'}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isResolved
                            ? 'bg-emerald-700 text-white'
                            : isAccepted
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isResolved ? 'เสร็จสิ้นแล้ว' : isAccepted ? 'รับเรื่องแล้ว' : 'รอลงชื่อรับเรื่อง'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-stone-900">
            <UserCheck className="h-4 w-4" />
            <span>เซ็นชื่อ / ยืนยันรับเรื่อง &amp; อัปโหลดรูปหลังแก้ไข</span>
          </div>

          {!selectedComplaint ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-50 text-xs text-stone-500">
              กรุณาเลือกเรื่องร้องเรียนจากรายการทางซ้ายเพื่อลงชื่อรับเรื่องหรืออัปโหลดรูปหลังแก้ไข
            </div>
          ) : (
            <div className="space-y-5">
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                <p className="font-bold text-stone-900">
                  #{selectedComplaint.ticket_code} — {selectedComplaint.title}
                </p>
                <p className="mt-1 text-stone-600">{selectedComplaint.description}</p>
                <p className="mt-1 text-stone-500">
                  ผู้แจ้ง: {selectedComplaint.reporter_name || '-'} (
                  {selectedComplaint.reporter_phone || '-'})
                </p>
              </div>

              <BeforeAfterGallery
                beforeImage={selectedComplaint.image_path}
                afterImage={selectedComplaint.progress_image}
                notes={selectedComplaint.progress_notes}
                emptyAfterText="ยังไม่มีรูปหลังแก้ไข"
                compact
              />

              {selectedComplaint.status === 'pending' && (
                <form
                  onSubmit={handleAcceptComplaint}
                  className="space-y-4 border-t border-stone-200 pt-4"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-700">
                        ตำแหน่งผู้รับเรื่อง *
                      </label>
                      <select
                        value={receiverRole}
                        onChange={(e) => setReceiverRole(e.target.value)}
                        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-900 focus:outline-none"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-700">
                        ชื่อผู้รับเรื่อง *
                      </label>
                      <input
                        type="text"
                        required
                        value={receiverName}
                        onChange={(e) => setReceiverName(e.target.value)}
                        placeholder="กรอกชื่อ-นามสกุล"
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-stone-900 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-stone-700">ลายเซ็นดิจิทัล *</label>
                      <button
                        type="button"
                        onClick={clearSignature}
                        className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-stone-900"
                      >
                        <Eraser className="h-3.5 w-3.5" />
                        ล้างลายเซ็น
                      </button>
                    </div>
                    <canvas
                      ref={canvasRef}
                      width={500}
                      height={160}
                      onMouseDown={startDraw}
                      onMouseMove={draw}
                      onMouseUp={stopDraw}
                      onMouseLeave={stopDraw}
                      onTouchStart={startDraw}
                      onTouchMove={draw}
                      onTouchEnd={stopDraw}
                      className="h-36 w-full cursor-crosshair touch-none rounded-xl border border-stone-300 bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={accepting}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-stone-900 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {accepting ? 'กำลังบันทึก...' : 'ยืนยันรับเรื่องและส่งแจ้งเตือน'}
                  </button>
                </form>
              )}

              <form
                onSubmit={handleUploadAfterWork}
                className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                  <ImagePlus className="h-4 w-4" />
                  <span>แนบรูปหลังเสร็จงาน / ปิดงาน</span>
                </div>

                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setAfterImage(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-stone-600 file:mr-3 file:rounded-lg file:border file:border-stone-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-stone-800 hover:file:bg-stone-100"
                />

                <textarea
                  rows={2}
                  value={resolveNotes}
                  onChange={(e) => setResolveNotes(e.target.value)}
                  placeholder="บันทึกผลการดำเนินงาน เช่น ซ่อมไฟส่องสว่างเสร็จเรียบร้อยแล้ว"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs focus:border-stone-900 focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={resolving}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {resolving ? 'กำลังอัปโหลด...' : 'อัปโหลดรูปหลังแก้ไขและแจ้งเตือนเสร็จสิ้น'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-l-4 border-blue-200 border-l-blue-700 bg-blue-50/40 p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-bold text-stone-900">
          <Megaphone className="h-4 w-4 text-blue-700" />
          <span>ประกาศข่าวสารชุมชนทางการ (แจ้งเตือนถึงประชาชนทันที)</span>
        </div>

        <form onSubmit={handlePostNews} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">
                ตำแหน่งผู้ประกาศ *
              </label>
              <select
                value={newsRole}
                onChange={(e) => setNewsRole(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-900 focus:outline-none"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">
                ชื่อผู้ประกาศ (ถ้ามี)
              </label>
              <input
                type="text"
                value={newsAuthor}
                onChange={(e) => setNewsAuthor(e.target.value)}
                placeholder="เช่น นายสมชาย ใจดี"
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">หมวดหมู่ประกาศ</label>
              <select
                value={newsTag}
                onChange={(e) => setNewsTag(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-900 focus:outline-none"
              >
                <option value="ข่าวสาร">ข่าวสาร</option>
                <option value="แจ้งเตือน">แจ้งเตือน</option>
                <option value="พูดคุย">พูดคุย</option>
                <option value="ของหาย">ของหาย</option>
              </select>
            </div>
          </div>

          <input
            type="text"
            required
            value={newsTitle}
            onChange={(e) => setNewsTitle(e.target.value)}
            placeholder="หัวข้อประกาศ เช่น แจ้งปิดปรับปรุงระบบน้ำประปา หมู่ 9"
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-900 focus:outline-none"
          />

          <textarea
            rows={3}
            required
            value={newsContent}
            onChange={(e) => setNewsContent(e.target.value)}
            placeholder="รายละเอียดประกาศ..."
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-900 focus:outline-none"
          />

          <button
            type="submit"
            disabled={postingNews}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {postingNews ? 'กำลังส่งประกาศ...' : 'ส่งประกาศถึงประชาชน'}
          </button>
        </form>
      </div>
    </div>
  );
}