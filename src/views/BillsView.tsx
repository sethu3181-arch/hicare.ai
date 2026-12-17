import { useEffect, useMemo, useState } from 'react';
import {
  Receipt,
  Download,
  Plus,
  Search,
  CheckCircle2,
  Building2,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Sparkles,
  Upload,
  Wallet,
} from 'lucide-react';
import type { BillRecord, PatientProfile } from '../types/health';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../lib/LanguageContext';
import {
  getBillPaid,
  getBillRemaining,
  markBillPaid,
  recordBillPayment,
  saveBillRecord,
} from '../services/firestoreService';

interface BillsViewProps {
  profile: PatientProfile;
  bills: BillRecord[];
  onCheckHospitalInbox?: () => Promise<number>;
  sharedBillIds?: Set<string>;
  onPaySharedBill?: (
    billId: string,
    paymentAmount: number,
    receiptNumber?: string,
    paymentDate?: string,
    sourceNote?: string,
  ) => Promise<{ receiptNumber: string; remainingAmount: number }>;
}

interface ScannedBillResult {
  documentType: 'bill' | 'payment_receipt';
  hospitalName: string;
  serviceDescription: string;
  billDate: string;
  totalAmount: number;
  paidAmount: number;
  receiptNumber?: string;
  hospitalBillRef?: string;
  summaryNote: string;
}

export function BillsView({
  profile,
  bills,
  onCheckHospitalInbox,
  sharedBillIds,
  onPaySharedBill,
}: BillsViewProps) {
  const { t, meta } = useLanguage();
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'partial' | 'paid' | 'overdue'>('all');

  // Add / Scan Bill State
  const [hospitalName, setHospitalName] = useState('');
  const [serviceDescription, setServiceDescription] = useState('');
  const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('');
  const [initialPaid, setInitialPaid] = useState('');
  const [hospitalBillRef, setHospitalBillRef] = useState('');
  const [saving, setSaving] = useState(false);

  // AI Scan Bill / Receipt
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ScannedBillResult | null>(null);
  const [applyReceiptBillId, setApplyReceiptBillId] = useState('');
  const [billMsg, setBillMsg] = useState<string | null>(null);
  const [billError, setBillError] = useState<string | null>(null);

  // Partial Payment / Deduct Receipt Inline State
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [payAmountInput, setPayAmountInput] = useState('');
  const [payReceiptInput, setPayReceiptInput] = useState('');
  const [payDateInput, setPayDateInput] = useState(new Date().toISOString().slice(0, 10));
  const [deducting, setDeducting] = useState(false);

  // Hospital Direct Send Link State
  const [hospitalLink, setHospitalLink] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [checkingInbox, setCheckingInbox] = useState(false);

  useEffect(() => {
    let active = true;
    const loadLink = async () => {
      try {
        const res = await apiRequest<{ token: string }>(
          `/api/bills/hospital-link?patientId=${encodeURIComponent(profile.patientId)}&patientName=${encodeURIComponent(profile.fullName)}`,
          { method: 'GET' },
        );
        if (active && res.token) {
          setHospitalLink(`${window.location.origin}/?hospitalSend=${encodeURIComponent(res.token)}`);
        }
      } catch {
        // Ignore transient failure on mount
      }
    };
    void loadLink();
    return () => {
      active = false;
    };
  }, [profile.patientId, profile.fullName]);

  const unpaidOrPartialBills = useMemo(
    () => bills.filter((b) => getBillRemaining(b) > 0),
    [bills],
  );

  const filtered = useMemo(() => {
    return bills.filter((b) => {
      if (statusFilter !== 'all' && b.paymentStatus !== statusFilter) return false;
      if (dateFilter && !b.billDate.startsWith(dateFilter)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !b.hospitalName.toLowerCase().includes(q) &&
          !b.serviceDescription.toLowerCase().includes(q) &&
          !(b.hospitalBillRef ?? '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [bills, statusFilter, dateFilter, search]);

  const totalRemaining = useMemo(
    () => bills.reduce((acc, b) => acc + getBillRemaining(b), 0),
    [bills],
  );
  const totalPaid = useMemo(
    () => bills.reduce((acc, b) => acc + getBillPaid(b), 0),
    [bills],
  );

  const handleCopyHospitalLink = () => {
    if (!hospitalLink) return;
    void navigator.clipboard.writeText(hospitalLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCheckInboxNow = async () => {
    if (!onCheckHospitalInbox) return;
    setCheckingInbox(true);
    setBillMsg(null);
    setBillError(null);
    try {
      const count = await onCheckHospitalInbox();
      setBillMsg(
        count > 0
          ? `Received ${count} new update(s) from the hospital and updated your remaining balance.`
          : 'All caught up — no new hospital bills or receipts waiting.',
      );
    } catch (err) {
      setBillError(err instanceof Error ? err.message : 'Unable to check hospital updates.');
    } finally {
      setCheckingInbox(false);
    }
  };

  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const totalNum = Number(amount);
    const paidNum = Math.max(0, Number(initialPaid) || 0);
    if (!hospitalName.trim() || !serviceDescription.trim() || !Number.isFinite(totalNum) || totalNum <= 0) return;

    setSaving(true);
    setBillError(null);
    try {
      await saveBillRecord(profile.uid, {
        hospitalName: hospitalName.trim(),
        serviceDescription: serviceDescription.trim(),
        billDate,
        amount: totalNum,
        amountPaid: Math.min(totalNum, paidNum),
        currency: 'USD',
        paymentStatus: paidNum >= totalNum ? 'paid' : paidNum > 0 ? 'partial' : 'pending',
        hospitalBillRef: hospitalBillRef.trim() || undefined,
        receiptNumber: paidNum > 0 ? `RCP-${Date.now().toString().slice(-6)}` : undefined,
      });
      setHospitalName('');
      setServiceDescription('');
      setAmount('');
      setInitialPaid('');
      setHospitalBillRef('');
      setScanResult(null);
      setBillMsg('Bill saved with remaining balance calculated.');
    } finally {
      setSaving(false);
    }
  };

  const handleScanBillOrReceipt = async (file: File) => {
    setScanning(true);
    setBillError(null);
    setBillMsg(null);
    setScanResult(null);

    try {
      let fileDataBase64: string | undefined;
      let mimeType: string | undefined = file.type || 'application/octet-stream';
      let textContent: string | undefined;

      if (mimeType.startsWith('text/')) {
        textContent = await file.text();
      } else {
        fileDataBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result || '');
            const idx = raw.indexOf(',');
            resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
          };
          reader.onerror = () => reject(new Error('Could not read uploaded file.'));
          reader.readAsDataURL(file);
        });
      }

      const scanned = await apiRequest<ScannedBillResult>('/api/ai/analyze-bill', {
        body: {
          fileDataBase64,
          mimeType,
          textContent,
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });
      setScanResult(scanned);

      if (scanned.documentType === 'bill') {
        setHospitalName(scanned.hospitalName || '');
        setServiceDescription(scanned.serviceDescription || '');
        if (scanned.billDate) setBillDate(scanned.billDate.slice(0, 10));
        if (scanned.totalAmount > 0) setAmount(String(scanned.totalAmount));
        if (scanned.paidAmount > 0) setInitialPaid(String(scanned.paidAmount));
        if (scanned.hospitalBillRef) setHospitalBillRef(scanned.hospitalBillRef);
        setBillMsg('Bill details filled in below. Review and tap Save Bill Record.');
      } else {
        // Payment receipt detected
        const matched = unpaidOrPartialBills.find(
          (b) =>
            (scanned.hospitalBillRef &&
              b.hospitalBillRef?.toLowerCase() === scanned.hospitalBillRef.toLowerCase()) ||
            b.hospitalName.toLowerCase().includes((scanned.hospitalName || '').toLowerCase()),
        );
        setApplyReceiptBillId(matched?.id ?? unpaidOrPartialBills[0]?.id ?? '');
        setBillMsg('Hospital payment receipt read! Confirm below to deduct the paid amount.');
      }
    } catch (err) {
      setBillError(err instanceof Error ? err.message : 'Could not read that file.');
    } finally {
      setScanning(false);
    }
  };

  const handleApplyScannedReceipt = async () => {
    if (!scanResult) return;
    const targetBill = bills.find((b) => b.id === applyReceiptBillId);
    const paidAmt = scanResult.paidAmount > 0 ? scanResult.paidAmount : scanResult.totalAmount;
    if (!targetBill || paidAmt <= 0) return;

    setDeducting(true);
    try {
      const res =
        sharedBillIds?.has(targetBill.id) && onPaySharedBill
          ? await onPaySharedBill(
              targetBill.id,
              paidAmt,
              scanResult.receiptNumber,
              scanResult.billDate,
              'Scanned hospital receipt',
            )
          : await recordBillPayment(
              profile.uid,
              targetBill,
              paidAmt,
              scanResult.receiptNumber,
              scanResult.billDate,
              'Scanned hospital receipt',
            );
      setScanResult(null);
      setBillMsg(
        `Deducted $${paidAmt.toFixed(2)} using receipt ${res.receiptNumber}. Remaining amount: $${res.remainingAmount.toFixed(2)}.`,
      );
    } finally {
      setDeducting(false);
    }
  };

  const handleDeductPayment = async (bill: BillRecord) => {
    const payNum = Number(payAmountInput);
    if (!Number.isFinite(payNum) || payNum <= 0) return;
    setDeducting(true);
    setBillError(null);
    try {
      const res =
        sharedBillIds?.has(bill.id) && onPaySharedBill
          ? await onPaySharedBill(
              bill.id,
              payNum,
              payReceiptInput.trim() || undefined,
              payDateInput,
            )
          : await recordBillPayment(
              profile.uid,
              bill,
              payNum,
              payReceiptInput.trim() || undefined,
              payDateInput,
            );
      setPayingBillId(null);
      setPayAmountInput('');
      setPayReceiptInput('');
      setBillMsg(
        `Deducted $${payNum.toFixed(2)} (Receipt ${res.receiptNumber}). Remaining to pay: $${res.remainingAmount.toFixed(2)}.`,
      );
    } finally {
      setDeducting(false);
    }
  };

  const handleDownloadReceipt = (bill: BillRecord) => {
    const paid = getBillPaid(bill);
    const remaining = getBillRemaining(bill);
    const receipt = [
      'HEALTHCARE AI — HOSPITAL BILL & RECEIPT STATEMENT',
      '==================================================',
      `Patient: ${profile.fullName} (${profile.patientId})`,
      `Hospital / Provider: ${bill.hospitalName}`,
      `Service: ${bill.serviceDescription}`,
      `Bill Date: ${bill.billDate}`,
      bill.hospitalBillRef ? `Hospital Reference #: ${bill.hospitalBillRef}` : '',
      `Total Bill Amount: ${bill.currency} ${bill.amount.toFixed(2)}`,
      `Total Paid So Far: ${bill.currency} ${paid.toFixed(2)}`,
      `Remaining Balance: ${bill.currency} ${remaining.toFixed(2)}`,
      `Status: ${bill.paymentStatus.toUpperCase()}`,
      `Latest Receipt #: ${bill.receiptNumber ?? 'PENDING'}`,
      bill.paymentNotes ? `\nPayment Receipt Log:\n${bill.paymentNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const blob = new Blob([receipt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Receipt_${bill.billDate}_${bill.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Summary Header Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5">
          <h2 className="text-lg font-bold text-emerald-50">{t.billsTitle}</h2>
          <p className="text-sm text-emerald-300/75 mt-1">{t.billsSubtitle}</p>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-[#07110e]/85 p-5">
          <p className="text-xs text-amber-200/80">Remaining Amount to Pay</p>
          <p className="text-2xl font-bold font-mono-tabular text-amber-300 mt-1">
            ${totalRemaining.toFixed(2)}
          </p>
          <p className="text-[11px] text-emerald-300/65 mt-1">
            Automatically updates as hospital receipts are deducted
          </p>
        </div>
        <div className="rounded-xl border border-emerald-500/25 bg-[#07110e]/85 p-5">
          <p className="text-xs text-emerald-300/75">Total Paid So Far</p>
          <p className="text-2xl font-bold font-mono-tabular text-emerald-300 mt-1">
            ${totalPaid.toFixed(2)}
          </p>
          <p className="text-[11px] text-emerald-300/65 mt-1">
            Across {bills.length} saved hospital bill(s)
          </p>
        </div>
      </div>

      {/* Hospital Direct Send Portal Box */}
      <div className="rounded-xl border border-emerald-400/30 bg-[#06130f]/90 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-emerald-50 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-400" />
            Hospital Direct Send — Receive Bills &amp; Receipts Automatically
          </h3>
          <p className="text-xs text-emerald-200/80 max-w-2xl leading-relaxed">
            Share this secure billing link with your hospital or clinic desk so they can send new bills and payment receipts straight into your account. Every receipt they send deducts the paid amount and shows your remaining balance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!hospitalLink}
            onClick={handleCopyHospitalLink}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedLink ? 'Link Copied!' : 'Copy Hospital Send Link'}
          </button>
          {hospitalLink && (
            <a
              href={hospitalLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-black/40 px-3.5 py-2.5 text-xs font-medium text-emerald-100 hover:bg-emerald-500/15"
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
              Open Hospital Send Page
            </a>
          )}
          <button
            type="button"
            disabled={checkingInbox}
            onClick={handleCheckInboxNow}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-black/40 px-3.5 py-2.5 text-xs font-medium text-emerald-100 hover:bg-emerald-500/15 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${checkingInbox ? 'animate-spin' : ''}`} />
            Check for New Bills
          </button>
        </div>
      </div>

      {billError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          {billError}
        </div>
      )}
      {billMsg && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/45 px-4 py-3 text-xs text-emerald-100 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{billMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Scan Hospital Bill/Receipt + Add Bill */}
        <div className="lg:col-span-4 space-y-5">
          {/* AI Bill / Receipt Reader */}
          <div className="rounded-xl border border-emerald-500/25 bg-[#07110e]/85 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-emerald-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              Upload Hospital Bill or Payment Receipt
            </h3>
            <p className="text-emerald-200/75 leading-relaxed">
              Upload a paper photo or PDF from the hospital. We will read the total or deduct a paid receipt automatically.
            </p>
            <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-400/40 bg-black/40 px-4 py-3 text-xs font-medium text-emerald-100 hover:bg-emerald-500/10 cursor-pointer">
              <Upload className="w-4 h-4 text-emerald-400" />
              <span>{scanning ? 'Reading Hospital Paper...' : 'Choose Bill or Receipt (PDF / Photo)'}</span>
              <input
                type="file"
                accept=".pdf,image/*,.txt"
                disabled={scanning}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleScanBillOrReceipt(f);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>

            {scanResult && scanResult.documentType === 'payment_receipt' && (
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 p-3.5 space-y-2.5">
                <p className="font-semibold text-emerald-100">
                  Receipt Detected: ${(scanResult.paidAmount || scanResult.totalAmount).toFixed(2)}
                </p>
                <p className="text-emerald-200/80">{scanResult.summaryNote}</p>
                {unpaidOrPartialBills.length > 0 ? (
                  <>
                    <select
                      value={applyReceiptBillId}
                      onChange={(e) => setApplyReceiptBillId(e.target.value)}
                      className="w-full rounded-lg border border-emerald-500/25 bg-black/60 px-2.5 py-2 text-emerald-50"
                    >
                      {unpaidOrPartialBills.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.hospitalName} — Remaining ${getBillRemaining(b).toFixed(2)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={deducting}
                      onClick={handleApplyScannedReceipt}
                      className="w-full rounded-lg bg-emerald-500 px-3 py-2 font-semibold text-emerald-950 hover:bg-emerald-400 cursor-pointer"
                    >
                      {deducting ? 'Deducting...' : 'Deduct Paid Amount From This Bill'}
                    </button>
                  </>
                ) : (
                  <p className="text-amber-200">No unpaid bills found to deduct from.</p>
                )}
              </div>
            )}
          </div>

          {/* Manual Bill Entry */}
          <form
            onSubmit={handleAddBill}
            className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold text-emerald-100 flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-400" />
              Save a Hospital Bill
            </h3>
            <input
              type="text"
              required
              value={hospitalName}
              onChange={(e) => setHospitalName(e.target.value)}
              placeholder="Hospital or Lab Name"
              className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
            />
            <input
              type="text"
              required
              value={serviceDescription}
              onChange={(e) => setServiceDescription(e.target.value)}
              placeholder="What was the bill for? (e.g., Blood Test)"
              className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
            />
            <input
              type="text"
              value={hospitalBillRef}
              onChange={(e) => setHospitalBillRef(e.target.value)}
              placeholder="Hospital Invoice / Ref # (Optional)"
              className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 font-mono-tabular text-emerald-50"
            />
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-emerald-200/80">Bill Date</span>
                <input
                  type="date"
                  required
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
                />
              </label>
              <label className="space-y-1">
                <span className="text-emerald-200/80">Total Bill ($)</span>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="500.00"
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 font-mono-tabular text-emerald-50"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-emerald-200/80">Amount Already Paid ($) (Optional)</span>
              <input
                type="number"
                step="0.01"
                min={0}
                value={initialPaid}
                onChange={(e) => setInitialPaid(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 font-mono-tabular text-emerald-50"
              />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Bill Record'}
            </button>
          </form>
        </div>

        {/* Right: Bills List with Remaining Balances & Receipt Deductions */}
        <div className="lg:col-span-8 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-emerald-400/70 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search hospital, service, or invoice #..."
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 pl-8 pr-3 py-1.5 text-xs text-emerald-50"
              />
            </div>
            <input
              type="month"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-1.5 text-xs text-emerald-50"
            />
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-black/40 border border-emerald-500/20 text-xs">
              {(['all', 'pending', 'partial', 'paid', 'overdue'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md capitalize cursor-pointer ${
                    statusFilter === st ? 'bg-emerald-500 text-emerald-950 font-semibold' : 'text-emerald-200'
                  }`}
                >
                  {st === 'partial' ? 'Part Paid' : st}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-emerald-300/60">
              <Receipt className="w-7 h-7 text-emerald-400/50 mx-auto mb-2" />
              No bills match the current filter.
            </div>
          ) : (
            <div className="space-y-3.5">
              {filtered.map((bill) => {
                const paid = getBillPaid(bill);
                const remaining = getBillRemaining(bill);
                const isFullyPaid = bill.paymentStatus === 'paid' || remaining <= 0;
                const receiptLines = (bill.paymentNotes ?? '')
                  .split('\n')
                  .map((l) => l.trim())
                  .filter(Boolean);

                return (
                  <div
                    key={bill.id}
                    className="rounded-xl border border-emerald-500/20 bg-black/40 p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-emerald-50">{bill.hospitalName}</p>
                          {bill.sentByHospital && (
                            <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                              Sent by Hospital
                            </span>
                          )}
                          {bill.hospitalBillRef && (
                            <span className="font-mono-tabular text-[11px] text-emerald-300/70">
                              Ref: {bill.hospitalBillRef}
                            </span>
                          )}
                        </div>
                        <p className="text-emerald-200/80">{bill.serviceDescription}</p>
                        <p className="font-mono-tabular text-[11px] text-emerald-300/65">
                          Date: {bill.billDate} {bill.receiptNumber ? `· Latest Receipt: ${bill.receiptNumber}` : ''}
                        </p>
                      </div>

                      {/* Remaining / Paid / Total Numbers */}
                      <div className="grid grid-cols-3 gap-3 rounded-xl border border-emerald-500/15 bg-[#050d0a] px-3.5 py-2.5 text-right shrink-0">
                        <div>
                          <p className="text-[10px] text-emerald-300/65">Total</p>
                          <p className="font-mono-tabular font-semibold text-emerald-100">
                            ${bill.amount.toFixed(2)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-emerald-300/65">Paid</p>
                          <p className="font-mono-tabular font-semibold text-emerald-300">
                            ${paid.toFixed(2)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-amber-200/80">Remaining</p>
                          <p
                            className={`font-mono-tabular font-bold ${
                              remaining > 0 ? 'text-amber-300' : 'text-emerald-400'
                            }`}
                          >
                            ${remaining.toFixed(2)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Receipt Deduction Log */}
                    {receiptLines.length > 0 && (
                      <div className="rounded-lg border border-emerald-500/15 bg-black/35 p-3 space-y-1">
                        <p className="text-[11px] font-semibold text-emerald-200">
                          Hospital Receipts &amp; Deductions
                        </p>
                        {receiptLines.map((line, i) => (
                          <p key={i} className="font-mono-tabular text-[11px] text-emerald-100/80">
                            {line}
                          </p>
                        ))}
                      </div>
                    )}

                    {/* Inline Deduct Payment Form */}
                    {payingBillId === bill.id && !isFullyPaid ? (
                      <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/25 p-3.5 space-y-2.5">
                        <p className="text-xs font-semibold text-emerald-100">
                          Deduct Paid Amount &amp; Save Hospital Receipt (Remaining: ${remaining.toFixed(2)})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <input
                            type="number"
                            step="0.01"
                            min={0.01}
                            max={remaining}
                            value={payAmountInput}
                            onChange={(e) => setPayAmountInput(e.target.value)}
                            placeholder={`Amount paid (max $${remaining.toFixed(2)})`}
                            className="rounded-lg border border-emerald-500/25 bg-black/50 px-3 py-2 font-mono-tabular text-emerald-50"
                          />
                          <input
                            type="text"
                            value={payReceiptInput}
                            onChange={(e) => setPayReceiptInput(e.target.value)}
                            placeholder="Hospital Receipt # (Optional)"
                            className="rounded-lg border border-emerald-500/25 bg-black/50 px-3 py-2 font-mono-tabular text-emerald-50"
                          />
                          <input
                            type="date"
                            value={payDateInput}
                            onChange={(e) => setPayDateInput(e.target.value)}
                            className="rounded-lg border border-emerald-500/25 bg-black/50 px-3 py-2 text-emerald-50"
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={deducting}
                            onClick={() => handleDeductPayment(bill)}
                            className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 cursor-pointer"
                          >
                            {deducting ? 'Updating...' : 'Deduct & Save Receipt'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPayingBillId(null)}
                            className="rounded-lg border border-emerald-500/25 px-3 py-2 text-xs text-emerald-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span
                          className={`capitalize font-semibold ${
                            isFullyPaid
                              ? 'text-emerald-400'
                              : bill.paymentStatus === 'partial'
                                ? 'text-sky-300'
                                : bill.paymentStatus === 'overdue'
                                  ? 'text-rose-400'
                                  : 'text-amber-300'
                          }`}
                        >
                          {isFullyPaid
                            ? 'Fully Paid'
                            : bill.paymentStatus === 'partial'
                              ? 'Partially Paid'
                              : bill.paymentStatus}
                        </span>

                        <div className="flex flex-wrap items-center gap-2">
                          {!isFullyPaid && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setPayingBillId(bill.id);
                                  setPayAmountInput(String(remaining));
                                  setPayReceiptInput('');
                                  setPayDateInput(new Date().toISOString().slice(0, 10));
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-emerald-950 hover:bg-emerald-400 cursor-pointer"
                              >
                                <Wallet className="w-3.5 h-3.5" />
                                Pay / Add Receipt
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (sharedBillIds?.has(bill.id) && onPaySharedBill) {
                                    void onPaySharedBill(bill.id, remaining > 0 ? remaining : bill.amount);
                                  } else {
                                    void markBillPaid(profile.uid, bill);
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-400/35 px-2.5 py-1.5 text-[11px] text-emerald-100 hover:bg-emerald-500/30 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Mark Fully Paid
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDownloadReceipt(bill)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 px-2.5 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-500/15 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            Receipt
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
