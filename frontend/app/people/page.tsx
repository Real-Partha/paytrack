import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Plus, Users, Pencil, Trash2, Phone, Mail, ChevronDown, Search } from "lucide-react";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import Avatar from "@/components/ui/Avatar";
import PageHeader from "@/components/ui/PageHeader";
import Input from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Input";
import GlassCard from "@/components/ui/GlassCard";
import { peopleApi } from "@/lib/api";
import type { Person } from "@/lib/types";
import { formatCurrency, avatarColor } from "@/lib/utils";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";

const COLORS = ["#7c3aed","#ec4899","#06b6d4","#10b981","#f59e0b","#ef4444","#3b82f6","#8b5cf6","#f97316","#14b8a6"];

const COUNTRY_CODES = [
  { code: "+91",  name: "India",           flag: "🇮🇳" },
  { code: "+1",   name: "USA / Canada",    flag: "🇺🇸" },
  { code: "+44",  name: "United Kingdom",  flag: "🇬🇧" },
  { code: "+61",  name: "Australia",       flag: "🇦🇺" },
  { code: "+64",  name: "New Zealand",     flag: "🇳🇿" },
  { code: "+971", name: "UAE",             flag: "🇦🇪" },
  { code: "+966", name: "Saudi Arabia",    flag: "🇸🇦" },
  { code: "+974", name: "Qatar",           flag: "🇶🇦" },
  { code: "+968", name: "Oman",            flag: "🇴🇲" },
  { code: "+973", name: "Bahrain",         flag: "🇧🇭" },
  { code: "+965", name: "Kuwait",          flag: "🇰🇼" },
  { code: "+65",  name: "Singapore",       flag: "🇸🇬" },
  { code: "+60",  name: "Malaysia",        flag: "🇲🇾" },
  { code: "+66",  name: "Thailand",        flag: "🇹🇭" },
  { code: "+62",  name: "Indonesia",       flag: "🇮🇩" },
  { code: "+63",  name: "Philippines",     flag: "🇵🇭" },
  { code: "+84",  name: "Vietnam",         flag: "🇻🇳" },
  { code: "+92",  name: "Pakistan",        flag: "🇵🇰" },
  { code: "+880", name: "Bangladesh",      flag: "🇧🇩" },
  { code: "+94",  name: "Sri Lanka",       flag: "🇱🇰" },
  { code: "+977", name: "Nepal",           flag: "🇳🇵" },
  { code: "+81",  name: "Japan",           flag: "🇯🇵" },
  { code: "+82",  name: "South Korea",     flag: "🇰🇷" },
  { code: "+86",  name: "China",           flag: "🇨🇳" },
  { code: "+852", name: "Hong Kong",       flag: "🇭🇰" },
  { code: "+49",  name: "Germany",         flag: "🇩🇪" },
  { code: "+33",  name: "France",          flag: "🇫🇷" },
  { code: "+39",  name: "Italy",           flag: "🇮🇹" },
  { code: "+34",  name: "Spain",           flag: "🇪🇸" },
  { code: "+31",  name: "Netherlands",     flag: "🇳🇱" },
  { code: "+46",  name: "Sweden",          flag: "🇸🇪" },
  { code: "+47",  name: "Norway",          flag: "🇳🇴" },
  { code: "+45",  name: "Denmark",         flag: "🇩🇰" },
  { code: "+41",  name: "Switzerland",     flag: "🇨🇭" },
  { code: "+7",   name: "Russia",          flag: "🇷🇺" },
  { code: "+55",  name: "Brazil",          flag: "🇧🇷" },
  { code: "+52",  name: "Mexico",          flag: "🇲🇽" },
  { code: "+54",  name: "Argentina",       flag: "🇦🇷" },
  { code: "+27",  name: "South Africa",    flag: "🇿🇦" },
  { code: "+234", name: "Nigeria",         flag: "🇳🇬" },
  { code: "+254", name: "Kenya",           flag: "🇰🇪" },
  { code: "+20",  name: "Egypt",           flag: "🇪🇬" },
];

function parsePhone(phone: string): { code: string; number: string } {
  if (!phone) return { code: "+91", number: "" };
  const sorted = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);
  for (const c of sorted) {
    if (phone.startsWith(c.code)) {
      return { code: c.code, number: phone.slice(c.code.length).trimStart() };
    }
  }
  if (phone.startsWith("+")) {
    const spaceIdx = phone.indexOf(" ");
    if (spaceIdx > 0) return { code: phone.slice(0, spaceIdx), number: phone.slice(spaceIdx + 1) };
  }
  return { code: "+91", number: phone };
}

interface FormData {
  name: string;
  email: string;
  notes: string;
}

export default function PeoplePage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editPerson, setEditPerson] = useState<Person | null>(null);
  const [selectedColor, setSelectedColor] = useState(COLORS[0]);
  const [saving, setSaving] = useState(false);
  const [previewName, setPreviewName] = useState("AB");

  // Phone state — handled separately from react-hook-form
  const [dialCode, setDialCode] = useState("+91");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [showCountryDrop, setShowCountryDrop] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormData>();

  const load = () => peopleApi.list().then(setPeople).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  // Close dropdown on click outside
  useEffect(() => {
    if (!showCountryDrop) return;
    function onMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (dropdownRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setShowCountryDrop(false);
      setCountrySearch("");
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [showCountryDrop]);

  function openCountryDrop() {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setDropdownPos({ top: rect.bottom + 4, left: rect.left, width: 260 });
    setShowCountryDrop(true);
    setCountrySearch("");
  }

  function openAdd() {
    setEditPerson(null);
    setSelectedColor(avatarColor(people.length));
    setPreviewName("AB");
    setDialCode("+91");
    setPhoneNumber("");
    reset({ name: "", email: "", notes: "" });
    setModalOpen(true);
  }

  function openEdit(p: Person, e: React.MouseEvent) {
    e.preventDefault();
    setEditPerson(p);
    setSelectedColor(p.avatar_color);
    setPreviewName(p.name);
    const parsed = parsePhone(p.phone || "");
    setDialCode(parsed.code);
    setPhoneNumber(parsed.number);
    reset({ name: p.name, email: p.email || "", notes: p.notes || "" });
    setModalOpen(true);
  }

  async function onSubmit(data: FormData) {
    setSaving(true);
    try {
      const phone = phoneNumber.trim() ? `${dialCode} ${phoneNumber.trim()}` : "";
      const payload = { ...data, phone: phone || undefined, avatar_color: selectedColor };
      if (editPerson) {
        await peopleApi.update(editPerson.id, payload);
        toast.success("Person updated!");
      } else {
        await peopleApi.create(payload);
        toast.success("Person added!");
      }
      setModalOpen(false);
      load();
    } catch {
      toast.error("Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function deletePerson(id: number, e: React.MouseEvent) {
    e.preventDefault();
    if (!confirm("Delete this person?")) return;
    await peopleApi.delete(id);
    toast.success("Person deleted");
    load();
  }

  const totalOwed = people.reduce((s, p) => s + p.total_owed, 0);

  const filteredCountries = countrySearch
    ? COUNTRY_CODES.filter(
        (c) =>
          c.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
          c.code.includes(countrySearch)
      )
    : COUNTRY_CODES;

  const selectedCountry = COUNTRY_CODES.find((c) => c.code === dialCode);

  return (
    <div className="p-6 lg:p-8">
      <PageHeader
        title="People"
        subtitle={`${people.length} people · ${formatCurrency(totalOwed)} owed to you`}
        action={<Button icon={<Plus size={16} />} onClick={openAdd}>Add Person</Button>}
      />

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : people.length === 0 ? (
        <div className="text-center py-24">
          <Users size={48} className="mx-auto text-gray-700 mb-4" />
          <p className="text-gray-400 font-medium mb-2">No people added yet</p>
          <p className="text-gray-600 text-sm mb-6">Add friends or family to split payments with</p>
          <Button icon={<Plus size={16} />} onClick={openAdd}>Add first person</Button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {people.map((person) => (
            <Link key={person.id} to={`/people/${person.id}`}>
              <GlassCard className="hover:shadow-card group cursor-pointer p-5">
                <div className="flex items-start justify-between mb-4">
                  <Avatar name={person.name} color={person.avatar_color} size="lg" />
                  <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => openEdit(person, e)}
                      className="w-8 h-8 rounded-lg bg-bg-hover hover:bg-purple-500/20 flex items-center justify-center text-gray-400 hover:text-purple-400 transition-all"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      onClick={(e) => deletePerson(person.id, e)}
                      className="w-8 h-8 rounded-lg bg-bg-hover hover:bg-red-500/20 flex items-center justify-center text-gray-400 hover:text-red-400 transition-all"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <h3 className="font-semibold text-white text-lg">{person.name}</h3>
                {person.phone && (
                  <div className="flex items-center gap-2 mt-1.5 text-xs text-gray-500">
                    <Phone size={11} /> {person.phone}
                  </div>
                )}
                {person.email && (
                  <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                    <Mail size={11} /> {person.email}
                  </div>
                )}

                {person.total_owed > 0 ? (
                  <div className="mt-4 p-3 rounded-xl bg-orange-500/10 border border-orange-500/20">
                    <p className="text-xs text-orange-400/80 font-medium">Owes you</p>
                    <p className="text-lg font-bold text-orange-400">{formatCurrency(person.total_owed)}</p>
                  </div>
                ) : (
                  <div className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <p className="text-xs text-emerald-400 font-medium">All settled up ✓</p>
                  </div>
                )}
              </GlassCard>
            </Link>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      <Modal open={modalOpen} onClose={() => { setModalOpen(false); setShowCountryDrop(false); }} title={editPerson ? "Edit Person" : "Add Person"}>
        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
          {/* Avatar Color */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">Avatar Color</p>
            <div className="flex gap-2 flex-wrap">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSelectedColor(c)}
                  className="w-8 h-8 rounded-full transition-all"
                  style={{ backgroundColor: c, outline: selectedColor === c ? `3px solid ${c}` : "none", outlineOffset: "2px" }}
                />
              ))}
            </div>
            <div className="flex items-center gap-3 mt-2">
              <Avatar name={previewName} color={selectedColor} size="md" />
              <p className="text-sm text-gray-400">Preview</p>
            </div>
          </div>

          <Input
            label="Name *"
            placeholder="e.g. Rahul Sharma"
            error={errors.name?.message}
            {...register("name", {
              required: "Name is required",
              onChange: (e) => setPreviewName(e.target.value || "AB"),
            })}
          />

          {/* Phone with country code picker */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-400 uppercase tracking-wider">Phone</label>
            <div className="flex rounded-xl border border-bg-border bg-bg-hover overflow-visible focus-within:border-purple-500/50 transition-colors">
              {/* Country code trigger */}
              <button
                ref={triggerRef}
                type="button"
                onClick={openCountryDrop}
                className="flex items-center gap-1.5 px-3 py-2.5 border-r border-bg-border hover:bg-bg-card transition-colors flex-shrink-0 rounded-l-xl"
              >
                <span className="text-base leading-none">{selectedCountry?.flag ?? "🏳"}</span>
                <span className="text-sm font-medium text-white font-mono">{dialCode}</span>
                <ChevronDown size={12} className="text-gray-500" />
              </button>

              {/* Phone number input */}
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="98765 43210"
                className="flex-1 bg-transparent text-white text-sm px-3 py-2.5 outline-none placeholder:text-gray-600 min-w-0"
              />
            </div>
          </div>

          <Input label="Email" type="email" placeholder="name@email.com" {...register("email")} />
          <Textarea label="Notes" rows={2} placeholder="Any notes..." {...register("notes")} />

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} className="flex-1">
              {editPerson ? "Save Changes" : "Add Person"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Country code dropdown — portaled to body to escape modal overflow */}
      {showCountryDrop && dropdownPos && createPortal(
        <div
          ref={dropdownRef}
          style={{
            position: "fixed",
            top: dropdownPos.top,
            left: dropdownPos.left,
            width: dropdownPos.width,
            zIndex: 9999,
          }}
          className="bg-bg-secondary border border-bg-border rounded-xl shadow-card overflow-hidden"
        >
          {/* Search */}
          <div className="p-2 border-b border-bg-border">
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                autoFocus
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder="Search country or code..."
                className="w-full bg-bg-hover text-white text-xs pl-7 pr-3 py-2 rounded-lg outline-none placeholder:text-gray-600"
              />
            </div>
          </div>
          {/* List */}
          <div className="overflow-y-auto max-h-52">
            {filteredCountries.length === 0 ? (
              <p className="text-center text-xs text-gray-500 py-4">No results</p>
            ) : (
              filteredCountries.map((c) => (
                <button
                  key={`${c.flag}-${c.code}-${c.name}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault(); // prevent blur on the phone input
                    setDialCode(c.code);
                    setShowCountryDrop(false);
                    setCountrySearch("");
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 hover:bg-bg-hover text-left transition-colors ${dialCode === c.code && c.name === (selectedCountry?.name ?? "") ? "bg-purple-500/10" : ""}`}
                >
                  <span className="text-base leading-none flex-shrink-0">{c.flag}</span>
                  <span className="text-sm text-white flex-1 truncate">{c.name}</span>
                  <span className="text-xs text-gray-400 font-mono flex-shrink-0">{c.code}</span>
                </button>
              ))
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
