"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  FileText,
  Calendar,
  User,
  CheckCircle2,
  XCircle,
  Edit2,
  Trash2,
  Send,
  Loader2,
  Box,
  AlertCircle
} from "lucide-react";
import toast from "react-hot-toast";
import { PERMISSIONS, hasPermission } from "@/lib/rbac/permissions";

const STATUS_BADGES = {
  Draft: "bg-amber-100 text-amber-800 border-amber-300",
  "Submit for approvel": "bg-yellow-100 text-yellow-800 border-yellow-300",
  Approved: "bg-emerald-100 text-emerald-800 border-emerald-300",
  Rejected: "bg-red-100 text-red-800 border-red-300",
};

export default function SelectionDetailPage({ params }) {
  const resolvedParams = use(params);
  const id = resolvedParams.id;

  const router = useRouter();
  const { data: session } = useSession();

  const userPermissions = session?.user?.permissions || [];
  const isAdmin = session?.user?.role === "Admin";
  const isManager = session?.user?.role === "Manager";
  const canEdit = hasPermission(userPermissions, PERMISSIONS.SELECTION.EDIT) || isAdmin;
  const canDelete = hasPermission(userPermissions, PERMISSIONS.SELECTION.DELETE) || isAdmin;
  const canApprove = hasPermission(userPermissions, PERMISSIONS.SELECTION.APPROVE) || isAdmin || isManager;

  const [selection, setSelection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchSelection = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/selections/${id}`);
      if (!res.ok) throw new Error("Failed to load selection");
      const data = await res.json();
      setSelection(data);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load selection details");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchSelection();
  }, [id]);

  const handleSubmitForApproval = async () => {
    if (!confirm(`Submit selection ${selection.selection_number} for approval?`)) return;

    setActionLoading(true);
    try {
      const res = await fetch(`/api/selections/${id}/submit`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");

      toast.success(data.message || "Submitted for approval!");
      fetchSelection();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to submit for approval");
    } finally {
      setActionLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!confirm(`Approve selection ${selection.selection_number}?`)) return;

    setActionLoading(true);
    try {
      const res = await fetch(`/api/selections/${id}/approve`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Approval failed");

      toast.success(data.message || "Selection approved!");
      fetchSelection();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to approve selection");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    const reason = window.prompt(`Enter reason for rejection:`);
    if (reason === null) return;

    setActionLoading(true);
    try {
      const res = await fetch(`/api/selections/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() || "Rejected by reviewer" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rejection failed");

      toast.success(data.message || "Selection rejected");
      fetchSelection();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to reject selection");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Are you sure you want to delete selection ${selection.selection_number}?`)) return;

    setActionLoading(true);
    try {
      const res = await fetch(`/api/selections/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");

      toast.success("Selection deleted");
      router.push("/dashboard/selection");
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to delete selection");
      setActionLoading(false);
    }
  };

  const handleConvertToQuotation = async () => {
    if (selection.status !== "Approved") {
      toast.error("Only approved selections can be converted to quotation");
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch(`/api/selections/${id}/convert`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Conversion failed");

      const quotationItems = data.quotationItems || selection.products.map(prod => ({
        item_id: "",
        name: prod.productCategory,
        description: prod.description || prod.detailsSummary || "",
        quantity: prod.quantity || 1,
        rate: prod.discountedUnitPrice || prod.unitPriceTotal || 0,
        tax_id: "",
        tax_percentage: 0
      }));

      // Store in localStorage for quotation creation form
      localStorage.setItem("pending_quotation_items", JSON.stringify(quotationItems));

      toast.success("Redirecting to quotation creation with selection items...");

      const queryParams = new URLSearchParams();
      queryParams.set("new", "true");
      queryParams.set("selectionNumber", selection.selection_number);

      router.push(`/dashboard/quotations?${queryParams.toString()}`);
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to convert selection to quotation");
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-96">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!selection) {
    return (
      <div className="container mx-auto p-6 text-center">
        <p className="text-gray-500">Selection not found</p>
        <Link href="/dashboard/selection" className="text-indigo-600 underline mt-2 inline-block">
          Return to Selections
        </Link>
      </div>
    );
  }

  const isDraft = selection.status === "Draft";
  const isPending = selection.status === "Submit for approvel";
  const isApproved = selection.status === "Approved";
  const isRejected = selection.status === "Rejected";

  return (
    <div className="container mx-auto p-4 sm:p-6 bg-gray-50/50 min-h-screen font-sans space-y-6">
      {/* Top Bar Navigation & Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/selection"
            className="p-2 text-gray-400 hover:text-gray-700 hover:bg-white rounded-lg border border-gray-200 transition-colors shadow-sm"
            title="Back to Selections"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-gray-900">{selection.selection_number}</h1>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border uppercase tracking-wider ${
                  STATUS_BADGES[selection.status] || "bg-gray-100 text-gray-700"
                }`}
              >
                {selection.status === "Submit for approvel" ? "Pending Approval" : selection.status}
              </span>
              {selection.converted_to_quotation && (
                <span className="bg-emerald-50 text-emerald-700 text-xs font-semibold px-2.5 py-0.5 rounded-full border border-emerald-200">
                  Converted to Quotation
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Created on {new Date(selection.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* If Approved: Convert to Quotation Button */}
          {isApproved && (
            <button
              onClick={handleConvertToQuotation}
              disabled={actionLoading}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition-all shadow-sm flex items-center gap-2 disabled:opacity-50"
            >
              {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              <span>Convert to Quotation</span>
            </button>
          )}

          {/* If Pending Approval: Approve / Reject for Approvers */}
          {isPending && canApprove && (
            <>
              <button
                onClick={handleApprove}
                disabled={actionLoading}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Approve</span>
              </button>
              <button
                onClick={handleReject}
                disabled={actionLoading}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-semibold transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                <span>Reject</span>
              </button>
            </>
          )}

          {/* If Draft: Submit for Approval */}
          {isDraft && (
            <button
              onClick={handleSubmitForApproval}
              disabled={actionLoading}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>Submit for Approval</span>
            </button>
          )}

          {/* Edit Button (hidden when Approved) */}
          {!isApproved && (isDraft || isAdmin) && canEdit && (
            <Link
              href={`/dashboard/selection/new?edit=${selection._id}`}
              className="px-4 py-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl text-sm font-semibold transition-all shadow-sm flex items-center gap-1.5"
            >
              <Edit2 className="w-4 h-4 text-gray-500" />
              <span>Edit</span>
            </Link>
          )}

          {/* Delete Button */}
          {(isDraft || isAdmin) && canDelete && (
            <button
              onClick={handleDelete}
              disabled={actionLoading}
              className="px-3.5 py-2 bg-white border border-red-200 hover:bg-red-50 text-red-600 rounded-xl text-sm font-semibold transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50"
              title="Delete Selection"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Rejection Alert if Rejected */}
      {isRejected && selection.rejection_reason && (
        <div className="bg-red-50 border border-red-200 p-4 rounded-2xl flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-bold text-red-800">Rejection Reason</h4>
            <p className="text-xs text-red-700 mt-0.5">{selection.rejection_reason}</p>
          </div>
        </div>
      )}

      {/* Metadata Overview Card */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">
          Selection Information
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 text-sm">
          <div>
            <span className="text-xs text-gray-400 block mb-1">Created By</span>
            <div className="font-semibold text-gray-800 flex items-center gap-1.5">
              <User className="w-4 h-4 text-gray-400" />
              <span>{selection.created_by_name || selection.created_by?.name || "User"}</span>
            </div>
            <span className="text-[11px] text-gray-400">
              {selection.createdAt ? new Date(selection.createdAt).toLocaleDateString("en-IN") : "—"}
            </span>
          </div>

          {selection.submitted_at && (
            <div>
              <span className="text-xs text-gray-400 block mb-1">Submitted For Approval</span>
              <div className="font-semibold text-amber-700 flex items-center gap-1.5">
                <Send className="w-4 h-4 text-amber-600" />
                <span>{new Date(selection.submitted_at).toLocaleDateString("en-IN")}</span>
              </div>
            </div>
          )}

          {selection.approved_at && (
            <div>
              <span className="text-xs text-gray-400 block mb-1">Approved By</span>
              <div className="font-semibold text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{selection.approved_by_name || selection.approved_by?.name || "Reviewer"}</span>
              </div>
              <span className="text-[11px] text-gray-400">
                {new Date(selection.approved_at).toLocaleDateString("en-IN")}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Configured Products List */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Box className="w-5 h-5 text-indigo-600" />
            <h2 className="text-lg font-bold text-gray-800">Configured Products</h2>
          </div>
          <span className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full text-xs font-semibold">
            {selection.products?.length || 0} Products
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="min-w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200 text-xs uppercase tracking-wider">
              <tr>
                <th className="p-3.5 whitespace-nowrap">S.No</th>
                <th className="p-3.5 whitespace-nowrap">Category</th>
                <th className="p-3.5 whitespace-nowrap">Model</th>
                <th className="p-3.5 whitespace-nowrap">Details & Specifications</th>
                <th className="p-3.5 whitespace-nowrap text-center">Qty</th>
                <th className="p-3.5 whitespace-nowrap text-right">Unit Price (₹)</th>
                <th className="p-3.5 whitespace-nowrap text-center">Discount (%)</th>
                <th className="p-3.5 whitespace-nowrap text-right">Total Amount (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(selection.products || []).map((prod, idx) => (
                <tr key={prod.id || idx} className="hover:bg-indigo-50/20 transition-colors">
                  <td className="p-3.5 text-center font-medium text-gray-500">{idx + 1}</td>
                  <td className="p-3.5 font-semibold text-gray-800 whitespace-nowrap">{prod.productCategory}</td>
                  <td className="p-3.5 font-semibold text-indigo-600 whitespace-nowrap">{prod.model || "-"}</td>
                  <td className="p-3.5 text-xs text-gray-600 whitespace-pre-line max-w-sm">
                    {prod.detailsSummary || prod.description || "-"}
                  </td>
                  <td className="p-3.5 text-center">
                    <span className="bg-gray-100 px-2.5 py-1 rounded-md font-medium text-gray-700">
                      {prod.quantity}
                    </span>
                  </td>
                  <td className="p-3.5 text-right text-gray-600 font-medium whitespace-nowrap">
                    ₹ {(Number(prod.unitPriceTotal) || 0).toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="p-3.5 text-center text-red-500 font-medium whitespace-nowrap">
                    {prod.discount || 0}%
                    {prod.discountAmount > 0 && (
                      <div className="text-[10px] text-gray-400">
                        (-₹{Number(prod.discountAmount).toFixed(0)})
                      </div>
                    )}
                  </td>
                  <td className="p-3.5 text-right font-bold text-gray-800 whitespace-nowrap">
                    ₹ {(Number(prod.amountInINR) || 0).toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals Summary */}
        <div className="flex flex-col sm:flex-row justify-end items-end gap-6 pt-6 border-t border-gray-100 mt-6">
          <div className="w-full sm:w-80 space-y-2 bg-gray-50/80 p-4 rounded-xl border border-gray-100 text-sm">
            <div className="flex justify-between text-gray-600">
              <span>Sub Total:</span>
              <span className="font-medium text-gray-800">
                ₹ {(selection.sub_total || 0).toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
            {(selection.discount_total || 0) > 0 && (
              <div className="flex justify-between text-red-600">
                <span>Total Discount:</span>
                <span className="font-medium">
                  -₹ {(selection.discount_total || 0).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-gray-900 pt-2 border-t border-gray-200">
              <span>Grand Total:</span>
              <span className="text-indigo-600">
                ₹ {(selection.total_amount || 0).toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
