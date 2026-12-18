import React, { useEffect, useMemo, useState } from 'react';
import {
  Heart,
  MessageSquare,
  Trash2,
  ImagePlus,
  Send,
  CornerDownRight,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { supabase, uploadComplaintImage } from '../supabaseClient';

const TAGS = ['ทั้งหมด', 'ข่าวสาร', 'แจ้งเตือน', 'พูดคุย', 'ของหาย'];
const OFFICIAL_ROLES = [
  'ผู้ใหญ่บ้าน หมู่ 9',
  'ผู้ช่วยผู้ใหญ่บ้าน หมู่ 9',
  'คณะกรรมการหมู่บ้าน หมู่ 9',
];

function isOfficialPost(post) {
  if (post?.is_official === true) return true;
  const author = String(post?.author_name || '').trim();
  return (
    author.startsWith('ผู้ใหญ่บ้าน') ||
    author.startsWith('ผู้ช่วยผู้ใหญ่บ้าน') ||
    author.startsWith('คณะกรรมการหมู่บ้าน') ||
    Boolean(post?.official_role)
  );
}

export default function CommunityFeed({ variant = 'citizen' }) {
  const isOfficialMode = variant === 'receiver';

  const [posts, setPosts] = useState([]);
  const [commentsByPost, setCommentsByPost] = useState({});
  const [loading, setLoading] = useState(true);
  const [selectedTag, setSelectedTag] = useState('ทั้งหมด');
  const [sourceFilter, setSourceFilter] = useState('all'); // 'all' | 'official' | 'citizen'

  const [officialRole, setOfficialRole] = useState(OFFICIAL_ROLES[0]);
  const [authorName, setAuthorName] = useState('');
  const [authorPhone, setAuthorPhone] = useState('');
  const [tag, setTag] = useState(isOfficialMode ? 'ข่าวสาร' : 'พูดคุย');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [commentDrafts, setCommentDrafts] = useState({});
  const [commentSubmittingId, setCommentSubmittingId] = useState(null);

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
    fetchFeedData();
  }, []);

  async function fetchFeedData() {
    setLoading(true);
    const [postsRes, commentsRes] = await Promise.all([
      supabase.from('community_posts').select('*').order('created_at', { ascending: false }),
      supabase.from('community_comments').select('*').order('created_at', { ascending: true }),
    ]);

    if (!postsRes.error && postsRes.data) {
      setPosts(postsRes.data);
    }

    if (!commentsRes.error && commentsRes.data) {
      const grouped = {};
      commentsRes.data.forEach((c) => {
        if (!grouped[c.post_id]) grouped[c.post_id] = [];
        grouped[c.post_id].push(c);
      });
      setCommentsByPost(grouped);
    }

    setLoading(false);
  }

  async function handleCreatePost(e) {
    e.preventDefault();

    if (isOfficialMode) {
      if (!title.trim() || !content.trim()) {
        alert('กรุณากรอกหัวข้อและรายละเอียดประกาศ');
        return;
      }
    } else if (!authorName.trim() || !authorPhone.trim() || !title.trim() || !content.trim()) {
      alert('กรุณากรอกชื่อผู้โพสต์ เบอร์โทรศัพท์ หัวข้อ และรายละเอียดให้ครบถ้วน');
      return;
    }

    setSubmitting(true);
    try {
      const imageUrl = imageFile ? await uploadComplaintImage(imageFile, 'community') : null;

      const finalAuthorName = isOfficialMode
        ? authorName.trim()
          ? `${officialRole} (${authorName.trim()})`
          : officialRole
        : authorName.trim();

      const payload = {
        author_name: finalAuthorName,
        author_phone: isOfficialMode ? authorPhone.trim() || null : authorPhone.trim(),
        author_device: navigator.userAgent,
        is_official: isOfficialMode,
        official_role: isOfficialMode ? officialRole : null,
        tag,
        title: title.trim(),
        content: content.trim(),
        image_url: imageUrl,
        likes_count: 0,
      };

      const { error } = await supabase.from('community_posts').insert([payload]);
      if (error) throw error;

      await supabase.from('notifications').insert([
        {
          target_role: 'citizen',
          category: 'community_news',
          title: isOfficialMode
            ? `ประกาศทางการจาก${officialRole} (${tag})`
            : `โพสต์ใหม่ในชุมชน (${tag})`,
          message: title.trim(),
        },
      ]);

      setAuthorName('');
      setAuthorPhone('');
      setTag(isOfficialMode ? 'ข่าวสาร' : 'พูดคุย');
      setTitle('');
      setContent('');
      setImageFile(null);
      await fetchFeedData();
    } catch (err) {
      alert(err.message || 'โพสต์ข้อความไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLike(post) {
    const nextLikes = (post.likes_count || 0) + 1;
    setPosts((prev) =>
      prev.map((item) => (item.id === post.id ? { ...item, likes_count: nextLikes } : item))
    );

    const { error } = await supabase
      .from('community_posts')
      .update({ likes_count: nextLikes })
      .eq('id', post.id);

    if (error) {
      await fetchFeedData();
    }
  }

  function updateDraft(postId, field, value) {
    setCommentDrafts((prev) => ({
      ...prev,
      [postId]: {
        name: prev[postId]?.name || '',
        text: prev[postId]?.text || '',
        [field]: value,
      },
    }));
  }

  async function handleAddComment(e, postId) {
    e.preventDefault();
    const draft = commentDrafts[postId] || { name: '', text: '' };
    if (!draft.name.trim() || !draft.text.trim()) {
      alert('กรุณากรอกชื่อและข้อความตอบกลับ');
      return;
    }

    setCommentSubmittingId(postId);
    try {
      const { error } = await supabase.from('community_comments').insert([
        {
          post_id: postId,
          author_name: draft.name.trim(),
          comment_text: draft.text.trim(),
        },
      ]);
      if (error) throw error;

      setCommentDrafts((prev) => ({
        ...prev,
        [postId]: { name: draft.name, text: '' },
      }));
      await fetchFeedData();
    } catch (err) {
      alert(err.message || 'ส่งคอมเมนต์ไม่สำเร็จ');
    } finally {
      setCommentSubmittingId(null);
    }
  }

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      const matchesTag = selectedTag === 'ทั้งหมด' || p.tag === selectedTag;
      if (!matchesTag) return false;
      const official = isOfficialPost(p);
      if (sourceFilter === 'official') return official;
      if (sourceFilter === 'citizen') return !official;
      return true;
    });
  }, [posts, selectedTag, sourceFilter]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div
        className={`rounded-2xl border border-l-4 p-6 ${
          isOfficialMode
            ? 'border-blue-200 border-l-blue-700 bg-blue-50/40'
            : 'border-stone-200 border-l-stone-300 bg-white'
        }`}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isOfficialMode ? (
              <ShieldCheck className="h-5 w-5 text-blue-700" />
            ) : (
              <MessageSquare className="h-5 w-5 text-stone-900" />
            )}
            <h2 className="text-lg font-bold text-stone-900">
              {isOfficialMode
                ? 'ประกาศอย่างเป็นทางการจากผู้นำชุมชน'
                : 'ข่าวสารและพูดคุยชุมชน'}
            </h2>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              isOfficialMode
                ? 'bg-blue-700 text-white'
                : 'border border-stone-200 bg-stone-100 text-stone-700'
            }`}
          >
            {isOfficialMode ? 'โหมดผู้ใหญ่บ้าน / ผู้ช่วย' : 'โหมดประชาชนทั่วไป'}
          </span>
        </div>

        <p className="mb-4 text-xs text-stone-600">
          {isOfficialMode
            ? 'ข้อความที่ส่งจากหน้านี้จะถูกกำกับว่าเป็น "ประกาศทางการ" พร้อมแถบสีน้ำเงินเพื่อแจ้งเตือนประชาชน หมู่ 9 ทันที'
            : 'พื้นที่พูดคุย แจ้งของหาย และแบ่งปันข่าวสารของชาวบ้านในชุมชน (ระบุชื่อและเบอร์โทรเพื่อยืนยันตัวตน)'}
        </p>

        <form onSubmit={handleCreatePost} className="space-y-4">
          {isOfficialMode ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  ตำแหน่งผู้ประกาศ *
                </label>
                <select
                  value={officialRole}
                  onChange={(e) => setOfficialRole(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  {OFFICIAL_ROLES.map((r) => (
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
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="เช่น นายสมชาย ใจดี"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  หมวดหมู่ประกาศ
                </label>
                <select
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="ข่าวสาร">ข่าวสาร</option>
                  <option value="แจ้งเตือน">แจ้งเตือน</option>
                  <option value="พูดคุย">พูดคุย</option>
                  <option value="ของหาย">ของหาย</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  ชื่อผู้โพสต์ *
                </label>
                <input
                  type="text"
                  required
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="เช่น พี่สมชาย ซอย 5"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  เบอร์โทรศัพท์ * (9-10 หลัก)
                </label>
                <input
                  type="tel"
                  required
                  pattern="[0-9]{9,10}"
                  value={authorPhone}
                  onChange={(e) => setAuthorPhone(e.target.value)}
                  placeholder="เช่น 0812345678"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  หมวดหมู่โพสต์
                </label>
                <select
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="พูดคุย">พูดคุย</option>
                  <option value="ข่าวสาร">ข่าวสาร</option>
                  <option value="แจ้งเตือน">แจ้งเตือน</option>
                  <option value="ของหาย">ของหาย</option>
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-700">หัวข้อเรื่อง *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isOfficialMode
                  ? 'เช่น แจ้งปิดปรับปรุงระบบน้ำประปา หมู่ 9 วันพรุ่งนี้'
                  : 'เช่น แจ้งวันตัดน้ำประปา / ตามหาน้องแมวหาย'
              }
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-700">รายละเอียด *</label>
            <textarea
              rows={3}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                isOfficialMode
                  ? 'เขียนประกาศราชการหรือคำชี้แจงถึงประชาชนในหมู่ 9...'
                  : 'เขียนข่าวสารหรือเรื่องที่ต้องการพูดคุยกับคนในชุมชน...'
              }
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100">
              <ImagePlus className="h-4 w-4" />
              <span>{imageFile ? 'เปลี่ยนรูปภาพ' : 'แนบรูปภาพ (ถ้ามี)'}</span>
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
              className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition disabled:opacity-50 ${
                isOfficialMode
                  ? 'bg-blue-700 hover:bg-blue-800'
                  : 'bg-stone-900 hover:bg-stone-800'
              }`}
            >
              <Send className="h-4 w-4" />
              {submitting
                ? 'กำลังส่ง...'
                : isOfficialMode
                  ? 'เผยแพร่ประกาศทางการ'
                  : 'โพสต์ข้อความ'}
            </button>
          </div>

          {previewUrl && (
            <div className="flex items-start gap-3 rounded-xl border border-stone-200 bg-white p-3">
              <img
                src={previewUrl}
                alt="ตัวอย่างรูป"
                className="h-24 w-32 rounded-lg border border-stone-200 object-cover"
              />
              <button
                type="button"
                onClick={() => setImageFile(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                ลบรูป
              </button>
            </div>
          )}
        </form>
      </div>

      {/* ตัวกรองแหล่งที่มา + หมวดหมู่ */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {TAGS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSelectedTag(t)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                selectedTag === t
                  ? 'bg-stone-900 text-white'
                  : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 text-xs">
          <button
            type="button"
            onClick={() => setSourceFilter('all')}
            className={`rounded-lg px-3 py-1 font-medium ${
              sourceFilter === 'all' ? 'bg-stone-900 text-white' : 'text-stone-600'
            }`}
          >
            ทั้งหมด
          </button>
          <button
            type="button"
            onClick={() => setSourceFilter('official')}
            className={`rounded-lg px-3 py-1 font-medium ${
              sourceFilter === 'official' ? 'bg-blue-700 text-white' : 'text-stone-600'
            }`}
          >
            ประกาศทางการ
          </button>
          <button
            type="button"
            onClick={() => setSourceFilter('citizen')}
            className={`rounded-lg px-3 py-1 font-medium ${
              sourceFilter === 'citizen' ? 'bg-stone-900 text-white' : 'text-stone-600'
            }`}
          >
            ชาวบ้าน
          </button>
        </div>
      </div>

      {/* รายการโพสต์ */}
      <div className="space-y-4">
        {loading ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            กำลังโหลดโพสต์...
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            ยังไม่มีโพสต์ในหมวดหมู่นี้
          </div>
        ) : (
          filteredPosts.map((post) => {
            const official = isOfficialPost(post);
            const postComments = commentsByPost[post.id] || [];
            const draft = commentDrafts[post.id] || { name: '', text: '' };

            return (
              <article
                key={post.id}
                className={`space-y-3 rounded-2xl border border-l-4 p-5 transition ${
                  official
                    ? 'border-blue-200 border-l-blue-700 bg-blue-50/40'
                    : 'border-stone-200 border-l-stone-300 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {official ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      ประกาศทางการ
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
                      <Users className="h-3.5 w-3.5" />
                      โพสต์ชาวบ้าน
                    </span>
                  )}
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      official
                        ? 'border-blue-200 bg-white text-blue-800'
                        : 'border-stone-300 bg-white text-stone-800'
                    }`}
                  >
                    {post.tag}
                  </span>
                  <span className="text-xs font-medium text-stone-700">{post.author_name}</span>
                  <span className="text-xs text-stone-400">
                    • {post.created_at ? new Date(post.created_at).toLocaleString('th-TH') : ''}
                  </span>
                </div>

                <h3 className="text-base font-bold text-stone-900">{post.title}</h3>
                <p className="whitespace-pre-line text-sm text-stone-700">{post.content}</p>

                {post.image_url && (
                  <img
                    src={post.image_url}
                    alt={post.title}
                    className="max-h-80 w-full rounded-xl border border-stone-200 object-cover"
                  />
                )}

                <div className="flex items-center gap-3 border-t border-stone-200/70 pt-3">
                  <button
                    type="button"
                    onClick={() => handleLike(post)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-900 hover:text-white"
                  >
                    <Heart className="h-3.5 w-3.5" />
                    ถูกใจ ({post.likes_count || 0})
                  </button>
                  <span className="text-xs text-stone-500">
                    ความคิดเห็น ({postComments.length})
                  </span>
                </div>

                <div className="space-y-2.5 rounded-xl border border-stone-200/80 bg-white/80 p-3.5">
                  {postComments.length > 0 && (
                    <div className="space-y-2">
                      {postComments.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-1.5 font-semibold text-stone-800">
                            <CornerDownRight className="h-3 w-3 text-stone-400" />
                            <span>{c.author_name}</span>
                            <span className="font-normal text-[11px] text-stone-400">
                              {c.created_at
                                ? new Date(c.created_at).toLocaleString('th-TH')
                                : ''}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-line text-stone-700">{c.comment_text}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => handleAddComment(e, post.id)}
                    className="grid gap-2 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => updateDraft(post.id, 'name', e.target.value)}
                      placeholder="ชื่อของคุณ"
                      className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-3"
                    />
                    <input
                      type="text"
                      value={draft.text}
                      onChange={(e) => updateDraft(post.id, 'text', e.target.value)}
                      placeholder="เขียนความคิดเห็นหรืออัปเดต..."
                      className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-7"
                    />
                    <button
                      type="submit"
                      disabled={commentSubmittingId === post.id}
                      className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50 sm:col-span-2"
                    >
                      {commentSubmittingId === post.id ? '...' : 'ตอบกลับ'}
                    </button>
                  </form>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}