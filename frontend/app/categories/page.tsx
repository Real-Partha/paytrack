"use client";
import { useEffect, useState } from "react";
import { Plus, Tag, Pencil, Trash2 } from "lucide-react";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import GlassCard from "@/components/ui/GlassCard";
import PageHeader from "@/components/ui/PageHeader";
import Input from "@/components/ui/Input";
import Badge from "@/components/ui/Badge";
import { categoriesApi } from "@/lib/api";
import type { Category } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";

const EMOJI_OPTIONS = [
  "🍔","🚗","🛍️","🎬","⚡","🏥","✈️","🛒","🏠","📚","📱","💰",
  "🎮","🍕","☕","💪","🎵","🎁","🔧","💼","🌐","🏋️","🎯","🌮",
];

const COLOR_OPTIONS = [
  "#7c3aed","#ec4899","#06b6d4","#10b981","#f59e0b","#ef4444",
  "#3b82f6","#8b5cf6","#f97316","#14b8a6","#84cc16","#6366f1",
];

interface FormData {
  name: string;
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editCat, setEditCat] = useState<Category | null>(null);
  const [selectedIcon, setSelectedIcon] = useState(EMOJI_OPTIONS[0]);
  const [selectedColor, setSelectedColor] = useState(COLOR_OPTIONS[0]);
  const [saving, setSaving] = useState(false);

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormData>();

  const load = () => categoriesApi.list().then(setCategories).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  function openAdd() {
    setEditCat(null);
    setSelectedIcon(EMOJI_OPTIONS[0]);
    setSelectedColor(COLOR_OPTIONS[0]);
    reset({ name: "" });
    setModalOpen(true);
  }

  function openEdit(c: Category, e: React.MouseEvent) {
    e.stopPropagation();
    setEditCat(c);
    setSelectedIcon(c.icon);
    setSelectedColor(c.color);
    reset({ name: c.name });
    setModalOpen(true);
  }

  async function onSubmit(data: FormData) {
    setSaving(true);
    try {
      const payload = { name: data.name, icon: selectedIcon, color: selectedColor };
      if (editCat) {
        await categoriesApi.update(editCat.id, payload);
        toast.success("Category updated!");
      } else {
        await categoriesApi.create(payload);
        toast.success("Category added!");
      }
      setModalOpen(false);
      load();
    } catch {
      toast.error("Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function deleteCategory(id: number, e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm("Delete this category? Payments will become uncategorized.")) return;
    await categoriesApi.delete(id);
    toast.success("Deleted");
    load();
  }

  const totalSpent = categories.reduce((s, c) => s + c.total_spent, 0);

  return (
    <div className="p-6 lg:p-8">
      <PageHeader
        title="Categories"
        subtitle={`${categories.length} categories · ${formatCurrency(totalSpent)} total tracked`}
        action={<Button icon={<Plus size={16} />} onClick={openAdd}>Add Category</Button>}
      />

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {categories.map((cat) => {
            const pct = totalSpent > 0 ? (cat.total_spent / totalSpent) * 100 : 0;
            return (
              <GlassCard key={cat.id} className="group hover:shadow-card transition-all p-5">
                <div className="flex items-start justify-between mb-4">
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center text-3xl"
                    style={{ backgroundColor: `${cat.color}20`, border: `2px solid ${cat.color}30` }}
                  >
                    {cat.icon}
                  </div>
                  {!cat.is_default && (
                    <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={(e) => openEdit(cat, e)}
                        className="w-7 h-7 rounded-lg bg-bg-hover hover:bg-purple-500/20 flex items-center justify-center text-gray-400 hover:text-purple-400 transition-all"
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        onClick={(e) => deleteCategory(cat.id, e)}
                        className="w-7 h-7 rounded-lg bg-bg-hover hover:bg-red-500/20 flex items-center justify-center text-gray-400 hover:text-red-400 transition-all"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                  {cat.is_default && <Badge color="#6b7280" className="text-[10px]">Default</Badge>}
                </div>

                <h3 className="font-semibold text-white mb-1">{cat.name}</h3>
                <p className="text-lg font-bold tabular" style={{ color: cat.color }}>
                  {formatCurrency(cat.total_spent)}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">{pct.toFixed(1)}% of total</p>

                <div className="mt-3 h-1.5 bg-bg-hover rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{ width: `${pct}%`, backgroundColor: cat.color }}
                  />
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editCat ? "Edit Category" : "Add Category"}>
        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
          {/* Icon picker */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">Icon</p>
            <div className="grid grid-cols-8 gap-2">
              {EMOJI_OPTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setSelectedIcon(emoji)}
                  className={`w-10 h-10 rounded-xl text-xl flex items-center justify-center transition-all ${
                    selectedIcon === emoji
                      ? "bg-purple-600/20 border-2 border-purple-500/60"
                      : "bg-bg-hover border border-bg-border hover:border-gray-600"
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {/* Color picker */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">Color</p>
            <div className="flex flex-wrap gap-2">
              {COLOR_OPTIONS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setSelectedColor(color)}
                  className="w-8 h-8 rounded-full transition-all"
                  style={{
                    backgroundColor: color,
                    outline: selectedColor === color ? `3px solid ${color}` : "none",
                    outlineOffset: "2px",
                  }}
                />
              ))}
            </div>
          </div>

          {/* Preview */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-bg-hover border border-bg-border">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-xl"
              style={{ backgroundColor: `${selectedColor}20` }}
            >
              {selectedIcon}
            </div>
            <div>
              <p className="text-xs text-gray-500">Preview</p>
              <p className="text-sm font-medium" style={{ color: selectedColor }}>
                {/* will show name after typed */}
                Category
              </p>
            </div>
          </div>

          <Input
            label="Name *"
            placeholder="e.g. Entertainment"
            error={errors.name?.message}
            {...register("name", { required: "Name is required" })}
          />

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} className="flex-1">
              {editCat ? "Save Changes" : "Add Category"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
