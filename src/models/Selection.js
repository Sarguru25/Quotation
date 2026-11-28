import mongoose from 'mongoose';

const SelectionSchema = new mongoose.Schema({
  selection_number: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  year: {
    type: String,
    index: true,
  },
  sequence_number: {
    type: Number,
  },
  customer_id: {
    type: String,
    index: true,
  },
  customer_name: {
    type: String,
    index: true,
  },
  project_name: {
    type: String,
  },
  reference_number: {
    type: String,
  },
  subject: {
    type: String,
  },
  status: {
    type: String,
    enum: ['Draft', 'Submit for approvel', 'Approved', 'Rejected'],
    default: 'Draft',
    index: true,
  },
  products: {
    type: [mongoose.Schema.Types.Mixed],
    default: [],
  },
  items_count: {
    type: Number,
    default: 0,
  },
  sub_total: {
    type: Number,
    default: 0,
  },
  discount_total: {
    type: Number,
    default: 0,
  },
  total_amount: {
    type: Number,
    default: 0,
  },
  notes: {
    type: String,
  },
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true,
  },
  created_by_name: {
    type: String,
  },
  submitted_at: {
    type: Date,
  },
  submitted_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  approved_at: {
    type: Date,
  },
  approved_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  approved_by_name: {
    type: String,
  },
  rejected_at: {
    type: Date,
  },
  rejected_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  rejection_reason: {
    type: String,
  },
  converted_to_quotation: {
    type: Boolean,
    default: false,
    index: true,
  },
  converted_at: {
    type: Date,
  },
  quotation_number: {
    type: String,
  },
  quotation_id: {
    type: String,
  },
}, { timestamps: true });

SelectionSchema.index({ createdAt: -1 });
SelectionSchema.index({ selection_number: 1 });
SelectionSchema.index({ status: 1 });
SelectionSchema.index({ customer_name: 1 });

export default mongoose.models.Selection || mongoose.model('Selection', SelectionSchema);

