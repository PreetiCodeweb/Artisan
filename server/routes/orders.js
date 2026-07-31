const express = require('express');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const { db, nextId, nowISO } = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { sendMail } = require('../utils/mailer');
const { isValidEmail, isValidPhone, escapeHtml } = require('../utils/validate');
const { serializeOrder } = require('../utils/serialize');
const { checkoutLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const razorpayConfigured = !!process.env.RAZORPAY_KEY_ID && !!process.env.RAZORPAY_KEY_SECRET;
const razorpay = razorpayConfigured
  ? new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    })
  : null;

// A reservation that never gets paid shouldn't lock an artwork forever.
const RESERVATION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

function releaseStaleReservations() {
  const cutoff = new Date(Date.now() - RESERVATION_TIMEOUT_MS).toISOString();
  const stale = db
    .prepare(
      `SELECT o.id as order_id, o.artwork_id FROM orders o
       WHERE o.payment_status = 'pending' AND o.created_at < ?`
    )
    .all(cutoff);

  const releaseTx = db.transaction((rows) => {
    for (const row of rows) {
      db.prepare("UPDATE orders SET payment_status = 'cancelled', updated_at = ? WHERE id = ?").run(
        nowISO(),
        row.order_id
      );
      db.prepare(
        "UPDATE artworks SET status = 'available', updated_at = ? WHERE id = ? AND status = 'reserved'"
      ).run(nowISO(), row.artwork_id);
    }
  });
  if (stale.length) releaseTx(stale);
}

// POST /api/orders/create — start checkout for one artwork
// Body: { artworkId, buyerName, buyerEmail, buyerPhone, shippingAddress }
router.post('/create', checkoutLimiter, async (req, res) => {
  if (!razorpayConfigured) {
    return res.status(503).json({
      error:
        'Online payment is not set up yet. Please use the WhatsApp or Instagram buttons to purchase this piece, or ask the site owner to add Razorpay keys — see README.md.',
    });
  }

  const { artworkId, buyerName, buyerEmail, buyerPhone, shippingAddress } = req.body || {};
  if (!artworkId || !buyerName || !buyerEmail || !buyerPhone) {
    return res.status(400).json({ error: 'Missing required buyer details.' });
  }
  if (!isValidEmail(buyerEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!isValidPhone(buyerPhone)) {
    return res.status(400).json({ error: 'Please enter a valid phone number.' });
  }

  releaseStaleReservations();

  // Atomically check-and-reserve: because better-sqlite3 runs this whole
  // handler's DB calls synchronously, no other request can slip in between
  // the SELECT and the UPDATE below — the two buyers race condition from
  // the old JSON-file version can't happen here.
  const artwork = db.prepare('SELECT * FROM artworks WHERE id = ?').get(artworkId);
  if (!artwork) return res.status(404).json({ error: 'Artwork not found.' });
  if (artwork.status !== 'available') {
    return res.status(409).json({ error: 'This artwork is no longer available.' });
  }

  let razorpayOrder;
  try {
    razorpayOrder = await razorpay.orders.create({
      amount: artwork.price * 100, // paise
      currency: 'INR',
      receipt: `${artwork.slug}-${Date.now()}`,
      notes: { artworkId: artwork.id, buyerEmail },
    });
  } catch (err) {
    console.error('Razorpay order creation failed:', err.message);
    return res.status(502).json({ error: 'Could not start payment. Please try again shortly.' });
  }

  const id = nextId('ord');
  const now = nowISO();
  const orderRow = {
    id,
    artwork_id: artwork.id,
    artwork_title: artwork.title,
    amount: artwork.price,
    buyer_name: buyerName,
    buyer_email: buyerEmail,
    buyer_phone: buyerPhone,
    shipping_address: shippingAddress || '',
    razorpay_order_id: razorpayOrder.id,
    razorpay_payment_id: null,
    payment_status: 'pending',
    shipping_status: 'not_shipped',
    created_at: now,
    updated_at: now,
  };

  const createTx = db.transaction(() => {
    db.prepare(
      `INSERT INTO orders
        (id, artwork_id, artwork_title, amount, buyer_name, buyer_email, buyer_phone,
         shipping_address, razorpay_order_id, razorpay_payment_id, payment_status,
         shipping_status, created_at, updated_at)
       VALUES (@id, @artwork_id, @artwork_title, @amount, @buyer_name, @buyer_email, @buyer_phone,
               @shipping_address, @razorpay_order_id, @razorpay_payment_id, @payment_status,
               @shipping_status, @created_at, @updated_at)`
    ).run(orderRow);
    // Reserve the artwork so it can't be bought twice while this checkout is in flight.
    db.prepare("UPDATE artworks SET status = 'reserved', updated_at = ? WHERE id = ?").run(
      now,
      artwork.id
    );
  });
  createTx();

  res.json({
    razorpayOrderId: razorpayOrder.id,
    amount: razorpayOrder.amount,
    currency: razorpayOrder.currency,
    keyId: process.env.RAZORPAY_KEY_ID,
    orderId: id,
  });
});

// POST /api/orders/cod — start a Cash on Delivery order (no payment gateway involved)
// Body: { artworkId, buyerName, buyerEmail, buyerPhone, shippingAddress }
router.post('/cod', checkoutLimiter, async (req, res) => {
  const { artworkId, buyerName, buyerEmail, buyerPhone, shippingAddress } = req.body || {};
  if (!artworkId || !buyerName || !buyerEmail || !buyerPhone || !shippingAddress) {
    return res
      .status(400)
      .json({ error: 'Missing required buyer details — a shipping address is required for Cash on Delivery.' });
  }
  if (!isValidEmail(buyerEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!isValidPhone(buyerPhone)) {
    return res.status(400).json({ error: 'Please enter a valid phone number.' });
  }

  releaseStaleReservations();

  const artwork = db.prepare('SELECT * FROM artworks WHERE id = ?').get(artworkId);
  if (!artwork) return res.status(404).json({ error: 'Artwork not found.' });
  if (artwork.status !== 'available') {
    return res.status(409).json({ error: 'This artwork is no longer available.' });
  }

  const id = nextId('ord');
  const now = nowISO();
  const orderRow = {
    id,
    artwork_id: artwork.id,
    artwork_title: artwork.title,
    amount: artwork.price,
    buyer_name: buyerName,
    buyer_email: buyerEmail,
    buyer_phone: buyerPhone,
    shipping_address: shippingAddress,
    payment_method: 'cod',
    razorpay_order_id: null,
    razorpay_payment_id: null,
    // COD orders start "pending" — you confirm payment yourself (in the
    // Orders tab) once cash is collected on delivery.
    payment_status: 'pending',
    shipping_status: 'not_shipped',
    created_at: now,
    updated_at: now,
  };

  // Same atomic reserve-on-checkout protection as the online flow: this
  // whole handler runs synchronously against SQLite, so no other buyer can
  // grab the same artwork mid-request.
  const createTx = db.transaction(() => {
    db.prepare(
      `INSERT INTO orders
        (id, artwork_id, artwork_title, amount, buyer_name, buyer_email, buyer_phone,
         shipping_address, payment_method, razorpay_order_id, razorpay_payment_id,
         payment_status, shipping_status, created_at, updated_at)
       VALUES (@id, @artwork_id, @artwork_title, @amount, @buyer_name, @buyer_email, @buyer_phone,
               @shipping_address, @payment_method, @razorpay_order_id, @razorpay_payment_id,
               @payment_status, @shipping_status, @created_at, @updated_at)`
    ).run(orderRow);
    db.prepare("UPDATE artworks SET status = 'reserved', updated_at = ? WHERE id = ?").run(
      now,
      artwork.id
    );
  });
  createTx();

  const adminEmail = process.env.ADMIN_EMAIL || 'sasmalpreeti@gmail.com';
  await sendMail({
    to: buyerEmail,
    subject: `Order received — ${artwork.title} (Cash on Delivery)`,
    html: `<p>Hi ${escapeHtml(buyerName)},</p><p>Your Cash on Delivery order for <b>${escapeHtml(
      artwork.title
    )}</b> (₹${artwork.price.toLocaleString('en-IN')}) has been received. I'll reach out shortly to confirm delivery details and timing. Payment is collected in cash when the artwork arrives.</p>`,
  });
  await sendMail({
    to: adminEmail,
    subject: `New COD order: ${artwork.title}`,
    html: `<p><b>${escapeHtml(buyerName)}</b> (${escapeHtml(buyerEmail)}, ${escapeHtml(
      buyerPhone
    )}) placed a <b>Cash on Delivery</b> order for <b>${escapeHtml(
      artwork.title
    )}</b> — ₹${artwork.price.toLocaleString('en-IN')}.</p><p>Shipping to: ${escapeHtml(
      shippingAddress
    )}</p><p>Mark this "Paid" in the Orders tab once you've collected payment on delivery.</p>`,
  });

  res.status(201).json({
    message:
      "Order received. I'll be in touch to confirm delivery — payment is collected in cash when it arrives.",
    order: serializeOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(id)),
  });
});

// POST /api/orders/verify — called by the frontend after Razorpay checkout succeeds
router.post('/verify', async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Missing payment verification fields.' });
  }

  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (expectedSignature !== razorpay_signature) {
    return res.status(400).json({ error: 'Payment verification failed.' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE razorpay_order_id = ?').get(razorpay_order_id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const now = nowISO();
  const verifyTx = db.transaction(() => {
    db.prepare(
      "UPDATE orders SET payment_status = 'paid', razorpay_payment_id = ?, updated_at = ? WHERE id = ?"
    ).run(razorpay_payment_id, now, order.id);
    db.prepare("UPDATE artworks SET status = 'sold', updated_at = ? WHERE id = ?").run(
      now,
      order.artwork_id
    );
  });
  verifyTx();

  const updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  const adminEmail = process.env.ADMIN_EMAIL || 'sasmalpreeti@gmail.com';

  await sendMail({
    to: order.buyer_email,
    subject: `Order confirmed — ${order.artwork_title}`,
    html: `<p>Hi ${escapeHtml(order.buyer_name)},</p><p>Your order for <b>${escapeHtml(
      order.artwork_title
    )}</b> (₹${order.amount.toLocaleString('en-IN')}) is confirmed. I'll be in touch shortly about packaging and delivery.</p>`,
  });
  await sendMail({
    to: adminEmail,
    subject: `New sale: ${order.artwork_title}`,
    html: `<p>${escapeHtml(order.buyer_name)} (${escapeHtml(order.buyer_email)}, ${escapeHtml(
      order.buyer_phone
    )}) just bought <b>${escapeHtml(order.artwork_title)}</b> for ₹${order.amount.toLocaleString(
      'en-IN'
    )}.</p><p>Shipping to: ${escapeHtml(order.shipping_address)}</p>`,
  });

  res.json({ message: 'Payment verified. Order confirmed.', order: serializeOrder(updatedOrder) });
});

// GET /api/orders — admin only
router.get('/', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM orders ORDER BY datetime(created_at) DESC').all();
  res.json(rows.map(serializeOrder));
});

// PUT /api/orders/admin/:id — update shipping status and/or payment status.
// Payment status matters most for Cash on Delivery orders: mark "paid" once
// you've collected cash on delivery, or "cancelled" if the buyer backs out
// (this also puts the artwork back to "available" automatically).
router.put('/admin/:id', requireAdmin, (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const allowedShipping = ['not_shipped', 'packed', 'shipped', 'delivered'];
  const allowedPayment = ['pending', 'paid', 'failed', 'cancelled'];
  const now = nowISO();

  if (req.body.shippingStatus && allowedShipping.includes(req.body.shippingStatus)) {
    db.prepare('UPDATE orders SET shipping_status = ?, updated_at = ? WHERE id = ?').run(
      req.body.shippingStatus,
      now,
      order.id
    );
  }

  if (req.body.paymentStatus && allowedPayment.includes(req.body.paymentStatus)) {
    const updateTx = db.transaction(() => {
      db.prepare('UPDATE orders SET payment_status = ?, updated_at = ? WHERE id = ?').run(
        req.body.paymentStatus,
        now,
        order.id
      );
      if (req.body.paymentStatus === 'paid') {
        db.prepare("UPDATE artworks SET status = 'sold', updated_at = ? WHERE id = ?").run(
          now,
          order.artwork_id
        );
      } else if (req.body.paymentStatus === 'cancelled' || req.body.paymentStatus === 'failed') {
        db.prepare(
          "UPDATE artworks SET status = 'available', updated_at = ? WHERE id = ? AND status = 'reserved'"
        ).run(now, order.artwork_id);
      }
    });
    updateTx();
  }

  res.json(serializeOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id)));
});

module.exports = router;
