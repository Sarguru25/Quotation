import React from 'react';
import { Box, PackagePlus, Edit2, Trash2, Save, Send, Loader2 } from 'lucide-react';

export default function SelectionProductsTable({
  products,
  onEdit,
  onRemove,
  onSaveDraft,
  onSubmitForApproval,
  savingAction,
  editProductId,
  readOnly = false,
}) {
  const isSaving = Boolean(savingAction);

  // Compute totals
  const subTotal = products.reduce((acc, p) => acc + (Number(p.unitPriceTotal || 0) * (Number(p.quantity) || 1)), 0);
  const totalDiscount = products.reduce((acc, p) => acc + (Number(p.discountAmount || 0) * (Number(p.quantity) || 1)), 0);
  const grandTotal = products.reduce((acc, p) => acc + Number(p.amountInINR || 0), 0);

  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 mt-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center">
            <Box className="w-4 h-4 text-indigo-600" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-800">Selection Products</h2>
            <p className="text-xs text-gray-500">Configure models and review pricing</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full text-xs font-semibold">
            {products.length} {products.length === 1 ? 'Item' : 'Items'}
          </span>
        </div>
      </div>

      {/* Table / Empty State */}
      {products.length === 0 ? (
        <div className="text-center py-12 bg-gray-50 rounded-xl border border-dashed border-gray-200">
          <PackagePlus className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">No products added to the selection yet.</p>
          <p className="text-sm text-gray-400 mt-1">Configure a product above and click 'Add to Selection'</p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="overflow-x-auto rounded-xl border border-gray-200">
            <table className="min-w-full text-sm text-left">
              <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200">
                <tr>
                  {["S.No", "Category", "Model", "Details", "Qty", "Unit Price (₹)", "Discount (%)", "Amount (₹)", ...(readOnly ? [] : ["Actions"])].map(h => (
                    <th key={h} className="p-3.5 whitespace-nowrap text-xs uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {products.map((prod, idx) => (
                  <tr
                    key={prod.id || idx}
                    className={`hover:bg-indigo-50/30 transition-colors ${editProductId === prod.id ? 'bg-amber-50/60' : ''}`}
                  >
                    <td className="p-3.5 text-center font-medium text-gray-500">{idx + 1}</td>
                    <td className="p-3.5 font-semibold text-gray-800 whitespace-nowrap">{prod.productCategory}</td>
                    <td className="p-3.5 font-semibold text-indigo-600 whitespace-nowrap">{prod.model || "-"}</td>
                    <td className="p-3.5 text-xs text-gray-600 whitespace-pre-line max-w-xs">{prod.detailsSummary || prod.description || "-"}</td>
                    <td className="p-3.5 text-center">
                      <span className="bg-gray-100 px-2.5 py-1 rounded-md font-medium text-gray-700">{prod.quantity}</span>
                    </td>
                    <td className="p-3.5 text-right text-gray-600 font-medium whitespace-nowrap">
                      ₹ {(Number(prod.unitPriceTotal) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-3.5 text-center text-red-500 font-medium whitespace-nowrap">
                      {prod.discount || 0}%
                      {prod.discountAmount > 0 && (
                        <div className="text-[10px] text-gray-400">(-₹{Number(prod.discountAmount).toFixed(0)})</div>
                      )}
                    </td>
                    <td className="p-3.5 text-right font-bold text-gray-800 whitespace-nowrap">
                      ₹ {(Number(prod.amountInINR) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    {!readOnly && (
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {onEdit && (
                            <button
                              onClick={() => onEdit(prod)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Edit product"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {onRemove && (
                            <button
                              onClick={() => onRemove(prod.id)}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Remove product"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pricing Summary */}
          <div className="flex flex-col sm:flex-row justify-end items-end gap-6 pt-4 border-t border-gray-100">
            <div className="w-full sm:w-80 space-y-2 bg-gray-50/80 p-4 rounded-xl border border-gray-100 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Sub Total:</span>
                <span className="font-medium text-gray-800">
                  ₹ {subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              {totalDiscount > 0 && (
                <div className="flex justify-between text-red-600">
                  <span>Total Discount:</span>
                  <span className="font-medium">
                    -₹ {totalDiscount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-gray-900 pt-2 border-t border-gray-200">
                <span>Grand Total:</span>
                <span className="text-indigo-600">
                  ₹ {grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons: Save as Draft & Submit for Approval */}
          {!readOnly && (
            <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t border-gray-100">
              <button
                type="button"
                onClick={onSaveDraft}
                disabled={isSaving || products.length === 0}
                className="w-full sm:w-auto px-5 py-2.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-xl text-sm font-semibold transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingAction === 'draft' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-gray-600" />
                    <span>Saving Draft...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 text-gray-500" />
                    <span>Save as Draft</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onSubmitForApproval}
                disabled={isSaving || products.length === 0}
                className="w-full sm:w-auto px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold transition-all shadow-sm hover:shadow-indigo-600/20 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingAction === 'submit' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 text-white" />
                    <span>Save & Submit for Approval</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

