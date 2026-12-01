"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Plus,
  Search,
  FileText,
  CheckCircle2,
  XCircle,
  Edit2,
  Trash2,
  ArrowRight,
  Loader2,
} from "lucide-react";
import toast from "react-hot-toast";
import { PERMISSIONS, hasPermission } from "@/lib/rbac/permissions";

const STATUS_BADGES = {
  Draft: "bg-amber-50 text-amber-700 border-amber-200",
  "Submit for approvel": "bg-yellow-50 text-yellow-700 border-yellow-200",
  Approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Rejected: "bg-red-50 text-red-700 border-red-200",
};

function SelectionListContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();

  const userPermissions = session?.user?.permissions || [];
  const isAdmin = session?.user?.role === "Admin";
  const isManager = session?.user?.role === "Manager";
  const canCreate = hasPermission(userPermissions, PERMISSIONS.SELECTION.CREATE) || isAdmin;
  const canEdit = hasPermission(userPermissions, PERMISSIONS.SELECTION.EDIT) || isAdmin;
  const canDelete = hasPermission(userPermissions, PERMISSIONS.SELECTION.DELETE) || isAdmin;
  const canApprove = hasPermission(userPermissions, PERMISSIONS.SELECTION.APPROVE) || isAdmin || isManager;

  const [selections, setSelections] = useState([]);
  const [counts, setCounts] = useState({ all: 0, Draft: 0, "Submit for approvel": 0, Approved: 0, Rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [activeTab, setActiveTab] = useState(searchParams.get("status") || "all");
  const [page, setPage] = useState(parseInt(searchParams.get("page") || "1", 10));
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const fetchSelections = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (activeTab && activeTab !== "all") params.set("status", activeTab);
      params.set("page", page.toString());
      params.set("limit", "15");

      const res = await fetch(`/api/selections?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load selections");

      const json = await res.json();
      setSelections(json.data || []);
      setTotalPages(json.pagination?.totalPages || 1);
      setTotalCount(json.pagination?.total || 0);
      if (json.counts) setCounts(json.counts);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load selections");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSelections();
  }, [activeTab, page]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchSelections();
  };

  const handleApprove = async (id, selectionNumber) => {
    if (!confirm(`Are you sure you want to approve selection ${selectionNumber}?`)) return;

    setActionLoadingId(id);
    try {
      const res = await fetch(`/api/selections/${id}/approve`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Approval failed");

      toast.success(data.message || `Selection ${selectionNumber} approved!`);
      fetchSelections();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to approve selection");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleReject = async (id, selectionNumber) => {
    const reason = window.prompt(`Enter reason for rejecting selection ${selectionNumber}:`);
    if (reason === null) return;

    setActionLoadingId(id);
    try {
      const res = await fetch(`/api/selections/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() || "Rejected by reviewer" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rejection failed");

      toast.success(data.message || `Selection ${selectionNumber} rejected.`);
      fetchSelections();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to reject selection");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDelete = async (id, selectionNumber) => {
    if (!confirm(`Are you sure you want to delete selection ${selectionNumber}?`)) return;

    setActionLoadingId(id);
    try {
      const res = await fetch(`/api/selections/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");

      toast.success("Selection deleted");
      fetchSelections();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to delete selection");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConvertToQuotation = async (selection) => {
    if (selection.status !== "Approved") {
      toast.error("Only approved selections can be converted to quotation");
      return;
    }

    setActionLoadingId(selection._id);
    try {
      const res = await fetch(`/api/selections/${selection._id}/convert`, { method: "POST" });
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

      toast.success("Selection converted! Redirecting to Quotation...");

      const queryParams = new URLSearchParams();
      queryParams.set("new", "true");
      queryParams.set("selectionNumber", selection.selection_number);

      router.push(`/dashboard/quotations?${queryParams.toString()}`);
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to convert selection to quotation");
    } finally {
      setActionLoadingId(null);
    }
  };

  const tabs = [
    { id: "all", label: "All Selections", count: counts.all || 0 },
    { id: "Draft", label: "Draft", count: counts.Draft || 0 },
    { id: "Submit for approvel", label: "Pending Approval", count: counts["Submit for approvel"] || 0 },
    { id: "Approved", label: "Approved", count: counts.Approved || 0 },
    { id: "Rejected", label: "Rejected", count: counts.Rejected || 0 },
  ];

  return (
    <div className="container mx-auto p-4 sm:p-6 bg-gray-50/50 min-h-screen font-sans space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Product Selections</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            Configure actuator models, review quotes, approve selections and convert to quotations
          </p>
        </div>

        {canCreate && (
          <Link
            href="/dashboard/selection/new"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl font-semibold text-sm transition-all shadow-sm hover:shadow-indigo-600/20"
          >
            <Plus className="w-4 h-4" />
            New Selection
          </Link>
        )}
      </div>

      {/* Tabs / Filters & Search Bar */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          {/* Status Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 ${
                  activeTab === tab.id
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    activeTab === tab.id ? "bg-white/20 text-white" : "bg-white text-gray-600"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Search Input */}
          <form onSubmit={handleSearchSubmit} className="w-full md:w-72 relative">
            <input
              type="text"
              placeholder="Search by selection number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 text-gray-700 py-2 pl-9 pr-4 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500"
            />
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
          </form>
        </div>
      </div>

      {/* Selections Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="flex flex-col justify-center items-center h-64 gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
            <p className="text-xs text-gray-400 font-medium">Loading selections...</p>
          </div>
        ) : selections.length === 0 ? (
          <div className="text-center py-16 px-4">
            <div className="w-16 h-16 bg-gray-50 text-gray-400 rounded-full flex items-center justify-center mx-auto mb-4 border border-dashed border-gray-200">
              <FileText className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-gray-800">No Selections Found</h3>
            <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
              {search || activeTab !== "all"
                ? "No selections match your current filter criteria."
                : "Get started by creating your first product selection configuration."}
            </p>
            {canCreate && (
              <Link
                href="/dashboard/selection/new"
                className="mt-4 inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-sm"
              >
                <Plus className="w-4 h-4" /> Create Selection
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm text-left">
              <thead className="bg-gray-50/80 text-gray-600 font-semibold border-b border-gray-200 text-xs uppercase tracking-wider">
                <tr>
                  <th className="p-4 whitespace-nowrap">Selection No</th>
                  <th className="p-4 whitespace-nowrap text-center">Items</th>
                  <th className="p-4 whitespace-nowrap text-right">Total Amount</th>
                  <th className="p-4 whitespace-nowrap text-center">Status</th>
                  <th className="p-4 whitespace-nowrap">Created</th>
                  <th className="p-4 whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {selections.map((sel) => {
                  const isActionLoading = actionLoadingId === sel._id;
                  const isApproved = sel.status === "Approved";
                  const isPending = sel.status === "Submit for approvel";
                  const isDraft = sel.status === "Draft";

                  return (
                    <tr
                      key={sel._id}
                      onClick={() => router.push(`/dashboard/selection/${sel._id}`)}
                      className="hover:bg-indigo-50/30 transition-colors cursor-pointer group"
                    >
                      {/* Selection Number */}
                      <td className="p-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-indigo-600 group-hover:underline">
                            {sel.selection_number}
                          </span>
                          {sel.converted_to_quotation && (
                            <span className="bg-emerald-50 text-emerald-700 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-emerald-200">
                              Converted
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Items Count */}
                      <td className="p-4 text-center whitespace-nowrap">
                        <span className="bg-gray-100 px-2.5 py-1 rounded-md text-xs font-semibold text-gray-700">
                          {sel.items_count || sel.products?.length || 0}
                        </span>
                      </td>

                      {/* Total Amount */}
                      <td className="p-4 text-right whitespace-nowrap">
                        <div className="font-bold text-gray-900">
                          ₹ {(sel.total_amount || 0).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="p-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-semibold border ${
                            STATUS_BADGES[sel.status] || "bg-gray-100 text-gray-700 border-gray-200"
                          }`}
                        >
                          {sel.status === "Submit for approvel" ? "Pending Approval" : sel.status}
                        </span>
                      </td>

                      {/* Created By & Date */}
                      <td className="p-4 whitespace-nowrap text-xs text-gray-500">
                        <div className="font-medium text-gray-700">
                          {sel.created_by_name || sel.created_by?.name || "User"}
                        </div>
                        <div className="text-gray-400 mt-0.5">
                          {sel.createdAt ? new Date(sel.createdAt).toLocaleDateString("en-IN") : "—"}
                        </div>
                      </td>

                      {/* Actions */}
                      <td
                        className="p-4 whitespace-nowrap text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          {/* If Approved: Convert to Quotation Button */}
                          {isApproved && (
                            <button
                              type="button"
                              onClick={() => handleConvertToQuotation(sel)}
                              disabled={isActionLoading}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50"
                              title="Convert to Quotation"
                            >
                              {isActionLoading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <FileText className="w-3.5 h-3.5" />
                              )}
                              <span>Convert to Quote</span>
                            </button>
                          )}

                          {/* Quick Approval / Rejection buttons for Managers & Admins */}
                          {isPending && canApprove && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApprove(sel._id, sel.selection_number)}
                                disabled={isActionLoading}
                                className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                                title="Approve"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReject(sel._id, sel.selection_number)}
                                disabled={isActionLoading}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                title="Reject"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
                          )}

                          {/* Edit (only when not Approved) */}
                          {!isApproved && (isDraft || isAdmin) && canEdit && (
                            <button
                              type="button"
                              onClick={() => router.push(`/dashboard/selection/new?edit=${sel._id}`)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Edit Selection"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}

                          {/* Delete (if Draft or Admin) */}
                          {(isDraft || isAdmin) && canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(sel._id, sel.selection_number)}
                              disabled={isActionLoading}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Delete Selection"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}

                          {/* View details arrow */}
                          <Link
                            href={`/dashboard/selection/${sel._id}`}
                            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                            title="View Details"
                          >
                            <ArrowRight className="w-4 h-4" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
            <div>
              Showing {selections.length} of {totalCount} selections
            </div>
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="px-3 py-1.5 font-medium text-gray-700">
                Page {page} of {totalPages}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SelectionPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center items-center h-96">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
        </div>
      }
    >
      <SelectionListContent />
    </Suspense>
  );
}
