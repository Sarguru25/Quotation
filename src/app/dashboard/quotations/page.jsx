"use client";

import { useEffect, useState } from "react";
import { RefreshCcw, Plus, Trash2, Edit, FileText, ChevronRight, DownloadCloud } from "lucide-react";
import Link from "next/link";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import DataTable from "@/app/components/DataTable";
import { PERMISSIONS, hasPermission } from "@/lib/rbac/permissions";

const STATUS_STYLES = {
  draft: "bg-amber-100 text-amber-700 border border-amber-200",
  pending_approval: "bg-yellow-100 text-yellow-700 border border-yellow-200",
  approved: "bg-indigo-100 text-indigo-700 border border-indigo-200",
  sent: "bg-blue-100 text-blue-700 border border-blue-200",
  accepted: "bg-emerald-100 text-emerald-700 border border-emerald-200",
  declined: "bg-red-100 text-red-700 border border-red-200",
  expired: "bg-slate-100 text-slate-600 border border-slate-200",
  invoiced: "bg-purple-100 text-purple-700 border border-purple-200",
};

export default function QuotationsPage() {
  const { data: session } = useSession();
  const userPermissions = session?.user?.permissions || [];
  const canCreate = hasPermission(userPermissions, PERMISSIONS.QUOTATION.CREATE);
  const canEdit = hasPermission(userPermissions, PERMISSIONS.QUOTATION.EDIT);
  const canDelete = hasPermission(userPermissions, PERMISSIONS.QUOTATION.DELETE);

  const [isSyncing, setIsSyncing] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const page = Number(searchParams.get("page")) || 1;
  const limit = Number(searchParams.get("limit")) || 20;
  const search = searchParams.get("search") || "";
  const statusFilter = searchParams.get("status") || "all";
  const sortField = searchParams.get("sortField") || "estimate_number";
  const sortOrder = searchParams.get("sortOrder") || "desc";

  const [searchInput, setSearchInput] = useState(search);

  // Redirect legacy query params (?new=true, ?edit=..., ?clone=...) to /dashboard/quotations/new
  useEffect(() => {
    const isNew = searchParams.get("new") === "true";
    const editId = searchParams.get("edit");
    const cloneId = searchParams.get("clone");

    if (isNew || editId || cloneId) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("new");
      const qs = params.toString();
      router.replace(`/dashboard/quotations/new${qs ? `?${qs}` : ""}`);
    }
  }, [searchParams, router]);

  function showToast(message, type = "success") {
    if (type === "error") toast.error(message);
    else if (type === "info") toast(message);
    else toast.success(message);
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams);
      if (searchInput !== search) {
        if (searchInput) params.set("search", searchInput);
        else params.delete("search");
        params.set("page", "1");
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, pathname, router, searchParams, search]);

  const updateUrlParams = (updates) => {
    const params = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === "" || value === "all") params.delete(key);
      else params.set(key, value);
    });
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const handleSort = (field) => {
    if (sortField === field) {
      updateUrlParams({ sortOrder: sortOrder === "asc" ? "desc" : "asc", page: 1 });
    } else {
      updateUrlParams({ sortField: field, sortOrder: "desc", page: 1 });
    }
  };

  const { data: queryData, isLoading: loading, refetch: fetchQuotes } = useQuery({
    queryKey: ['quotations', page, limit, search, statusFilter, sortField, sortOrder],
    queryFn: async () => {
      const res = await fetch(`/api/zoho/quotes?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&status=${statusFilter}&sortField=${sortField}&sortOrder=${sortOrder}`);
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    placeholderData: keepPreviousData
  });

  const quotes = queryData?.data || [];
  const pagination = queryData?.pagination || { total: 0, page: 1, limit: 20 };

  const handleFullFetch = async () => {
    try {
      setIsSyncing(true);
      showToast("Fetching all quotations from Zoho Books...", "info");
      const res = await fetch("/api/sync/quotations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "full" })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to fetch from Zoho Books", "error");
      } else {
        showToast(`Synced ${data.processed || 0} quotations from Zoho Books!`, "success");
        await fetchQuotes();
      }
    } catch (e) {
      showToast("Error connecting to Zoho Books", "error");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRefresh = async () => {
    try {
      setIsSyncing(true);
      showToast("Syncing latest changes from Zoho Books...", "info");
      const res = await fetch("/api/sync/quotations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "incremental" })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || "Failed to sync", "error");
      } else {
        showToast("Synchronized successfully!", "success");
        await fetchQuotes();
      }
    } catch (e) {
      showToast("Sync error", "error");
    } finally {
      setIsSyncing(false);
    }
  };

  async function deleteQuotation(id) {
    if (!window.confirm("Delete this quotation? This cannot be undone.")) return;
    try {
      const res = await fetch(`/api/zoho/quotes/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || data.success === false) { showToast(data.error || "Failed to delete", "error"); return; }
      showToast("Quotation deleted successfully");
      fetchQuotes();
    } catch { showToast("Something went wrong", "error"); }
  }

  const formatDate = (date) => {
    if (!date) return "—";
    const dateStr = date.split("T")[0];
    const [y, m, d] = dateStr.split("-");
    return `${d}/${m}/${y}`;
  };

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(amount || 0);

  if (loading) {
    return (
      <div className="p-8">
        <div className="flex items-center gap-3 mb-8">
          <div className="shimmer h-8 w-48 rounded-lg" />
          <div className="shimmer h-8 w-24 rounded-lg ml-auto" />
        </div>
        <div className="shimmer h-12 w-full rounded-xl mb-4" />
        {[...Array(5)].map((_, i) => (
          <div key={i} className="shimmer h-14 w-full rounded-xl mb-2" />
        ))}
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quotations</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {quotes.length} quotation{quotes.length !== 1 ? "s" : ""} from Zoho
          </p>
        </div>
        <div className="flex gap-2">
          {canCreate && (
            <Link
              href="/dashboard/quotations/new"
              className="btn-press flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium shadow-sm shadow-indigo-200 transition-colors"
            >
              <Plus size={16} />
              New Quotation
            </Link>
          )}
          <button
            onClick={handleFullFetch}
            disabled={isSyncing}
            className="btn-press flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
            title="Fetch all quotations from Zoho Books"
          >
            <DownloadCloud size={16} className={isSyncing ? "animate-bounce" : ""} />
            {isSyncing ? "Syncing..." : "Full Fetch"}
          </button>
          <button
            onClick={handleRefresh}
            disabled={isSyncing}
            className="btn-press flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
          >
            <RefreshCcw size={16} className={isSyncing ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 mb-5">
        <select
          value={statusFilter}
          onChange={(e) => updateUrlParams({ status: e.target.value, page: 1 })}
          className="w-full sm:w-48 px-4 py-2.5 border border-slate-200 rounded-xl text-sm bg-white text-slate-800 outline-none focus:border-indigo-500"
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="approved">Approved</option>
          <option value="sent">Sent</option>
          <option value="accepted">Accepted</option>
          <option value="declined">Declined</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      <div className="h-[600px]">
        <DataTable
          columns={[
            { label: "Date", sortKey: "date" },
            { label: "Quote No.", sortKey: "estimate_number" },
            { label: "Ref No.", sortKey: "reference_number" },
            { label: "Customer", sortKey: "customer_name" },
            { label: "Status", sortKey: "status" },
            { label: "Amount", sortKey: "total", className: "text-right" },
            { label: "Actions", className: "text-center" }
          ]}
          sortField={sortField}
          sortOrder={sortOrder}
          onSort={handleSort}
          data={quotes}
          loading={loading}
          page={page}
          limit={limit}
          total={pagination.total}
          onPageChange={(p) => updateUrlParams({ page: p })}
          onLimitChange={(l) => updateUrlParams({ limit: l, page: 1 })}
          onSearch={(v) => setSearchInput(v)}
          searchValue={searchInput}
          emptyStateText="No quotations found"
          emptyStateSubtext="Try adjusting your search or create a new quotation"
          renderRow={(q) => {
            const id = q.zoho_estimate_id || q.estimate_id || q._id;
            const rowStatus = (q.status || q.rawZohoData?.status || "draft").toLowerCase();
            return (
              <tr key={id} className="table-row-hover hover:bg-slate-50/70 group">
                <td className="px-5 py-4 text-slate-500 text-xs">{formatDate(q.date)}</td>
                <td className="px-5 py-4">
                  <Link
                    href={`/dashboard/quotations/${id}`}
                    className="flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800 group-hover:underline"
                  >
                    <FileText size={13} className="flex-shrink-0" />
                    {q.estimate_number}
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                  </Link>
                </td>
                <td className="px-5 py-4 text-slate-600">{q.reference_number || q.rawZohoData?.reference_number || "—"}</td>
                <td className="px-5 py-4">
                  <div className="font-medium text-slate-800">{q.customer_name}</div>
                </td>
                <td className="px-5 py-4">
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_STYLES[rowStatus] || STATUS_STYLES.draft}`}>
                    {rowStatus.replace('_', ' ')}
                  </span>
                </td>
                <td className="px-5 py-4 text-right font-semibold text-slate-800">
                  {formatCurrency(q.total)}
                </td>
                <td className="px-5 py-4 text-center">
                  <div className="flex items-center justify-center gap-2">
                    {canEdit && rowStatus !== "approved" && rowStatus !== "accepted" && (
                      <Link
                        href={`/dashboard/quotations/new?edit=${id}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                        title="Edit"
                      >
                        <Edit size={15} />
                      </Link>
                    )}
                    {(canCreate || canEdit) && (
                      <Link
                        href={`/dashboard/quotations/new?clone=${id}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-green-600 hover:bg-green-50 transition-colors"
                        title="Clone"
                      >
                        <svg className="w-[15px] h-[15px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" /></svg>
                      </Link>
                    )}
                    {canDelete && (
                      <button
                        onClick={() => deleteQuotation(id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Delete"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          }}
        />
      </div>
    </div>
  );
}
