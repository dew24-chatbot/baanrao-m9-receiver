import React, { useEffect, useMemo, useState } from 'react';
import {
  Store,
  Phone,
  Trash2,
  ImagePlus,
  CheckCircle2,
  Plus,
  MessageCircle,
} from 'lucide-react';
import { supabase, uploadComplaintImage } from '../supabaseClient';

const POST_TYPES = ['ทั้งหมด', 'ขาย', 'รับซื้อ', 'แจกฟรี'];

function formatLineUrl(lineId) {
  const cleaned = String(lineId || '').trim().replace(/^@/, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) {
    return cleaned;
  }
  return `https://line.me/ti/p/~${encodeURIComponent(cleaned)}`;
}

export default function CommunityMarket() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('ทั้งหมด');
  const [showForm, setShowForm] = useState(false);

  const [sellerName, setSellerName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [lineId, setLineId] = useState('');
  const [postType, setPostType] = useState('ขาย');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const previewUrl = useMemo(() => {
    if (!imageFile) return null;
    return URL.createObjectURL(imageFile);
  }, [imageFile]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    fetchItems();
  }, []);

  async function fetchItems() {
    setLoading(true);
    const { data, error } = await supabase
      .from('market_items')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) setItems(data);
    setLoading(false);
  }

  async function handleCreateItem(e) {
    e.preventDefault();
    if (!sellerName.trim() || !contactPhone.trim() || !title.trim()) {
      alert('กรุณากรอกชื่อผู้ลงประกาศ เบอร์ติดต่อ และชื่อสินค้าให้ครบถ้วน');
      return;
    }

    setSubmitting(true);
    try {
      const imageUrl = imageFile ? await uploadComplaintImage(imageFile, 'market') : null;
      const cleanLine = lineId.trim().replace(/^@/, '');
      const noteWithLine = cleanLine
        ? `${description.trim() ? `${description.trim()}\n` : ''}LINE ID: @${cleanLine}`
        : description.trim() || null;

      const finalPrice = postType === 'แจกฟรี' ? 0 : Number(price || 0);

      const { error } = await supabase.from('market_items').insert([
        {
          seller_name: sellerName.trim(),
          contact_phone: contactPhone.trim(),
          seller_phone: contactPhone.trim(),
          seller_device: navigator.userAgent,
          post_type: postType,
          title: title.trim(),
          price: finalPrice,
          description: noteWithLine,
          image_url: imageUrl,
          status: 'available',
        },
      ]);

      if (error) throw error;

      // ส่งแจ้งเตือนจุดสีแดงไปที่กระดิ่งของ "ประชาชน"
      await supabase.from('notifications').insert([
        {
          target_role: 'citizen',
          category: 'market',
          title: `ประกาศตลาดนัดชุมชนใหม่ (${postType})`,
          message: `${title.trim()} — ${
            postType === 'แจกฟรี' || finalPrice === 0
              ? 'ฟรี'
              : `${finalPrice.toLocaleString('th-TH')} บาท`
          }`,
        },
      ]);

      setSellerName('');
      setContactPhone('');
      setLineId('');
      setPostType('ขาย');
      setTitle('');
      setPrice('');
      setDescription('');
      setImageFile(null);
      setShowForm(false);
      await fetchItems();
    } catch (err) {
      alert(err.message || 'ลงประกาศไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleSold(item) {
    const nextStatus = item.status === 'sold' ? 'available' : 'sold';
    const { error } = await supabase
      .from('market_items')
      .update({ status: nextStatus })
      .eq('id', item.id);

    if (error) {
      alert(`อัปเดตสถานะไม่สำเร็จ: ${error.message}`);
      return;
    }
    await fetchItems();
  }

  function extractLineIdFromDescription(desc) {
    const match = String(desc || '').match(/LINE ID:\s*@?([^\s\n]+)/i);
    return match ? match[1] : null;
  }

  const filteredItems = useMemo(() => {
    if (filterType === 'ทั้งหมด') return items;
    return items.filter((item) => item.post_type === filterType);
  }, [items, filterType]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-5">
        <div className="flex items-center gap-2.5">
          <Store className="h-5 w-5 text-stone-900" />
          <div>
            <h2 className="text-lg font-bold text-stone-900">ตลาดนัดชุมชน</h2>
            <p className="text-xs text-stone-500">พื้นที่ซื้อ-ขาย ของกิน ของใช้ และแจกฟรีในชุมชน</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'ปิดฟอร์มลงประกาศ' : 'ลงขาย / ประกาศ'}
        </button>
      </div>

      {showForm && (
        <div className="mx-auto max-w-3xl rounded-2xl border border-stone-200 bg-white p-6">
          <h3 className="mb-4 text-base font-bold text-stone-900">รายละเอียดประกาศสินค้า</h3>
          <form onSubmit={handleCreateItem} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">ประเภท</label>
                <select
                  value={postType}
                  onChange={(e) => setPostType(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="ขาย">ขาย</option>
                  <option value="รับซื้อ">รับซื้อ</option>
                  <option value="แจกฟรี">แจกฟรี</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  ชื่อผู้ลงประกาศ *
                </label>
                <input
                  type="text"
                  required
                  value={sellerName}
                  onChange={(e) => setSellerName(e.target.value)}
                  placeholder="เช่น ร้านป้าแดง"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  เบอร์ติดต่อ * (9-10 หลัก)
                </label>
                <input
                  type="tel"
                  required
                  pattern="[0-9]{9,10}"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="เช่น 0812345678"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">LINE ID</label>
                <input
                  type="text"
                  value={lineId}
                  onChange={(e) => setLineId(e.target.value)}
                  placeholder="เช่น pa_daeng5"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  ชื่อสินค้า / สิ่งของ *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น ผักสวนครัวปลอดสาร / จักรยานมือสอง"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">ราคา (บาท)</label>
                <input
                  type="number"
                  min="0"
                  disabled={postType === 'แจกฟรี'}
                  value={postType === 'แจกฟรี' ? '0' : price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">
                รายละเอียดเพิ่มเติม
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="จุดนัดรับ สภาพสินค้า หรือเวลาที่สะดวกติดต่อ..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100">
                <ImagePlus className="h-4 w-4" />
                <span>{imageFile ? 'เปลี่ยนรูปสินค้า' : 'แนบรูปสินค้า'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                />
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-stone-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
              >
                {submitting ? 'กำลังบันทึก...' : 'ลงประกาศ'}
              </button>
            </div>

            {previewUrl && (
              <div className="flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3">
                <img
                  src={previewUrl}
                  alt="ตัวอย่างรูปสินค้า"
                  className="h-24 w-32 rounded-lg border border-stone-200 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImageFile(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ลบรูป
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {POST_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilterType(t)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              filterType === t
                ? 'bg-stone-900 text-white'
                : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
          กำลังโหลดรายการสินค้า...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
          ยังไม่มีประกาศในหมวดหมู่นี้
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const isSold = item.status === 'sold';
            const parsedLineId = extractLineIdFromDescription(item.description);
            const lineUrl = formatLineUrl(parsedLineId);

            return (
              <div
                key={item.id}
                className={`flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition ${
                  isSold ? 'opacity-70' : ''
                }`}
              >
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.title}
                    className="h-44 w-full border-b border-stone-100 object-cover"
                  />
                ) : (
                  <div className="flex h-44 w-full items-center justify-center border-b border-stone-100 bg-stone-100 text-xs text-stone-400">
                    ไม่มีรูปภาพ
                  </div>
                )}

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-stone-300 bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-800">
                      {item.post_type}
                    </span>
                    {isSold && (
                      <span className="rounded-full bg-stone-900 px-2.5 py-0.5 text-xs font-semibold text-white">
                        ขายแล้ว
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 text-base font-bold text-stone-900">{item.title}</h3>
                  <p className="mt-1 text-lg font-bold text-stone-900">
                    {item.post_type === 'แจกฟรี' || Number(item.price) === 0
                      ? 'ฟรี'
                      : `${Number(item.price).toLocaleString('th-TH')} บาท`}
                  </p>

                  {item.description && (
                    <p className="mt-1.5 whitespace-pre-line text-xs text-stone-600">
                      {item.description}
                    </p>
                  )}

                  <p className="mt-2 text-xs text-stone-500">ผู้ประกาศ: {item.seller_name}</p>

                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                    {item.contact_phone && (
                      <a
                        href={`tel:${item.contact_phone}`}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-stone-900 px-3 py-2 text-xs font-semibold text-white hover:bg-stone-800"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        โทร
                      </a>
                    )}
                    {lineUrl && (
                      <a
                        href={lineUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-900 hover:bg-stone-100"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        ทัก LINE
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleSold(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100"
                      title={isSold ? 'เปลี่ยนเป็นยังมีอยู่' : 'ทำเครื่องหมายว่าขายแล้ว'}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}