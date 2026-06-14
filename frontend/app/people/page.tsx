import { useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  Plus, Users, Pencil, Trash2, Phone, Mail, ChevronDown, Search,
  ShieldCheck, Loader2, Check, X, AtSign, UserPlus, Tag, UserMinus,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Loader from "@/components/ui/Loader";
import Modal from "@/components/ui/Modal";
import Avatar from "@/components/ui/Avatar";
import PageHeader from "@/components/ui/PageHeader";
import Input from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Input";
import GlassCard from "@/components/ui/GlassCard";
import { peopleApi, usersApi } from "@/lib/api";
import type { Person, LinkedUser } from "@/lib/types";
import { formatCurrency, avatarColor, cn } from "@/lib/utils";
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
    if (phone.startsWith(c.code)) return { code: c.code, number: phone.slice(c.code.length).trimStart() };
  }
  if (phone.startsWith("+")) {
    const spaceIdx = phone.indexOf(" ");
    if (spaceIdx > 0) return { code: phone.slice(0, spaceIdx), number: phone.slice(spaceIdx + 1) };
  }
  return { code: "+91", number: phone };
}

// ── Add PayTrack Contact Modal ────────────────────────────────────────────────
type SearchState = "idle" | "searching" | "found" | "notfound";

function AddContactModal({ onClose, onAdded }: { onClose: () => void; onAdded: (p: Person) => void }) {
  const [input, setInput] = useState("");
  const [state, setState] = useState<SearchState>("idle");
  const [foundUser, setFoundUser] = useState<LinkedUser | null>(null);
  const [adding, setAdding] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback((val: string) => {
    const clean = val.toLowerCase().replace(/^@/, "").trim();
    if (!clean || clean.length < 3) { setState("idle"); setFoundUser(null); return; }
    setState("searching");
    setFoundUser(null);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const user = await usersApi.lookupByUsername(clean);
        setFoundUser(user);
        setState("found");
      } catch { setState("notfound"); setFoundUser(null); }
    }, 700);
  }, []);

  async function handleAdd() {
    if (!foundUser) return;
    setAdding(true);
    try {
      const person = await peopleApi.addContact(foundUser.username);
      onAdded(person);
      toast.success(`@${foundUser.username} added to contacts!`);
      onClose();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(msg || "Failed to add contact");
    } finally { setAdding(false); }
  }

  return (
    <div className="p-6 space-y-5">
      <p className="text-sm text-gray-300">
        Search by <span className="text-purple-400 font-medium">@username</span> to add a PayTrack user to your contacts.
      </p>
      <div className="relative">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500"><AtSign size={15} /></span>
        <input
          autoFocus
          value={input}
          onChange={(e) => { setInput(e.target.value); search(e.target.value); }}
          placeholder="username"
          maxLength={30}
          className={cn(
            "w-full bg-bg-hover border rounded-xl pl-10 pr-10 py-3 text-white text-sm placeholder:text-gray-600 outline-none transition-colors",
            state === "found" ? "border-emerald-500/50" : state === "notfound" ? "border-red-500/30" : "border-bg-border focus:border-purple-500/50",
          )}
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          {state === "searching" && <Loader2 size={15} className="text-gray-400 animate-spin" />}
          {state === "found" && <Check size={15} className="text-emerald-400" />}
          {state === "notfound" && <X size={15} className="text-red-400" />}
        </div>
      </div>
      {state === "notfound" && <p className="text-xs text-red-400">No PayTrack user found with that username.</p>}
      {foundUser && state === "found" && (
        <div className="bg-bg-card border border-emerald-500/20 rounded-2xl p-4 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white ring-2 ring-emerald-500/30"
              style={{ backgroundColor: foundUser.avatar_color }}>
              {foundUser.display_name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <p className="font-semibold text-white">{foundUser.display_name}</p>
              <p className="text-sm text-gray-400">@{foundUser.username}</p>
            </div>
          </div>
          <div className="flex gap-3">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-bg-border text-gray-400 text-sm hover:text-white transition-colors">Cancel</button>
            <button
              onClick={handleAdd} disabled={adding}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white text-sm font-semibold transition-all flex items-center justify-center gap-2"
            >
              {adding ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
              {adding ? "Adding…" : "Add to Contacts"}
            </button>
          </div>
        </div>
      )}
      {state === "idle" && (
        <button onClick={onClose} className="w-full py-2.5 rounded-xl border border-bg-border text-gray-400 text-sm hover:text-white transition-colors">Cancel</button>
      )}
    </div>
  );
}

// ── Inline Nickname Editor ────────────────────────────────────────────────────
function NicknameEditor({ person, onSaved }: { person: Person; onSaved: (updated: Person) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(person.nickname ?? "");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function save() {
    setSaving(true);
    try {
      const updated = await peopleApi.setNickname(person.id, value.trim() || null);
      onSaved(updated);
      setEditing(false);
    } catch { toast.error("Failed to save nickname"); }
    finally { setSaving(false); }
  }

  if (!editing) {
    return (
      <button
        onClick={(e) => { e.preventDefault(); setEditing(true); setTimeout(() => inputRef.current?.focus(), 50); }}
        className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-purple-400 transition-colors mt-1 group/nn"
      >
        <Tag size={10} />
        {person.nickname
          ? <span className="text-purple-300 font-medium">{person.nickname}</span>
          : <span className="text-gray-600 group-hover/nn:text-gray-400">Add nickname</span>
        }
        <Pencil size={9} className="opacity-0 group-hover/nn:opacity-60" />
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1 mt-1" onClick={(e) => e.preventDefault()}>
      <Tag size={10} className="text-purple-400 flex-shrink-0" />
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
        placeholder="Nickname…"
        maxLength={40}
        className="flex-1 bg-bg-card border border-purple-500/40 rounded-lg px-2 py-0.5 text-xs text-white outline-none min-w-0"
      />
      {saving
        ? <Loader2 size={12} className="text-gray-400 animate-spin flex-shrink-0" />
        : <>
            <button onClick={save} className="text-emerald-400 hover:text-emerald-300 flex-shrink-0"><Check size={12} /></button>
            <button onClick={() => setEditing(false)} className="text-gray-500 hover:text-gray-300 flex-shrink-0"><X size={12} /></button>
          </>
      }
    </div>
  );
}

interface FormData { name: string; email: string; notes: string; }

export default function PeoplePage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [addContactOpen, setAddContactOpen] = useState(false);
  const [editPerson, setEditPerson] = useState<Person | null>(null);
  const [selectedColor, setSelectedColor] = useState(COLORS[0]);
  const [saving, setSaving] = useState(false);
  const [previewName, setPreviewName] = useState("AB");
  const [removingId, setRemovingId] = useState<number | null>(null);

  // Phone state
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

  useEffect(() => {
    if (!showCountryDrop) return;
    function onMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (dropdownRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setShowCountryDrop(false); setCountrySearch("");
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [showCountryDrop]);

  function openCountryDrop() {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setDropdownPos({ top: rect.bottom + 4, left: rect.left, width: 260 });
    setShowCountryDrop(true); setCountrySearch("");
  }

  function openAdd() {
    setEditPerson(null);
    setSelectedColor(avatarColor(people.length));
    setPreviewName("AB");
    setDialCode("+91"); setPhoneNumber("");
    reset({ name: "", email: "", notes: "" });
    setModalOpen(true);
  }

  function openEdit(p: Person, e: React.MouseEvent) {
    e.preventDefault();
    setEditPerson(p);
    setSelectedColor(p.avatar_color);
    setPreviewName(p.name);
    const parsed = parsePhone(p.phone || "");
    setDialCode(parsed.code); setPhoneNumber(parsed.number);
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
      setModalOpen(false); load();
    } catch { toast.error("Failed to save"); }
    finally { setSaving(false); }
  }

  async function deletePerson(id: number, e: React.MouseEvent) {
    e.preventDefault();
    if (!confirm("Delete this person?")) return;
    await peopleApi.delete(id);
    toast.success("Person deleted"); load();
  }

  async function handleRemoveContact(person: Person, e: React.MouseEvent) {
    e.preventDefault();
    if (!confirm(`Remove ${person.name} from your contacts?`)) return;
    setRemovingId(person.id);
    try {
      await peopleApi.removeContact(person.id);
      setPeople((prev) => prev.filter((p) => p.id !== person.id));
      toast.success("Contact removed");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(msg ?? "Failed to remove contact", { duration: 5000 });
    }
    finally { setRemovingId(null); }
  }

  const netTotal = people.reduce((s, p) => s + p.net_balance, 0);
  const filteredCountries = countrySearch
    ? COUNTRY_CODES.filter((c) => c.name.toLowerCase().includes(countrySearch.toLowerCase()) || c.code.includes(countrySearch))
    : COUNTRY_CODES;
  const selectedCountry = COUNTRY_CODES.find((c) => c.code === dialCode);

  return (
    <div className="p-6 lg:p-8">
      <PageHeader
        title="People"
        subtitle={
          netTotal >= 0
            ? `${people.length} contacts · ${formatCurrency(netTotal)} owed to you`
            : `${people.length} contacts · ${formatCurrency(Math.abs(netTotal))} you owe overall`
        }
        action={
          <div className="flex gap-2">
            <Button variant="secondary" icon={<ShieldCheck size={15} />} onClick={() => setAddContactOpen(true)}>
              Add PayTrack Contact
            </Button>
            <Button icon={<Plus size={16} />} onClick={openAdd}>Add Person</Button>
          </div>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader />
        </div>
      ) : people.length === 0 ? (
        <div className="text-center py-24">
          <Users size={48} className="mx-auto text-gray-700 mb-4" />
          <p className="text-gray-400 font-medium mb-2">No contacts yet</p>
          <p className="text-gray-600 text-sm mb-6">Add friends or family to split payments with</p>
          <div className="flex gap-3 justify-center">
            <Button variant="secondary" icon={<ShieldCheck size={15} />} onClick={() => setAddContactOpen(true)}>Add PayTrack Contact</Button>
            <Button icon={<Plus size={16} />} onClick={openAdd}>Add Person</Button>
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {people.map((person) => (
            <Link key={person.id} to={`/people/${person.id}`}>
              <GlassCard className="hover:shadow-card group cursor-pointer p-5">
                <div className="flex items-start justify-between mb-4">
                  <div className="relative">
                    <Avatar name={person.name} color={person.avatar_color} size="lg" />
                    {person.is_canonical && (
                      <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center ring-2 ring-bg-secondary">
                        <ShieldCheck size={11} className="text-white" />
                      </div>
                    )}
                  </div>
                  <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    {person.is_canonical ? (
                      <button
                        onClick={(e) => handleRemoveContact(person, e)}
                        disabled={removingId === person.id}
                        title="Remove from contacts"
                        className="w-8 h-8 rounded-lg bg-bg-hover hover:bg-red-500/20 flex items-center justify-center text-gray-400 hover:text-red-400 transition-all"
                      >
                        {removingId === person.id ? <Loader2 size={13} className="animate-spin" /> : <UserMinus size={13} />}
                      </button>
                    ) : (
                      <>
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
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-semibold text-white text-lg">{person.name}</h3>
                  {person.is_canonical && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-[10px] font-semibold tracking-wide">
                      <ShieldCheck size={10} /> PayTrack
                    </span>
                  )}
                </div>

                {person.linked_user && (
                  <p className="text-xs text-gray-500 font-medium mt-0.5">@{person.linked_user.username}</p>
                )}

                {/* Inline nickname editor for canonical contacts */}
                {person.is_canonical && (
                  <NicknameEditor
                    person={person}
                    onSaved={(updated) => setPeople((prev) => prev.map((p) => p.id === updated.id ? updated : p))}
                  />
                )}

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

                {person.net_balance > 0.01 ? (
                  <div className="mt-4 p-3 rounded-xl bg-orange-500/10 border border-orange-500/20">
                    <p className="text-xs text-orange-400/80 font-medium">Owes you</p>
                    <p className="text-lg font-bold text-orange-400">{formatCurrency(person.net_balance)}</p>
                  </div>
                ) : person.net_balance < -0.01 ? (
                  <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                    <p className="text-xs text-red-400/80 font-medium">You owe</p>
                    <p className="text-lg font-bold text-red-400">{formatCurrency(Math.abs(person.net_balance))}</p>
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

      {/* Add Local Person Modal */}
      <Modal open={modalOpen} onClose={() => { setModalOpen(false); setShowCountryDrop(false); }} title={editPerson ? "Edit Person" : "Add Person"}>
        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">Avatar Color</p>
            <div className="flex gap-2 flex-wrap">
              {COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setSelectedColor(c)}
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

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-400 uppercase tracking-wider">Phone</label>
            <div className="flex rounded-xl border border-bg-border bg-bg-hover overflow-visible focus-within:border-purple-500/50 transition-colors">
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
            <Button type="button" variant="secondary" className="flex-1" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving} className="flex-1">{editPerson ? "Save Changes" : "Add Person"}</Button>
          </div>
        </form>
      </Modal>

      {/* Add PayTrack Contact Modal */}
      <Modal open={addContactOpen} onClose={() => setAddContactOpen(false)} title="Add PayTrack Contact">
        <AddContactModal
          onClose={() => setAddContactOpen(false)}
          onAdded={(p) => setPeople((prev) => [...prev.filter((x) => x.id !== p.id), p].sort((a, b) => a.name.localeCompare(b.name)))}
        />
      </Modal>

      {/* Country code dropdown */}
      {showCountryDrop && dropdownPos && createPortal(
        <div
          ref={dropdownRef}
          style={{ position: "fixed", top: dropdownPos.top, left: dropdownPos.left, width: dropdownPos.width, zIndex: 9999 }}
          className="bg-bg-secondary border border-bg-border rounded-xl shadow-card overflow-hidden"
        >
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
          <div className="overflow-y-auto max-h-52">
            {filteredCountries.length === 0 ? (
              <p className="text-center text-xs text-gray-500 py-4">No results</p>
            ) : (
              filteredCountries.map((c) => (
                <button
                  key={`${c.flag}-${c.code}-${c.name}`}
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); setDialCode(c.code); setShowCountryDrop(false); setCountrySearch(""); }}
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
