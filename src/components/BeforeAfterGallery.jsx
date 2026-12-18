import React from 'react';

export default function BeforeAfterGallery({
  beforeImage,
  afterImage,
  notes,
  emptyAfterText = 'ยังไม่มีรูปหลังแก้ไข',
  compact = false,
}) {
  if (!beforeImage && !afterImage && !notes) return null;

  const heightClass = compact ? 'h-36' : 'h-44';

  return (
    <div className="space-y-3 border-t border-neutral-100 pt-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
          <p className="mb-2 text-xs font-semibold text-neutral-700">ก่อนแก้ไข</p>
          {beforeImage ? (
            <a href={beforeImage} target="_blank" rel="noreferrer">
              <img
                src={beforeImage}
                alt="ก่อนแก้ไข"
                className={`${heightClass} w-full rounded-lg border border-neutral-200 object-cover transition hover:opacity-90`}
              />
            </a>
          ) : (
            <div
              className={`flex ${heightClass} w-full items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-white text-xs text-neutral-400`}
            >
              ไม่มีรูปก่อนแก้ไข
            </div>
          )}
        </div>

        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
          <p className="mb-2 text-xs font-semibold text-neutral-700">หลังแก้ไข</p>
          {afterImage ? (
            <a href={afterImage} target="_blank" rel="noreferrer">
              <img
                src={afterImage}
                alt="หลังแก้ไข"
                className={`${heightClass} w-full rounded-lg border border-neutral-200 object-cover transition hover:opacity-90`}
              />
            </a>
          ) : (
            <div
              className={`flex ${heightClass} w-full items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-white text-xs text-neutral-400`}
            >
              {emptyAfterText}
            </div>
          )}
        </div>
      </div>

      {notes && (
        <div className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700">
          <p className="font-semibold text-neutral-500">บันทึกเจ้าหน้าที่:</p>
          <p className="mt-1 whitespace-pre-line">{notes}</p>
        </div>
      )}
    </div>
  );
}