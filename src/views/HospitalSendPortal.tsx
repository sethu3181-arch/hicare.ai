import { useEffect, useState } from 'react';
import { Building2, CheckCircle2, FileText, Receipt, Send } from 'lucide-react';

interface OpenBillSummary {
  billId: string;
  hospitalBillRef?: string;
  hospitalName: string;
  serviceDescription: string;
  billDate: string;
  amount: number;
  amountPaid: number;
  remainingAmount: number;
  currency: string;
}

interface HospitalSendPortalProps {
  token: string;
}

export function HospitalSendPortal({ token }: HospitalSendPortalProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [patientId, setPatientId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [openBills, setOpenBills] = useState<OpenBillSummary[]>([]);

  const [mode, setMode] = useState<'bill' | 'receipt'>('bill');
  const [hospitalName, setHospitalName] = useState('');
  const [serviceDescription, setServiceDescription] = useState('');
  const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [hospitalBillRef, setHospitalBillRef] = useState('');
  const [targetBillId, setTargetBillId] = useState('');
  const [sending, setSending] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadInfo = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/hospital-portal/info?token=${encodeURIComponent(token)}`);
      const data = (await res.json()) as {
        patientId?: string;
        patientName?: string;
        openBills?: OpenBillSummary[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not verify patient billing link.');
      }
      setPatientId(data.patientId || '');
      setPatientName(data.patientName || 'Patient');
      const list = data.openBills ?? [];
      setOpenBills(list);
      if (list.length > 0 && !targetBillId) {
        setTargetBillId(list[0].billId);
        setHospitalName(list[0].hospitalName);
        setHospitalBillRef(list[0].hospitalBillRef || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open hospital billing portal.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInfo();
  }, [token]);

  const handleSelectOpenBill = (billId: string) => {
    setTargetBillId(billId);
    const found = openBills.find((b) => b.billId === billId);
    if (found) {
      setHospitalName(found.hospitalName);
      setHospitalBillRef(found.hospitalBillRef || '');
      setServiceDescription(found.serviceDescription);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSending(true);
    try {
      const res = await fetch('/api/hospital-portal/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          kind: mode,
          hospitalName: hospitalName.trim(),
          serviceDescription: serviceDescription.trim(),
          billDate,
          amount: mode === 'bill' ? Number(amount) : undefined,
          paidAmount: Number(paidAmount) || 0,
          receiptNumber: receiptNumber.trim() || undefined,
          hospitalBillRef: hospitalBillRef.trim() || undefined,
          targetBillId: mode === 'receipt' ? targetBillId || undefined : undefined,
          currency: 'USD',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        dispatch?: { receiptNumber?: string; hospitalBillRef?: string; amount: number; paidAmount: number };
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send to patient.');
      }

      if (mode === 'bill') {
        setSuccessMsg(
          `Bill sent directly to ${patientName} (${patientId}). Ref: ${data.dispatch?.hospitalBillRef ?? 'Saved'}.`,
        );
        setServiceDescription('');
        setAmount('');
        setPaidAmount('');
        setReceiptNumber('');
        setHospitalBillRef('');
      } else {
        setSuccessMsg(
          `Payment receipt ${data.dispatch?.receiptNumber ?? ''} sent to ${patientName}. Paid amount ($${(
            data.dispatch?.paidAmount ?? 0
          ).toFixed(2)}) will be deducted from their remaining balance.`,
        );
        setPaidAmount('');
        setReceiptNumber('');
      }
      await loadInfo();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send document.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#030706] text-emerald-50 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl border border-emerald-500/30 bg-[#07110e] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-emerald-500/15 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-emerald-50">
                Hospital Billing Desk — Direct Send
              </h1>
              <p className="text-xs text-emerald-300/75">
                Send an itemized bill or payment receipt straight to the patient&apos;s HealthCare AI account
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-emerald-200/80 py-6 text-center">
            Verifying patient billing link...
          </p>
        ) : error && !patientId ? (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-sm text-rose-200">
            {error}
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-emerald-500/20 bg-black/40 p-4 flex items-center justify-between gap-3 text-xs">
              <div>
                <p className="text-emerald-300/70">Patient Name</p>
                <p className="text-sm font-semibold text-emerald-50">{patientName}</p>
              </div>
              <div className="text-right">
                <p className="text-emerald-300/70">HealthCare AI ID</p>
                <p className="text-sm font-mono-tabular font-semibold text-emerald-300">{patientId}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-black/45 border border-emerald-500/20 text-xs">
              <button
                type="button"
                onClick={() => setMode('bill')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg font-semibold cursor-pointer ${
                  mode === 'bill' ? 'bg-emerald-500 text-emerald-950' : 'text-emerald-200'
                }`}
              >
                <FileText className="w-4 h-4" />
                Send New Bill
              </button>
              <button
                type="button"
                onClick={() => setMode('receipt')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg font-semibold cursor-pointer ${
                  mode === 'receipt' ? 'bg-emerald-500 text-emerald-950' : 'text-emerald-200'
                }`}
              >
                <Receipt className="w-4 h-4" />
                Send Payment Receipt
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
                {error}
              </div>
            )}
            {successMsg && (
              <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/45 p-3.5 text-xs text-emerald-100 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              {mode === 'receipt' && openBills.length > 0 && (
                <label className="block space-y-1">
                  <span className="text-emerald-200/85">Select Open Bill to Deduct Payment From</span>
                  <select
                    value={targetBillId}
                    onChange={(e) => handleSelectOpenBill(e.target.value)}
                    className="w-full rounded-lg border border-emerald-500/25 bg-black/60 px-3 py-2.5 text-emerald-50"
                  >
                    {openBills.map((b) => (
                      <option key={b.billId} value={b.billId}>
                        {b.hospitalName} — {b.serviceDescription} (Remaining ${b.remainingAmount.toFixed(2)} of ${b.amount.toFixed(2)})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-emerald-200/85">Hospital / Clinic Name</span>
                  <input
                    type="text"
                    required
                    value={hospitalName}
                    onChange={(e) => setHospitalName(e.target.value)}
                    placeholder="City General Hospital"
                    className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-emerald-200/85">Hospital Invoice / Ref #</span>
                  <input
                    type="text"
                    value={hospitalBillRef}
                    onChange={(e) => setHospitalBillRef(e.target.value)}
                    placeholder="Optional (e.g. INV-4821)"
                    className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 font-mono-tabular text-emerald-50"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-emerald-200/85">
                  {mode === 'bill' ? 'Service / Treatment Description' : 'Payment Note / Service'}
                </span>
                <input
                  type="text"
                  required={mode === 'bill'}
                  value={serviceDescription}
                  onChange={(e) => setServiceDescription(e.target.value)}
                  placeholder="e.g. Consultation & Blood Panel"
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-emerald-200/85">Date</span>
                  <input
                    type="date"
                    required
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
                  />
                </label>
                {mode === 'bill' && (
                  <label className="space-y-1">
                    <span className="text-emerald-200/85">Total Bill ($)</span>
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
                )}
                <label className={`space-y-1 ${mode === 'receipt' ? 'sm:col-span-2' : ''}`}>
                  <span className="text-emerald-200/85">
                    {mode === 'bill' ? 'Paid Already ($) (Optional)' : 'Amount Paid Today ($)'}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min={mode === 'receipt' ? 0.01 : 0}
                    required={mode === 'receipt'}
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    placeholder="150.00"
                    className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 font-mono-tabular text-emerald-50"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-emerald-200/85">Hospital Receipt Number (Optional)</span>
                <input
                  type="text"
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(e.target.value)}
                  placeholder="Auto-generated if left blank (e.g. RCP-9012)"
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 font-mono-tabular text-emerald-50"
                />
              </label>

              <button
                type="submit"
                disabled={sending}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-emerald-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {sending
                  ? 'Sending to Patient...'
                  : mode === 'bill'
                    ? 'Send Bill to Patient'
                    : 'Send Payment Receipt & Deduct Amount'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
