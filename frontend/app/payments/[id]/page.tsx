import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft, Pencil, Trash2, Calendar, Tag, Wallet,
  Users, ImageIcon, Check, StickyNote, FileType, ExternalLink, Eye, User,
} from "lucide-react";
import GlassCard from "@/components/ui/GlassCard";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Avatar from "@/components/ui/Avatar";
import Modal from "@/components/ui/Modal";
import { paymentsApi, imageUrl, billProxyUrl } from "@/lib/api";
import type { Payment } from "@/lib/types";
import { formatCurrency, formatDateTime, getMethodIcon } from "@/lib/utils";

export default function PaymentDetail() {
  const { id } = useParams() as { id: string };
  const navigate = useNavigate();
  const location = useLocation();
  const backTo: string = (location.state as { from?: string })?.from ?? "/payments";
  const backLabel: string = (location.state as { fromLabel?: string })?.fromLabel ?? "Payments";
  const [payment, setPayment] = useState<Payment | null>(null);
  const [loading, setLoading] = useState(true);
  const [imageOpen, setImageOpen] = useState(false);
  const [settlingId, setSettlingId] = useState<number | null>(null);

  useEffect(() => {
    paymentsApi.get(Number(id)).then(setPayment).finally(() => setLoading(false));
  }, [id]);

  async function handleDelete() {
    if (!confirm("Delete this payment permanently?")) return;
    await paymentsApi.delete(Number(id));
    toast.success("Payment deleted");
    navigate(backTo);
  }

  async function toggleSettle(splitId: number, current: boolean) {
    if (!payment) return;
    setSettlingId(splitId);
    try {
      const updated = await paymentsApi.settleSplit(payment.id, splitId, !current);
      setPayment((prev) =>
        prev
          ? { ...prev, splits: prev.splits.map((s) => (s.id === splitId ? { ...s, ...updated } : s)) }
          : prev
      );
      toast.success(updated.is_settled ? "Marked as settled!" : "Marked as unsettled");
    } finally {
      setSettlingId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!payment) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-400">Payment not found</p>
        <Link to={backTo}><Button className="mt-4" variant="secondary">Back to {backLabel.toLowerCase()}</Button></Link>
      </div>
    );
  }

  const totalOwed = payment.splits.filter((s) => !s.is_settled).reduce((a, s) => a + s.amount, 0);
  const totalSettled = payment.splits.filter((s) => s.is_settled).reduce((a, s) => a + s.amount, 0);

  return (
    <div className="p-6 lg:p-8 max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-4">
          <Link to={backTo}>
            <button className="w-9 h-9 rounded-xl bg-bg-hover hover:bg-bg-card border border-bg-border flex items-center justify-center text-gray-400 hover:text-white transition-colors">
              <ArrowLeft size={16} />
            </button>
          </Link>
          <div>
            <h1 className="text-xl font-bold text-white">{payment.description}</h1>
            <p className="text-xs text-gray-500 mt-0.5">{formatDateTime(payment.date)}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {payment.paid_by_me ? (
            <>
              <Link to={`/payments/${payment.id}/edit`}>
                <Button variant="secondary" size="sm" icon={<Pencil size={13} />}>Edit</Button>
              </Link>
              <Button variant="danger" size="sm" icon={<Trash2 size={13} />} onClick={handleDelete}>
                Delete
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bg-hover border border-bg-border text-gray-500 text-xs">
              <Eye size={12} /> View only
            </div>
          )}
        </div>
      </div>

      {/* Amount hero */}
      <GlassCard gradient className="text-center mb-6">
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-4"
          style={{ backgroundColor: `${payment.category_color || "#6b7280"}20` }}
        >
          {payment.category_icon || "💰"}
        </div>
        <p className="text-4xl font-bold text-white tabular">{formatCurrency(payment.amount)}</p>
        <div className="flex items-center justify-center gap-2 mt-3">
          {payment.category_name && (
            <Badge color={payment.category_color}>{payment.category_icon} {payment.category_name}</Badge>
          )}
          {payment.is_split && <Badge color="#06b6d4" dot>Split</Badge>}
        </div>
      </GlassCard>

      {/* Details */}
      <GlassCard className="mb-5 space-y-4">
        {payment.merchant && (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-bg-hover flex items-center justify-center">
              <Tag size={14} className="text-gray-400" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Merchant</p>
              <p className="text-sm font-medium text-white">{payment.merchant}</p>
            </div>
          </div>
        )}

        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-bg-hover flex items-center justify-center">
            <Calendar size={14} className="text-gray-400" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Date</p>
            <p className="text-sm font-medium text-white">{formatDateTime(payment.date)}</p>
          </div>
        </div>

        {payment.payment_method_name && (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-bg-hover flex items-center justify-center">
              <Wallet size={14} className="text-gray-400" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Payment Method</p>
              <p className="text-sm font-medium text-white">
                {getMethodIcon(payment.payment_method_type || "")} {payment.payment_method_name}
              </p>
            </div>
          </div>
        )}

        {payment.notes && (
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-bg-hover flex items-center justify-center mt-0.5">
              <StickyNote size={14} className="text-gray-400" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Notes</p>
              <p className="text-sm text-white">{payment.notes}</p>
            </div>
          </div>
        )}
      </GlassCard>

      {/* Split Section */}
      {!payment.paid_by_me && payment.payer_name && (
        <div className="flex items-center gap-2 px-3 py-2 mb-3 rounded-xl bg-cyan-500/5 border border-cyan-500/15 text-xs text-cyan-400">
          <Eye size={12} /> Paid by <span className="font-semibold ml-1">{payment.payer_name}</span>
          <span className="text-gray-600 ml-1">— view only</span>
        </div>
      )}

      {payment.is_split && payment.splits.length > 0 && (
        <GlassCard className="mb-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-white flex items-center gap-2">
              <Users size={16} className="text-emerald-400" /> Split Details
            </h2>
            <div className="text-right">
              <p className="text-xs text-gray-500">Pending</p>
              <p className="text-sm font-bold text-orange-400">{formatCurrency(totalOwed)}</p>
            </div>
          </div>

          <div className="space-y-3">
            {(() => {
              const allSplits = payment.splits.reduce((s, sp) => s + sp.amount, 0);
              const myShare = payment.amount - allSplits;
              return payment.paid_by_me && myShare > 0.005 ? (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-violet-500/8 border border-violet-500/20">
                  <div className="w-8 h-8 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0">
                    <User size={14} className="text-violet-300" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-violet-200">You (your share)</p>
                    <p className="text-[10px] text-violet-400">already covered — you paid</p>
                  </div>
                  <span className="text-sm font-bold tabular text-violet-300">{formatCurrency(myShare)}</span>
                </div>
              ) : null;
            })()}
            {payment.splits.map((split) => (
              <div
                key={split.id}
                className={`flex items-center gap-3 p-3 rounded-xl transition-all ${split.is_settled ? "bg-emerald-500/5 border border-emerald-500/10" : "bg-bg-hover border border-bg-border"}`}
              >
                <Avatar name={split.person_name} color={split.person_avatar_color} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white">{split.person_name}</p>
                  {split.notes && <p className="text-xs text-gray-500 truncate">{split.notes}</p>}
                </div>
                <span className={`text-sm font-bold tabular ${split.is_settled ? "text-emerald-400" : "text-white"}`}>
                  {formatCurrency(split.amount)}
                </span>
                {payment.paid_by_me && (
                  <button
                    onClick={() => toggleSettle(split.id, split.is_settled)}
                    disabled={settlingId === split.id}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                      split.is_settled
                        ? "bg-emerald-500/20 text-emerald-400 hover:bg-red-500/20 hover:text-red-400"
                        : "bg-bg-card text-gray-500 hover:bg-emerald-500/20 hover:text-emerald-400"
                    }`}
                  >
                    {settlingId === split.id ? (
                      <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Check size={13} />
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>

          {totalSettled > 0 && (
            <div className="pt-3 border-t border-bg-border flex justify-between text-xs">
              <span className="text-gray-500">Settled</span>
              <span className="text-emerald-400 font-medium">{formatCurrency(totalSettled)}</span>
            </div>
          )}
        </GlassCard>
      )}

      {/* Bill Attachment */}
      {payment.bill_image_path && (() => {
        const path = payment.bill_image_path.toLowerCase();
        const isPdf = path.includes(".pdf") || path.startsWith("db:pdf:");
        // All bill access goes through the backend proxy — this ensures PDFs are
        // always served with Content-Disposition:inline regardless of Cloudinary headers.
        const proxyUrl = billProxyUrl(payment.id);
        const fileUrl = imageUrl(payment.bill_image_path);
        return (
          <GlassCard className="mb-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold text-white flex items-center gap-2">
                {isPdf
                  ? <FileType size={16} className="text-red-400" />
                  : <ImageIcon size={16} className="text-orange-400" />}
                {isPdf ? "Bill PDF" : "Bill Image"}
              </h2>
              {isPdf ? (
                <a
                  href={proxyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-medium transition-all"
                >
                  <ExternalLink size={12} /> Open in tab
                </a>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setImageOpen(true)}>
                  View full
                </Button>
              )}
            </div>

            {isPdf ? (
              <>
                {/* Desktop — embed PDF in iframe */}
                <div className="hidden md:block rounded-xl overflow-hidden border border-bg-border bg-bg-card">
                  <iframe
                    src={proxyUrl}
                    title="PDF Bill"
                    className="w-full"
                    style={{ height: "500px", border: "none" }}
                  />
                </div>
                {/* Mobile — iOS Safari cannot render PDFs inside iframes */}
                <a
                  href={proxyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="md:hidden flex items-center justify-center gap-2 w-full py-5 rounded-xl bg-red-500/10 hover:bg-red-500/20 active:bg-red-500/30 border border-red-500/20 text-red-400 font-medium transition-all"
                >
                  <FileType size={18} />
                  Tap to open PDF
                </a>
              </>
            ) : (
              <div
                className="rounded-xl overflow-hidden cursor-pointer"
                onClick={() => setImageOpen(true)}
              >
                <img
                  src={fileUrl}
                  alt="Bill"
                  className="w-full h-48 object-cover hover:scale-105 transition-transform duration-300"
                />
              </div>
            )}
          </GlassCard>
        );
      })()}

      {/* Bill Image Lightbox (images only) */}
      <Modal open={imageOpen} onClose={() => setImageOpen(false)} title="Bill Image" size="lg">
        <div className="p-4">
          <img
            src={imageUrl(payment.bill_image_path!)}
            alt="Bill"
            className="w-full rounded-xl"
          />
        </div>
      </Modal>
    </div>
  );
}
