// Converts SQLite rows (snake_case columns) into the same camelCase JSON
// shape the frontend already expects, so no frontend code needed to change.

function serializeArtwork(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    medium: row.medium,
    dimensions: row.dimensions,
    year: row.year,
    price: row.price,
    status: row.status,
    featured: !!row.featured,
    description: row.description,
    images: JSON.parse(row.images || '[]'),
    instagramUrl: row.instagram_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function serializeOrder(row) {
  if (!row) return null;
  return {
    id: row.id,
    artworkId: row.artwork_id,
    artworkTitle: row.artwork_title,
    amount: row.amount,
    buyerName: row.buyer_name,
    buyerEmail: row.buyer_email,
    buyerPhone: row.buyer_phone,
    shippingAddress: row.shipping_address,
    paymentMethod: row.payment_method,
    razorpayOrderId: row.razorpay_order_id,
    razorpayPaymentId: row.razorpay_payment_id,
    paymentStatus: row.payment_status,
    shippingStatus: row.shipping_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function serializeCommission(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    artworkType: row.artwork_type,
    preferredSize: row.preferred_size,
    budget: row.budget,
    deadline: row.deadline,
    notes: row.notes,
    referenceImage: row.reference_image,
    status: row.status,
    createdAt: row.created_at,
  };
}

function serializeMessage(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    message: row.message,
    createdAt: row.created_at,
  };
}

module.exports = { serializeArtwork, serializeOrder, serializeCommission, serializeMessage };
