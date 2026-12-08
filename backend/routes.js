const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('./db');
const { signToken, authenticate, adminOnly } = require('./auth');
const router = express.Router();

const cleanProduct = (row) => ({ ...row, price: Number(row.price), stock: Number(row.stock), is_active: Boolean(row.is_active) });

// Health check
router.get('/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', database: 'connected', app: 'WAQT API' }); }
  catch (err) { res.status(503).json({ status: 'error', message: 'Database connection failed.' }); }
});

// Authentication
router.post('/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name?.trim() || !email?.trim() || typeof password !== 'string' || password.length < 8) return res.status(400).json({ message: 'Name, valid email and password (minimum 8 characters) are required.' });
    const normalizedEmail = email.trim().toLowerCase();
    const [existing] = await pool.execute('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing.length) return res.status(409).json({ message: 'An account with this email already exists.' });
    const hash = await bcrypt.hash(password, 12);
    const [result] = await pool.execute('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)', [name.trim(), normalizedEmail, hash, 'customer']);
    const user = { id: result.insertId, name: name.trim(), email: normalizedEmail, role: 'customer' };
    res.status(201).json({ message: 'Account created successfully.', token: signToken(user), user });
  } catch (err) { console.error(err); res.status(500).json({ message: 'Could not create account.' }); }
});

router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });
    const [rows] = await pool.execute('SELECT id,name,email,password_hash,role FROM users WHERE email = ?', [String(email).trim().toLowerCase()]);
    if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) return res.status(401).json({ message: 'Incorrect email or password.' });
    const { password_hash, ...user } = rows[0];
    res.json({ message: 'Login successful.', token: signToken(user), user });
  } catch (err) { console.error(err); res.status(500).json({ message: 'Login failed.' }); }
});

router.get('/auth/me', authenticate, async (req, res) => {
  const [rows] = await pool.execute('SELECT id,name,email,role FROM users WHERE id = ?', [req.user.id]);
  if (!rows.length) return res.status(404).json({ message: 'User not found.' });
  res.json({ user: rows[0] });
});

// Public catalog
router.get('/products', async (req, res) => {
  try {
    const { search, category, sort } = req.query;
    let sql = 'SELECT id,name,slug,description,category,price,stock,image_url,is_active,created_at FROM products WHERE is_active = 1';
    const values = [];
    if (search) { sql += ' AND (name LIKE ? OR description LIKE ?)'; values.push(`%${search}%`, `%${search}%`); }
    if (category && category !== 'All') { sql += ' AND category = ?'; values.push(category); }
    if (sort === 'price-low') sql += ' ORDER BY price ASC';
    else if (sort === 'price-high') sql += ' ORDER BY price DESC';
    else sql += ' ORDER BY created_at DESC';
    const [rows] = await pool.execute(sql, values);
    res.json({ products: rows.map(cleanProduct) });
  } catch (err) { console.error(err); res.status(500).json({ message: 'Could not load products.' }); }
});

router.get('/products/:id', async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM products WHERE id = ? AND is_active = 1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: 'Product not found.' });
    res.json({ product: cleanProduct(rows[0]) });
  } catch (err) { res.status(500).json({ message: 'Could not load product.' }); }
});

// Customer orders. Stock is checked and decremented in a transaction to prevent overselling.
router.post('/orders', authenticate, async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { items, shipping_name, shipping_phone, shipping_address, city, notes } = req.body || {};
    if (!Array.isArray(items) || !items.length || !shipping_name || !shipping_phone || !shipping_address || !city) return res.status(400).json({ message: 'Cart and complete shipping details are required.' });
    if (items.length > 30) return res.status(400).json({ message: 'Too many different products in one order.' });
    await connection.beginTransaction();
    let total = 0;
    const verified = [];
    for (const item of items) {
      const id = Number(item.product_id); const quantity = Number(item.quantity);
      if (!Number.isInteger(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw Object.assign(new Error('Invalid product or quantity.'), { status: 400 });
      const [rows] = await connection.execute('SELECT id,name,price,stock,is_active FROM products WHERE id = ? FOR UPDATE', [id]);
      if (!rows.length || !rows[0].is_active) throw Object.assign(new Error('A selected product is unavailable.'), { status: 409 });
      if (rows[0].stock < quantity) throw Object.assign(new Error(`${rows[0].name} has only ${rows[0].stock} item(s) left.`), { status: 409 });
      const unitPrice = Number(rows[0].price); total += unitPrice * quantity;
      verified.push({ ...rows[0], quantity, unitPrice });
    }
    const [orderResult] = await connection.execute(
      'INSERT INTO orders (user_id,total_amount,status,payment_method,shipping_name,shipping_phone,shipping_address,city,notes) VALUES (?,?,?,?,?,?,?,?,?)',
      [req.user.id, total, 'Pending', 'Cash on Delivery', shipping_name.trim(), shipping_phone.trim(), shipping_address.trim(), city.trim(), notes || null]
    );
    for (const item of verified) {
      await connection.execute('INSERT INTO order_items (order_id,product_id,product_name,unit_price,quantity) VALUES (?,?,?,?,?)', [orderResult.insertId, item.id, item.name, item.unitPrice, item.quantity]);
      await connection.execute('UPDATE products SET stock = stock - ? WHERE id = ?', [item.quantity, item.id]);
    }
    await connection.commit();
    res.status(201).json({ message: 'Your order has been placed.', order_id: orderResult.insertId, total_amount: total, currency: 'PKR' });
  } catch (err) {
    await connection.rollback();
    res.status(err.status || 500).json({ message: err.status ? err.message : 'Could not place order.' });
    if (!err.status) console.error(err);
  } finally { connection.release(); }
});

router.get('/orders/my', authenticate, async (req, res) => {
  try {
    const [orders] = await pool.execute('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    for (const order of orders) {
      const [items] = await pool.execute('SELECT product_name,unit_price,quantity FROM order_items WHERE order_id = ?', [order.id]);
      order.items = items;
    }
    res.json({ orders });
  } catch (err) { res.status(500).json({ message: 'Could not load order history.' }); }
});

// Admin dashboard and inventory management
router.get('/admin/summary', authenticate, adminOnly, async (_req, res) => {
  try {
    const [[p]] = await pool.query('SELECT COUNT(*) AS products, COALESCE(SUM(stock),0) AS units FROM products');
    const [[o]] = await pool.query('SELECT COUNT(*) AS orders, COALESCE(SUM(total_amount),0) AS sales FROM orders WHERE status <> \'Cancelled\'');
    const [[c]] = await pool.query("SELECT COUNT(*) AS customers FROM users WHERE role = 'customer'");
    const [[low]] = await pool.query('SELECT COUNT(*) AS low_stock FROM products WHERE stock <= 3');
    res.json({ products: Number(p.products), units: Number(p.units), orders: Number(o.orders), sales: Number(o.sales), customers: Number(c.customers), low_stock: Number(low.low_stock) });
  } catch (err) { res.status(500).json({ message: 'Could not load dashboard.' }); }
});

router.get('/admin/products', authenticate, adminOnly, async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM products ORDER BY created_at DESC');
  res.json({ products: rows.map(cleanProduct) });
});

router.post('/admin/products', authenticate, adminOnly, async (req, res) => {
  try {
    const { name, description = '', category, price, stock, image_url } = req.body || {};
    const amount = Number(price), units = Number(stock);
    if (!name?.trim() || !category?.trim() || !Number.isFinite(amount) || amount <= 0 || !Number.isInteger(units) || units < 0 || !image_url?.trim()) return res.status(400).json({ message: 'Name, category, valid price, stock and image URL are required.' });
    const slug = `${name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    const [result] = await pool.execute('INSERT INTO products (name,slug,description,category,price,stock,image_url,is_active) VALUES (?,?,?,?,?,?,?,1)', [name.trim(), slug, description, category.trim(), amount, units, image_url.trim()]);
    res.status(201).json({ message: 'Product added.', id: result.insertId });
  } catch (err) { console.error(err); res.status(500).json({ message: 'Could not add product.' }); }
});

router.put('/admin/products/:id', authenticate, adminOnly, async (req, res) => {
  try {
    const { name, description = '', category, price, stock, image_url, is_active } = req.body || {};
    const amount = Number(price), units = Number(stock);
    if (!name?.trim() || !category?.trim() || !Number.isFinite(amount) || amount <= 0 || !Number.isInteger(units) || units < 0 || !image_url?.trim()) return res.status(400).json({ message: 'Please provide valid product details.' });
    const [result] = await pool.execute('UPDATE products SET name=?,description=?,category=?,price=?,stock=?,image_url=?,is_active=? WHERE id=?', [name.trim(), description, category.trim(), amount, units, image_url.trim(), is_active === false || is_active === 0 ? 0 : 1, req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Product not found.' });
    res.json({ message: 'Product updated.' });
  } catch (err) { res.status(500).json({ message: 'Could not update product.' }); }
});

router.patch('/admin/products/:id/stock', authenticate, adminOnly, async (req, res) => {
  const { stock, is_active } = req.body || {};
  if (stock !== undefined && (!Number.isInteger(Number(stock)) || Number(stock) < 0)) return res.status(400).json({ message: 'Stock must be zero or a positive whole number.' });
  const fields = []; const values = [];
  if (stock !== undefined) { fields.push('stock = ?'); values.push(Number(stock)); }
  if (is_active !== undefined) { fields.push('is_active = ?'); values.push(is_active ? 1 : 0); }
  if (!fields.length) return res.status(400).json({ message: 'No stock change supplied.' });
  values.push(req.params.id);
  const [result] = await pool.execute(`UPDATE products SET ${fields.join(', ')} WHERE id = ?`, values);
  if (!result.affectedRows) return res.status(404).json({ message: 'Product not found.' });
  res.json({ message: 'Inventory updated.' });
});

router.delete('/admin/products/:id', authenticate, adminOnly, async (req, res) => {
  const [result] = await pool.execute('UPDATE products SET is_active = 0 WHERE id = ?', [req.params.id]);
  if (!result.affectedRows) return res.status(404).json({ message: 'Product not found.' });
  res.json({ message: 'Product archived.' });
});

router.get('/admin/orders', authenticate, adminOnly, async (_req, res) => {
  const [orders] = await pool.query('SELECT o.*,u.email AS customer_email FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.created_at DESC');
  for (const order of orders) {
    const [items] = await pool.execute('SELECT product_name,unit_price,quantity FROM order_items WHERE order_id=?', [order.id]);
    order.items = items;
  }
  res.json({ orders });
});

router.patch('/admin/orders/:id/status', authenticate, adminOnly, async (req, res) => {
  const allowed = ['Pending','Confirmed','Shipped','Delivered','Cancelled'];
  if (!allowed.includes(req.body?.status)) return res.status(400).json({ message: 'Invalid order status.' });
  const [result] = await pool.execute('UPDATE orders SET status=? WHERE id=?', [req.body.status, req.params.id]);
  if (!result.affectedRows) return res.status(404).json({ message: 'Order not found.' });
  res.json({ message: 'Order status updated.' });
});

module.exports = router;
