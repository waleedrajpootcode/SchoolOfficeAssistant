import React, { useEffect, useMemo, useState } from 'react';
import type { ClassSummary, FeeStructure, StudentFee, StudentSummary } from '@school/shared';
import { api } from '../api/client.js';
import { feesApi } from '../api/fees.js';
import { studentsApi } from '../api/students.js';
import { classesApi } from '../api/classes.js';

type SchoolSettings = {
  schoolName: string;
  schoolAddress: string | null;
  phone: string | null;
  email: string | null;
  academicYear: string | null;
  jazzCashNumber: string | null;
};

type Mode = 'student' | 'class';

function currentMonth(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonth(period: string): string {
  const [year, month] = period.split('-');
  if (!year || !month) return period;

  return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString(
    undefined,
    { month: 'long', year: 'numeric' },
  );
}

function formatMoney(value: number): string {
  return `Rs. ${Number(value || 0).toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '-';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function monthEnd(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return new Date(year, month, 0).toISOString().slice(0, 10);
}

function voucherNumber(fee: StudentFee): string {
  return 'FV-' + fee.feePeriod.replace('-', '') + '-' + String(fee.id).padStart(5, '0');
}

function Voucher({
  fee,
  student,
  className,
  structure,
  settings,
}: {
  fee: StudentFee;
  student: StudentSummary;
  className: string;
  structure: FeeStructure | undefined;
  settings: SchoolSettings;
}) {
  const effectiveFine =
    fee.fineWaived
      ? Math.max(0, Number(fee.appliedFine || 0) - Number(fee.fineWaivedAmount || 0))
      : Number(fee.appliedFine || fee.fineAmount || 0);

  const totalPayable = Number(
    fee.totalPayable ?? Number(fee.amountDue || 0) + effectiveFine,
  );

  const amountPaid = Math.max(
    0,
    totalPayable - Number(fee.totalRemaining ?? (fee.amountDue || 0)),
  );

  const remaining = Math.max(
    0,
    Number(fee.totalRemaining ?? (totalPayable - amountPaid)),
  );

  return (
    <section className="fee-voucher">
      <div className="voucher-top">
        <div>
          <div className="voucher-school">{settings.schoolName || 'School'}</div>
          {settings.schoolAddress && (
            <div className="voucher-contact">{settings.schoolAddress}</div>
          )}
          <div className="voucher-contact">
            {[settings.phone, settings.email].filter(Boolean).join(' - ')}
          </div>
        </div>

        <div className="voucher-title">
          <strong>FEE VOUCHER</strong>
          <span>{formatMonth(fee.feePeriod)}</span>
        </div>
      </div>

      <div className="voucher-meta">
        <div>
          <span>Student</span>
          <strong>{student.fullName}</strong>
        </div>
        <div>
          <span>Guardian / Father</span>
          <strong>{student.guardianName || 'Ã¯Â¿Â½'}</strong>
        </div>
        <div>
          <span>Class</span>
          <strong>{className}</strong>
        </div>
        <div>
          <span>Roll No.</span>
          <strong>{student.rollNumber || 'Ã¯Â¿Â½'}</strong>
        </div>
      </div>

      <table className="voucher-table">
        <thead>
          <tr>
            <th>Description</th>
            <th className="amount">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{structure?.feeName || 'Monthly Fee'}</td>
            <td className="amount">{formatMoney(fee.amountDue)}</td>
          </tr>

          {effectiveFine > 0 && (
            <tr>
              <td>Late Fine</td>
              <td className="amount">{formatMoney(effectiveFine)}</td>
            </tr>
          )}

          <tr className="total-row">
            <td>Total Payable</td>
            <td className="amount">{formatMoney(totalPayable)}</td>
          </tr>

          {amountPaid > 0 && (
            <tr>
              <td>Paid</td>
              <td className="amount">{formatMoney(amountPaid)}</td>
            </tr>
          )}

          <tr className="balance-row">
            <td>Balance</td>
            <td className="amount">{formatMoney(remaining)}</td>
          </tr>
        </tbody>
      </table>

      <div className="voucher-footer-grid">
        <div>
          <span>Due Date</span>
          <strong>{formatDate(fee.dueDate)}</strong>
        </div>

        <div>
          <span>Fine Starts</span>
          <strong>{formatDate(fee.fineStartDate)}</strong>
        </div>

        {settings.jazzCashNumber && (
          <div>
            <span>JazzCash</span>
            <strong>{settings.jazzCashNumber}</strong>
          </div>
        )}
      </div>

      <div className="voucher-note">
        Please retain this voucher as proof of the fee payable for the stated month.
      </div>

      <div className="voucher-signatures">
        <span>Parent / Guardian Signature</span>
        <span>School Office</span>
      </div>
    </section>
  );
}

export default function FeeVouchersPage() {
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [students, setStudents] = useState<StudentSummary[]>([]);
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [fees, setFees] = useState<StudentFee[]>([]);

  const [period, setPeriod] = useState(currentMonth());
  const [mode, setMode] = useState<Mode>('student');
  const [studentId, setStudentId] = useState('');
  const [classId, setClassId] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingFees, setLoadingFees] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    void loadBaseData();
  }, []);

  useEffect(() => {
    if (!loading) {
      void loadFees(period);
    }
  }, [period, loading]);

  async function loadBaseData() {
    setLoading(true);
    setError('');

    const [settingsResult, studentsResult, classesResult, structuresResult] =
      await Promise.all([
        api.get<SchoolSettings>('/settings'),
        studentsApi.list(),
        classesApi.list(),
        feesApi.listStructures(),
      ]);

    if (!settingsResult.success || !studentsResult.success || !classesResult.success || !structuresResult.success) {
      setError('Unable to load voucher data. Please try again.');
      setLoading(false);
      return;
    }

    setSettings(settingsResult.data ?? null);
    setStudents(studentsResult.data ?? []);
    setClasses(classesResult.data ?? []);
    setStructures(structuresResult.data ?? []);
    setLoading(false);
  }

  async function loadFees(selectedPeriod: string) {
    setLoadingFees(true);
    setError('');
    setNotice('');

    let result = await feesApi.listStudentFees({ period: selectedPeriod });

    if (!result.success) {
      setError('Unable to load fee records for this month.');
      setFees([]);
      setLoadingFees(false);
      return;
    }

    if ((result.data ?? []).length === 0) {
      const materialized = await feesApi.materializeMonthlyFees(selectedPeriod);

      if (materialized.success) {
        result = await feesApi.listStudentFees({ period: selectedPeriod });

        if ((result.data ?? []).length > 0) {
          setNotice(`Fee records prepared from the existing fee rules for ${formatMonth(selectedPeriod)}.`);
        }
      }
    }

    setFees(result.data ?? []);
    setLoadingFees(false);
  }

  const studentById = useMemo(
    () => new Map(students.map((student) => [student.id, student])),
    [students],
  );

  const classById = useMemo(
    () => new Map(classes.map((item) => [item.id, item])),
    [classes],
  );

  const structureById = useMemo(
    () => new Map(structures.map((item) => [item.id, item])),
    [structures],
  );

  const classStudents = useMemo(
    () => students.filter((student) => String(student.classId) === classId),
    [classId, students],
  );

  const selectedFees = useMemo(() => {
    if (mode === 'student') {
      if (!studentId) return [];
      return fees.filter((fee) => String(fee.studentId) === studentId);
    }

    if (!classId || selectedStudentIds.length === 0) return [];

    const selectedIds = new Set(selectedStudentIds);

    return fees.filter((fee) => selectedIds.has(fee.studentId));
  }, [classId, fees, mode, selectedStudentIds, studentId]);

  const selectedStudents = useMemo(() => {
    const seen = new Set<number>();

    return selectedFees
      .map((fee) => studentById.get(fee.studentId))
      .filter((student): student is StudentSummary => {
        if (!student || seen.has(student.id)) return false;
        seen.add(student.id);
        return true;
      });
  }, [selectedFees, studentById]);

  function handlePrint() {
    if (selectedFees.length === 0) {
      setError(mode === 'student'
        ? 'Select a student with a fee record first.'
        : 'Select a class with fee records first.');
      return;
    }

    setError('');
    window.print();
  }

  if (loading) {
    return (
      <div className="fee-vouchers-page">
        <style>{styles}</style>
        <div className="voucher-screen-card">Loading fee voucher data...</div>
      </div>
    );
  }

  return (
    <div className="fee-vouchers-page">
      <style>{styles}</style>

      <div className="voucher-controls">
        <div>
          <div className="page-eyebrow">FEES</div>
          <h1>Fee Vouchers</h1>
          <p>Print professional monthly vouchers using the existing student and fee records.</p>
        </div>

        <button
          type="button"
          className="print-button"
          onClick={handlePrint}
          disabled={loadingFees || selectedFees.length === 0}
        >
          Print {selectedFees.length > 0 ? `${selectedFees.length} Voucher${selectedFees.length === 1 ? '' : 's'}` : 'Voucher'}
        </button>
      </div>

      <div className="voucher-toolbar">
        <label>
          <span>Fee Month</span>
          <input
            type="month"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          />
        </label>

        <label>
          <span>Print Mode</span>
          <select
            value={mode}
            onChange={(event) => {
              setMode(event.target.value as Mode);
              setStudentId('');
              setClassId('');
              setError('');
            }}
          >
            <option value="student">Individual Student</option>
            <option value="class">Whole Class</option>
          </select>
        </label>

        {mode === 'student' ? (
          <label className="wide-field">
            <span>Student</span>
            <select
              value={studentId}
              onChange={(event) => {
                setStudentId(event.target.value);
                setError('');
              }}
            >
              <option value="">Select student...</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.fullName} Ã¯Â¿Â½ {student.rollNumber || 'No Roll No.'}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="wide-field">
            <span>Class</span>
            <select
              value={classId}
              onChange={(event) => {
                const nextClassId = event.target.value;
                setClassId(nextClassId);
                const nextClassStudents = students.filter(
                  (student) => String(student.classId) === nextClassId,
                );
                setSelectedStudentIds(nextClassStudents.map((student) => student.id));
                setError('');
              }}
            >
              <option value="">Select class...</option>
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {mode === 'class' && classId && (
          <div className="class-student-picker wide-field">
            <div className="class-student-picker-header">
              <div>
                <span className="field-label">Students to Print</span>
                <strong>{selectedStudentIds.length} of {classStudents.length} selected</strong>
              </div>
              <div className="class-student-picker-actions">
                <button
                  type="button"
                  onClick={() => setSelectedStudentIds(classStudents.map((student) => student.id))}
                  disabled={classStudents.length === 0}
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStudentIds([])}
                  disabled={selectedStudentIds.length === 0}
                >
                  Clear All
                </button>
              </div>
            </div>

            {classStudents.length === 0 ? (
              <div className="class-student-empty">
                No students found in this class.
              </div>
            ) : (
              <div className="class-student-list">
                {classStudents.map((student) => {
                  const checked = selectedStudentIds.includes(student.id);

                  return (
                    <label key={student.id} className="class-student-option">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => {
                          setSelectedStudentIds((current) =>
                            event.target.checked
                              ? [...current, student.id]
                              : current.filter((id) => id !== student.id),
                          );
                          setError('');
                        }}
                      />
                      <span>
                        <strong>{student.fullName}</strong>
                        <small>{student.rollNumber || 'No Roll No.'}</small>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {(error || notice) && (
        <div className={error ? 'voucher-message error' : 'voucher-message'}>
          {error || notice}
        </div>
      )}

      {loadingFees && (
        <div className="voucher-screen-card">Loading fee records...</div>
      )}

      {!loadingFees && selectedFees.length === 0 && (
        <div className="voucher-screen-card">
          <strong>No voucher selected.</strong>
          <span>Select a month and {mode === 'student' ? 'student' : 'class'} to preview vouchers.</span>
        </div>
      )}

      {!loadingFees && selectedFees.length > 0 && settings && (
        <div className="print-area">
          {selectedFees.map((fee) => {
            const student = studentById.get(fee.studentId);
            if (!student) return null;

            const className =
              classById.get(student.classId)?.name ||
              student.className ||
              'Ã¯Â¿Â½';

            return (
              <Voucher
                key={fee.id}
                fee={fee}
                student={student}
                className={className}
                structure={fee.feeStructureId === null ? undefined : structureById.get(fee.feeStructureId)}
                settings={settings}
              />
            );
          })}
        </div>
      )}

      <div className="screen-summary">
        {selectedStudents.length > 0 && (
          <span>{selectedStudents.length} student{selectedStudents.length === 1 ? '' : 's'} selected</span>
        )}
        {period && <span>Period: {formatMonth(period)}</span>}
        <span>Month end: {formatDate(monthEnd(period))}</span>
      </div>
    </div>
  );
}

const styles = `
  .fee-vouchers-page {
    min-height: 100vh;
    padding: 30px;
    background: #f7faff;
    box-sizing: border-box;
    color: #123b5d;
  }

  .voucher-controls {
    display: flex;
    justify-content: space-between;
    gap: 24px;
    align-items: flex-start;
    margin-bottom: 22px;
  }

  .page-eyebrow {
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 1.4px;
    color: #1677c8;
  }

  .voucher-controls h1 {
    margin: 4px 0 6px;
    font-size: 28px;
  }

  .voucher-controls p {
    margin: 0;
    color: #64748b;
  }

  .print-button {
    border: 0;
    border-radius: 10px;
    padding: 12px 18px;
    background: #123b5d;
    color: #fff;
    font-weight: 800;
    cursor: pointer;
  }

  .print-button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .voucher-toolbar {
    display: grid;
    grid-template-columns: 190px 190px minmax(240px, 1fr);
    gap: 14px;
    padding: 18px;
    border: 1px solid #dbe7f2;
    border-radius: 14px;
    background: #fff;
    box-shadow: 0 8px 24px rgba(18, 59, 93, 0.06);
    margin-bottom: 18px;
  }

  .voucher-toolbar label {
    display: grid;
    gap: 7px;
  }

  .voucher-toolbar label span {
    font-size: 12px;
    font-weight: 800;
    color: #526579;
  }

  .voucher-toolbar input,
  .voucher-toolbar select {
    min-height: 42px;
    box-sizing: border-box;
    border: 1px solid #cbd8e5;
    border-radius: 9px;
    background: #fff;
    padding: 0 11px;
    color: #123b5d;
    font: inherit;
  }

  .voucher-message,
  .voucher-screen-card {
    padding: 16px 18px;
    border-radius: 12px;
    border: 1px solid #dbe7f2;
    background: #fff;
    margin-bottom: 18px;
  }

  .voucher-message.error {
    border-color: #fecaca;
    color: #991b1b;
    background: #fff7f7;
  }

  .voucher-screen-card {
    display: flex;
    flex-direction: column;
    gap: 5px;
    color: #64748b;
  }

  .voucher-screen-card strong {
    color: #123b5d;
  }

  .print-area {
    display: grid;
    grid-template-columns: 1fr;
    gap: 12px;
    max-width: 900px;
  }

  .fee-voucher {
    min-height: 132mm;
    box-sizing: border-box;
    border: 2px solid #123b5d;
    border-radius: 8px;
    background: #fff;
    padding: 13mm;
    position: relative;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .voucher-top {
    display: flex;
    justify-content: space-between;
    gap: 20px;
    border-bottom: 2px solid #123b5d;
    padding-bottom: 9px;
  }

  .voucher-school {
    font-size: 20px;
    font-weight: 900;
    color: #123b5d;
  }

  .voucher-contact {
    margin-top: 3px;
    font-size: 10px;
    color: #64748b;
  }

  .voucher-title {
    text-align: right;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .voucher-title strong {
    font-size: 15px;
    letter-spacing: 0.8px;
  }

  .voucher-title span {
    font-size: 11px;
    font-weight: 700;
  }

  .voucher-meta {
    display: grid;
    grid-template-columns: 1.4fr 1.4fr 0.9fr 0.7fr;
    gap: 10px;
    padding: 10px 0;
    border-bottom: 1px solid #d8e1ea;
  }

  .voucher-meta div,
  .voucher-footer-grid div {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .voucher-meta span,
  .voucher-footer-grid span {
    font-size: 9px;
    color: #64748b;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .voucher-meta strong,
  .voucher-footer-grid strong {
    font-size: 11px;
    color: #123b5d;
  }

  .voucher-table {
    width: 100%;
    border-collapse: collapse;
    margin: 9px 0;
    font-size: 10px;
  }

  .voucher-table th,
  .voucher-table td {
    border: 1px solid #d8e1ea;
    padding: 6px 8px;
    text-align: left;
  }

  .voucher-table th {
    background: #eef6ff;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }

  .voucher-table .amount {
    text-align: right;
    white-space: nowrap;
  }

  .voucher-table .total-row td,
  .voucher-table .balance-row td {
    font-weight: 900;
  }

  .voucher-table .balance-row {
    background: #f7fbff;
  }

  .voucher-footer-grid {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 10px;
    padding: 8px 0;
    border-bottom: 1px solid #d8e1ea;
  }

  .voucher-note {
    margin-top: 7px;
    font-size: 8px;
    color: #64748b;
  }

  .voucher-signatures {
    display: flex;
    justify-content: space-between;
    margin-top: 13px;
    padding-top: 5px;
    font-size: 8px;
    color: #526579;
  }

  .voucher-signatures span {
    width: 35%;
    border-top: 1px solid #94a3b8;
    padding-top: 4px;
  }

  .class-student-picker {
    grid-column: 1 / -1;
    padding: 14px;
    border: 1px solid #d8e1ea;
    border-radius: 10px;
    background: #f8fbff;
  }

  .class-student-picker-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 10px;
  }

  .field-label {
    display: block;
    margin-bottom: 3px;
    font-size: 11px;
    font-weight: 800;
    color: #526579;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .class-student-picker-header strong {
    font-size: 13px;
    color: #123b5d;
  }

  .class-student-picker-actions {
    display: flex;
    gap: 7px;
  }

  .class-student-picker-actions button {
    border: 1px solid #c7d5e3;
    border-radius: 7px;
    background: #fff;
    color: #123b5d;
    padding: 6px 10px;
    font-size: 11px;
    font-weight: 800;
    cursor: pointer;
  }

  .class-student-picker-actions button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .class-student-list {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 7px;
  }

  .class-student-option {
    display: flex !important;
    flex-direction: row !important;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 8px 9px;
    border: 1px solid #e1e8ef;
    border-radius: 7px;
    background: #fff;
    cursor: pointer;
  }

  .class-student-option input {
    min-height: auto;
    width: 16px;
    height: 16px;
    margin: 0;
    flex: 0 0 auto;
    accent-color: #123b5d;
  }

  .class-student-option span {
    min-width: 0;
  }

  .class-student-option strong,
  .class-student-option small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .class-student-option strong {
    font-size: 12px;
    color: #123b5d;
  }

  .class-student-option small {
    margin-top: 2px;
    font-size: 10px;
    color: #64748b;
  }

  .class-student-empty {
    padding: 10px;
    color: #64748b;
    font-size: 12px;
  }

  .screen-summary {
    max-width: 900px;
    display: flex;
    gap: 18px;
    padding: 14px 2px;
    color: #64748b;
    font-size: 12px;
  }

  @media (max-width: 900px) {
    .fee-vouchers-page {
      padding: 20px;
    }

    .voucher-controls {
      flex-direction: column;
    }

    .voucher-toolbar {
      grid-template-columns: 1fr;
    }

    .voucher-meta {
      grid-template-columns: 1fr 1fr;
    }

    .print-area {
      max-width: none;
    }
  }

  @media print {
    @page {
      size: A4 portrait;
      margin: 10mm;
    }

    html,
    body {
      background: #fff !important;
      margin: 0 !important;
      padding: 0 !important;
    }

    body * {
      visibility: hidden !important;
    }

    .fee-vouchers-page,
    .fee-vouchers-page * {
      visibility: visible !important;
    }

    .fee-vouchers-page {
      padding: 0 !important;
      margin: 0 !important;
      background: #fff !important;
    }

    .voucher-controls,
    .voucher-toolbar,
    .voucher-message,
    .voucher-screen-card,
    .class-student-picker {
      display: none !important;
    }

    .screen-summary {
      display: none !important;
    }

    .print-area {
      display: block !important;
      max-width: none !important;
      margin: 0 !important;
    }

    .fee-voucher {
      height: 132mm;
      min-height: 132mm;
      margin: 0 0 4mm 0;
      border-radius: 0;
      padding: 7mm;
      overflow: hidden;
    }

    .fee-voucher:nth-child(2n):not(:last-child) {
      page-break-after: always;
      break-after: page;
    }

    .voucher-school {
      font-size: 17px;
    }
  }
`;


