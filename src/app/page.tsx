"use client";

import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";

type Direction = "front" | "left" | "right" | "top" | "bottom";

const DIRECTIONS: { key: Direction; label: string; column: string }[] = [
  { key: "front",  label: "正面", column: "image_url" },
  { key: "left",   label: "左側", column: "image_url_left" },
  { key: "right",  label: "右側", column: "image_url_right" },
  { key: "top",    label: "上面", column: "image_url_top" },
  { key: "bottom", label: "下面", column: "image_url_bottom" },
];

interface DentalModel {
  id: string;
  patient_name: string;
  image_url: string | null;
  image_url_left: string | null;
  image_url_right: string | null;
  image_url_top: string | null;
  image_url_bottom: string | null;
  memo: string | null;
  created_at: string;
}

export default function Home() {
  const [files, setFiles] = useState<Record<Direction, File | null>>({
    front: null, left: null, right: null, top: null, bottom: null,
  });
  const [patientName, setPatientName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [records, setRecords] = useState<DentalModel[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<DentalModel | null>(null);
  const [editingMemo, setEditingMemo] = useState("");
  const [savingMemo, setSavingMemo] = useState(false);

  const fetchRecords = async () => {
    const { data, error } = await supabase
      .from("models")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Fetch error:", error.message);
    } else {
      setRecords(data || []);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  const handleFileChange = (direction: Direction, file: File | null) => {
    setFiles((prev) => ({ ...prev, [direction]: file }));
  };

  const handleUpload = async () => {
    const hasAnyFile = Object.values(files).some((f) => f !== null);
    if (!patientName) return alert("患者名を入力してください");
    if (!hasAnyFile) return alert("少なくとも1枚の写真を選択してください");
    setUploading(true);

    try {
      const urls: Record<string, string | null> = {};

      for (const { key, column } of DIRECTIONS) {
        const file = files[key];
        if (!file) {
          urls[column] = null;
          continue;
        }

        const fileExt = file.name.split(".").pop()?.toLowerCase() ?? "png";
        const fileName = `${crypto.randomUUID()}.${fileExt}`;

        console.log(`[Upload] ${key} → path: ${fileName}`);

        const { error: storageError } = await supabase.storage
          .from("models")
          .upload(fileName, file);

        if (storageError) throw new Error(`${key}のアップロード失敗: ${storageError.message}`);

        const { data: { publicUrl } } = supabase.storage
          .from("models")
          .getPublicUrl(fileName);

        urls[column] = publicUrl;
      }

      const { error: dbError } = await supabase.from("models").insert([{
        patient_name:     patientName,
        image_url:        urls["image_url"]         ?? null,
        image_url_left:   urls["image_url_left"]    ?? null,
        image_url_right:  urls["image_url_right"]   ?? null,
        image_url_top:    urls["image_url_top"]      ?? null,
        image_url_bottom: urls["image_url_bottom"]  ?? null,
      }]);

      if (dbError) throw dbError;

      alert("アップロード成功！");
      setPatientName("");
      setFiles({ front: null, left: null, right: null, top: null, bottom: null });
      fetchRecords();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      alert(`エラーが発生しました: ${message}`);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveMemo = async () => {
    if (!selectedRecord) return;
    setSavingMemo(true);
    try {
      const { error } = await supabase
        .from("models")
        .update({ memo: editingMemo })
        .eq("id", selectedRecord.id);
      if (error) throw error;
      await fetchRecords();
      setSelectedRecord(null);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      alert(`メモの保存に失敗しました: ${message}`);
    } finally {
      setSavingMemo(false);
    }
  };

  const getThumbnail = (item: DentalModel) =>
    item.image_url ?? item.image_url_left ??
    item.image_url_right ?? item.image_url_top ?? item.image_url_bottom ?? null;

  const ImageCell = ({ url, label }: { url: string | null; label: string }) => (
    <div className="flex flex-col items-center">
      <div className="w-24 h-24 rounded-lg overflow-hidden bg-gray-100 border flex items-center justify-center">
        {url ? (
          <img src={url} alt={label} className="w-full h-full object-cover" />
        ) : (
          <span className="text-xs text-gray-400">未撮影</span>
        )}
      </div>
      <span className="text-xs text-gray-500 mt-1">{label}</span>
    </div>
  );

  return (
    <main className="max-w-4xl mx-auto p-6">
      <header className="mb-10 text-center">
        <h1 className="text-3xl font-bold text-blue-600">Dental Model Vault</h1>
        <p className="text-gray-500">歯科模型デジタル管理システム v0.1</p>
      </header>

      {/* 入力エリア */}
      <section className="bg-white p-6 rounded-xl shadow-md border mb-12">
        <h2 className="text-xl font-semibold mb-4 text-gray-700">新規模型登録</h2>
        <input
          type="text"
          placeholder="患者名を入力"
          value={patientName}
          onChange={(e) => setPatientName(e.target.value)}
          className="w-full p-2 border rounded shadow-sm focus:ring-2 focus:ring-blue-400 outline-none mb-4"
        />

        <div className="grid grid-cols-1 gap-3 mb-4">
          {DIRECTIONS.map(({ key, label }) => (
            <div key={key} className="border rounded-lg p-3">
              <p className="text-sm font-medium text-gray-700 mb-2">{label}</p>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleFileChange(key, e.target.files?.[0] ?? null)}
                className="w-full text-sm text-gray-500 file:mr-4 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
              {files[key] && (
                <p className="text-xs text-green-600 mt-1">✓ {files[key]!.name}</p>
              )}
            </div>
          ))}
        </div>

        <button
          onClick={handleUpload}
          disabled={uploading}
          className="w-full bg-blue-600 text-white font-bold py-3 rounded-lg hover:bg-blue-700 transition disabled:bg-gray-400 shadow-md"
        >
          {uploading ? "保存中..." : "クラウドへ保存"}
        </button>
      </section>

      {/* 一覧表示エリア */}
      <section>
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800">登録済み模型一覧</h2>
          <span className="bg-gray-200 px-3 py-1 rounded-full text-sm font-medium text-gray-600">
            {records.length} 件
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
          {records.map((item) => {
            const thumb = getThumbnail(item);
            return (
              <div
                key={item.id}
                className="bg-white rounded-xl shadow-sm border overflow-hidden hover:shadow-lg transition duration-300 cursor-pointer"
                onClick={() => {
                  setSelectedRecord(item);
                  setEditingMemo(item.memo ?? "");
                }}
              >
                <div className="h-48 overflow-hidden bg-gray-100">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={item.patient_name}
                      className="w-full h-full object-cover"
                      onError={(e) => { e.currentTarget.style.display = "none"; }}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm">
                      No Image
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <h3 className="font-bold text-lg text-gray-900 truncate">{item.patient_name}</h3>
                  <p className="text-xs text-gray-400 mt-1">
                    登録日: {new Date(item.created_at).toLocaleDateString()}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {[
                      item.image_url        && "正面",
                      item.image_url_left   && "左側",
                      item.image_url_right  && "右側",
                      item.image_url_top    && "上面",
                      item.image_url_bottom && "下面",
                    ].filter(Boolean).join(" / ")}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {records.length === 0 && !uploading && (
          <div className="text-center py-20 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
            <p className="text-gray-400">登録された歯科模型はまだありません</p>
          </div>
        )}
      </section>

      {/* 詳細表示モーダル */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 overflow-y-auto py-6 px-4"
          onClick={() => setSelectedRecord(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* ヘッダー */}
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-xl font-bold text-gray-800">{selectedRecord.patient_name}</h2>
              <button
                onClick={() => setSelectedRecord(null)}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
                aria-label="閉じる"
              >
                ×
              </button>
            </div>

            {/* 十字グリッド画像レイアウト */}
            <div className="grid grid-cols-3 gap-2 place-items-center mb-6">
              {/* 上段: 空・上面・空 */}
              <div />
              <ImageCell url={selectedRecord.image_url_top} label="上面" />
              <div />

              {/* 中段: 左側・正面・右側 */}
              <ImageCell url={selectedRecord.image_url_left}  label="左側" />
              <ImageCell url={selectedRecord.image_url}       label="正面" />
              <ImageCell url={selectedRecord.image_url_right} label="右側" />

              {/* 下段: 空・下面・空 */}
              <div />
              <ImageCell url={selectedRecord.image_url_bottom} label="下面" />
              <div />
            </div>

            {/* メモ欄 */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">メモ</label>
              <textarea
                value={editingMemo}
                onChange={(e) => setEditingMemo(e.target.value)}
                rows={4}
                className="w-full p-2 border rounded-lg text-sm resize-none focus:ring-2 focus:ring-blue-400 outline-none"
                placeholder="メモを入力..."
              />
            </div>

            {/* フッター */}
            <div className="flex justify-between items-center">
              <p className="text-xs text-gray-400">
                登録日: {new Date(selectedRecord.created_at).toLocaleDateString()}
              </p>
              <button
                onClick={handleSaveMemo}
                disabled={savingMemo}
                className="bg-blue-600 text-white text-sm font-bold px-5 py-2 rounded-lg hover:bg-blue-700 transition disabled:bg-gray-400"
              >
                {savingMemo ? "保存中..." : "保存"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
