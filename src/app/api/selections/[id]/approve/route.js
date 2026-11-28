import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import dbConnect from "@/lib/db";
import Selection from "@/models/Selection";
import { PERMISSIONS, hasPermission } from "@/lib/rbac/permissions";

export async function POST(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userPermissions = session.user.permissions || [];
    const canApprove = hasPermission(userPermissions, PERMISSIONS.SELECTION.APPROVE) ||
                       hasPermission(userPermissions, PERMISSIONS.QUOTATION.APPROVE) ||
                       session.user.role === "Admin" ||
                       session.user.role === "Manager";

    if (!canApprove) {
      return NextResponse.json({ error: "Forbidden: Not authorized to approve selections" }, { status: 403 });
    }

    const { id } = await params;
    await dbConnect();

    const selection = await Selection.findById(id);
    if (!selection) {
      return NextResponse.json({ error: "Selection not found" }, { status: 404 });
    }

    selection.status = "Approved";
    selection.approved_at = new Date();
    selection.approved_by = session.user.id;
    selection.approved_by_name = session.user.name;
    selection.rejection_reason = undefined;

    await selection.save();

    return NextResponse.json({
      success: true,
      message: `Selection ${selection.selection_number} approved successfully!`,
      data: selection
    });
  } catch (error) {
    console.error("POST /api/selections/[id]/approve Error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

