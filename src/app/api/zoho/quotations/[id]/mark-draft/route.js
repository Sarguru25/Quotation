import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { requirePermission } from "@/lib/rbac/auth";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { markQuotationAsDraft } from "@/lib/zoho/quotations";
import { zohoFetch } from "@/lib/zoho/client";
import { syncQuotations } from "@/lib/zoho-sync/syncQuotations";
import dbConnect from "@/lib/db";
import Quotation from "@/models/Quotation";
import ActivityLog from "@/models/ActivityLog";

export async function POST(req, context) {
  try {
    await requirePermission(PERMISSIONS.QUOTATION.EDIT);
    const session = await getServerSession(authOptions);
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const reason = body.reason || "Status reverted to draft.";

    // 1. Mark as draft in Zoho
    const draftData = await markQuotationAsDraft(id);

    // 2. Add comment in Zoho (non-fatal if comment fails)
    try {
      await zohoFetch(`/estimates/${id}/comments`, {
        method: "POST",
        body: {
          description: `Status changed to Draft. Reason: ${reason}`
        }
      });
    } catch (commentErr) {
      console.warn("[API] Zoho comment warning:", commentErr.message || commentErr);
    }

    // 3. Update local DB status
    await dbConnect();
    const updated = await Quotation.findOneAndUpdate(
      {
        $or: [
          { zoho_estimate_id: id },
          ...(id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: id }] : [])
        ]
      },
      {
        $set: {
          status: "draft",
          last_modified_time: new Date()
        }
      },
      { new: true }
    );

    // 4. Log activity
    if (session?.user?.id) {
      try {
        await ActivityLog.create({
          user: session.user.id,
          action: "converted_to_draft",
          module: "Quotation",
          description: `Reverted quotation ${updated?.estimate_number || id} to draft. Reason: ${reason}`,
          metadata: {
            quotationId: updated?.zoho_estimate_id || id,
            estimate_number: updated?.estimate_number,
            newStatus: "draft",
            reason
          }
        });
      } catch (logErr) {
        console.error("ActivityLog error:", logErr);
      }
    }

    // 5. Sync
    syncQuotations("incremental").catch((e) => console.error("Auto-sync error:", e));

    return NextResponse.json({
      success: true,
      message: "Quotation successfully converted to draft",
      data: draftData
    });
  } catch (error) {
    if (error.message?.includes("Forbidden") || error.message?.includes("Unauthorized")) {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error("[API] Mark Draft Error:", error.message || error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to mark as draft" },
      { status: error.status || 500 }
    );
  }
}

