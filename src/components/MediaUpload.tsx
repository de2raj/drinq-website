"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { uploadMedia } from "@/app/admin/_content/actions";

/** Drop or choose pictures; each one is added to the media library. */
export function MediaUpload() {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [over, setOver] = useState(false);
  const send = async (files: FileList | File[]) => {
    const list = [...files];
    let ok = 0;
    for (const [i, f] of list.entries()) {
      setMsg(`Uploading ${i + 1} of ${list.length}…`);
      const fd = new FormData(); fd.set("file", f);
      const r = await uploadMedia(fd);
      if (r.url) ok++; else setMsg(`${f.name}: ${r.error}`);
    }
    if (ok) setMsg(`${ok} ${ok === 1 ? "picture" : "pictures"} added.`);
    router.refresh();
  };
  return (
    <label className={`mdrop ${over ? "over" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) send(e.dataTransfer.files); }}>
      <input type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && send(e.target.files)} />
      <b>Drop pictures here or click to upload</b>
      <small>JPG, PNG, WebP, GIF or SVG, up to 6 MB each</small>
      {msg && <span className="mmsg">{msg}</span>}
    </label>
  );
}
