import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import dbConnect from "@/lib/db";
import Selection from "@/models/Selection";

export async function POST(req, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    await dbConnect();

    const selection = await Selection.findById(id);
    if (!selection) {
      return NextResponse.json({ error: "Selection not found" }, { status: 404 });
    }

    if (selection.products.length === 0) {
      return NextResponse.json({ error: "Cannot submit a selection with no products" }, { status: 400 });
    }

    selection.status = "Submit for approvel";
    selection.submitted_at = new Date();
    selection.submitted_by = session.user.id;
    selection.rejection_reason = undefined;

    await selection.save();

    return NextResponse.json({
      success: true,
      message: `Selection ${selection.selection_number} submitted for approval!`,
      data: selection
    });
  } catch (error) {
    console.error("POST /api/selections/[id]/submit Error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

