const express = require('express');
const bcrypt = require('bcrypt');
const session = require('express-session');
const util = require('util');
const app = express();
const port = 3000;

const path = require('path');

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'html', 'ejs'));

app.use('/gallery', express.static(path.join(__dirname, 'gallery')));
app.use('/js', express.static(path.join(__dirname, 'js')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Session middleware
app.use(session({
  secret: 'your_secret_key', // It's recommended to use an environment variable for the secret
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false } // Set to true if you're using https
}));

const db = require('./config/db.js');
const query = util.promisify(db.query).bind(db);

// Middleware to check if user is authenticated for rendering pages
const isPageAuthenticated = (req, res, next) => {
  if (req.session.user) {
    next();
  } else {
    res.redirect('/login');
  }
};

const isAdmin = (req, res, next) => {
  if (req.session.user && req.session.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ status: 'error', message: 'Forbidden: Admins only.' });
  }
};

const isSellerOrAdmin = (req, res, next) => {
  console.log('CHECKING isSellerOrAdmin. User role:', req.session.user ? req.session.user.role : 'No user in session');
  if (req.session.user && (req.session.user.role === 'admin' || req.session.user.role === 'seller')) {
    next();
  } else {
    res.status(403).json({ status: 'error', message: 'Forbidden: Admins or Sellers only.' });
  }
};

app.get('/', isPageAuthenticated, (req, res) => {
  res.render('homepage', { user: req.session.user, cart: req.session.cart || [] });
});

app.get('/login', (req, res) => {
  res.render('login');
});

app.get('/prestasi', isPageAuthenticated, async (req, res) => {
  try {
    const achievements = await query("SELECT achievement_id, achievement_name, description, achieved_at, image_url FROM achievements");
    res.render('prestasi', { achievements: achievements, user: req.session.user, cart: req.session.cart || [] });
  } catch (err) {
    console.error('Error fetching achievements data:', err);
    res.status(500).send('Internal Server Error');
  }
});

app.get('/bankmini', isPageAuthenticated, async (req, res) => {
  const userId = req.session.user.id;

  try {
    const balanceResult = await query("SELECT balance FROM bank_mini_accounts WHERE user_id = ?", [userId]);
    const balance = balanceResult.length > 0 ? parseFloat(balanceResult[0].balance) : 0;

    const transactions = await query("SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC", [userId]);

    res.render('bankmini', { user: req.session.user, balance: balance, transactions: transactions, cart: req.session.cart || [] });
  } catch (err) {
    console.error('Error fetching bank mini data:', err);
    res.status(500).send('Internal Server Error');
  }
});

app.get('/beritaproduk', isPageAuthenticated, async (req, res) => {
  try {
    const news = await query("SELECT *, title_color FROM news ORDER BY created_at DESC");
    res.render('beritaproduk', { news: news, user: req.session.user, cart: req.session.cart || [] });
  } catch (err) {
    console.error('Error fetching news data:', err);
    res.status(500).send('Internal Server Error');
  }
});


app.get('/canteen', isPageAuthenticated, async (req, res) => {
  try {
    const userId = req.session.user.id;

    const [balanceResults, productResults, newsResults] = await Promise.all([
      query("SELECT balance FROM bank_mini_accounts WHERE user_id = ?", [userId]),
      query("SELECT cp.*, u.full_name as seller_name, u.market_name FROM canteen_products cp LEFT JOIN users u ON cp.seller_id = u.user_id ORDER BY cp.created_at DESC"),
      query("SELECT *, title_color FROM news ORDER BY created_at DESC")
    ]);

    const balance = balanceResults.length > 0 ? parseFloat(balanceResults[0].balance) : 0;
    const products = productResults;
    const news = newsResults;
    const groupedProducts = products.reduce((acc, product) => {
      const marketName = product.market_name || 'Produk Tanpa Market'; // Fallback jika market_name null
      if (!acc[marketName]) {
        acc[marketName] = {
          seller_id: product.seller_id, // Simpan seller_id untuk link market
          market_name: marketName,
          products: []
        };
      }
      acc[marketName].products.push(product);
      return acc;
    }, {});

    // Ubah objek menjadi array agar mudah diulang di EJS
    const marketsWithProducts = Object.values(groupedProducts);

    res.render('canteen', { user: req.session.user, balance, marketsWithProducts, news, cart: req.session.cart || [] });
  } catch (err) {
    console.error('Error fetching data for canteen page:', err);
    res.status(500).send('Internal Server Error');
  }
});

app.get('/market/:sellerId', isPageAuthenticated, async (req, res) => {
  const { sellerId } = req.params;
  try {
    const [sellerInfo] = await query(`SELECT user_id, full_name, market_name FROM users WHERE user_id = ? AND role = 'seller'`, [sellerId]);
    if (!sellerInfo) {
      return res.status(404).send('Seller not found.');
    }

    const products = await query('SELECT * FROM canteen_products WHERE seller_id = ? ORDER BY created_at DESC', [sellerId]);

    res.render('seller_market', { seller: sellerInfo, products: products, user: req.session.user, cart: req.session.cart || [] });
  } catch (err) {
    console.error('Error fetching seller market data:', err);
    res.status(500).send('Internal Server Error');
  }
});

app.get('/cart', isPageAuthenticated, (req, res) => {
  const cart = req.session.cart || [];
  res.render('cart', { user: req.session.user, cart: cart });
});

app.get('/profile', isPageAuthenticated, (req, res) => {
  res.render('profile', { user: req.session.user });
});

app.get('/profile/edit', isPageAuthenticated, (req, res) => {
  res.render('profile_edit', { user: req.session.user });
});

app.get('/admin/dashboard', isAdmin, (req, res) => {
    res.render('admin_dashboard', { user: req.session.user });
});


// API routes for canteen products CRUD
app.post('/api/canteen/products', isSellerOrAdmin, async (req, res) => {
  const { name, image_url, stock, price } = req.body;
  const sellerId = req.session.user.id;

  try {
    const productSql = 'INSERT INTO canteen_products (name, image_url, stock, price, seller_id) VALUES (?, ?, ?, ?, ?)';
    const productResults = await query(productSql, [name, image_url, stock, price, sellerId]);

    const newsTitle = `Produk Baru: ${name}`;
    const newsContent = `Telah hadir produk baru di kantin, ${name}, dengan harga Rp${price} dan stok terbatas!`;
    const newsSql = 'INSERT INTO news (title, content, image_url, user_id, title_color) VALUES (?, ?, ?, ?, ?)';
    await query(newsSql, [newsTitle, newsContent, image_url, sellerId, '#00FF00']);

    res.json({ status: 'success', message: 'Canteen product created and news posted!', insertId: productResults.insertId });
  } catch (err) {
    console.error('Error creating canteen product:', err);
    res.status(500).json({ status: 'error', message: 'Could not create canteen product.' });
  }
});

app.put('/api/canteen/products/:id', isSellerOrAdmin, async (req, res) => {
  const { id } = req.params;
  const { stock, price } = req.body;
  const userId = req.session.user.id;
  const userRole = req.session.user.role;

  try {
    // Verifikasi kepemilikan produk jika bukan admin
    if (userRole !== 'admin') {
      const product = await query('SELECT seller_id FROM canteen_products WHERE product_id = ?', [id]);
      if (product.length === 0 || product[0].seller_id !== userId) {
        return res.status(403).json({ status: 'error', message: 'Forbidden: You can only update your own products.' });
      }
    }

    const sql = 'UPDATE canteen_products SET stock = ?, price = ? WHERE product_id = ?';
    const results = await query(sql, [stock, price, id]);

    if (results.affectedRows === 0) {
      return res.status(404).json({ status: 'error', message: 'Product not found.' });
    }
    res.json({ status: 'success', message: 'Canteen product updated!' });
  } catch (err) {
    console.error('Error updating canteen product:', err);
    res.status(500).json({ status: 'error', message: 'Could not update canteen product.' });
  }
});

app.delete('/api/canteen/products/:id', isSellerOrAdmin, async (req, res) => {
  const { id } = req.params;
  const userId = req.session.user.id;
  const userRole = req.session.user.role;

  try {
    // Verifikasi kepemilikan produk jika bukan admin
    if (userRole !== 'admin') {
      const product = await query('SELECT seller_id FROM canteen_products WHERE product_id = ?', [id]);
      if (product.length === 0 || product[0].seller_id !== userId) {
        return res.status(403).json({ status: 'error', message: 'Forbidden: You can only delete your own products.' });
      }
    }

    const sql = 'DELETE FROM canteen_products WHERE product_id = ?';
    const results = await query(sql, [id]);

    if (results.affectedRows === 0) {
      return res.status(404).json({ status: 'error', message: 'Product not found.' });
    }
    res.json({ status: 'success', message: 'Canteen product deleted!' });
  } catch (err) {
    console.error('Error deleting canteen product:', err);
    res.status(500).json({ status: 'error', message: 'Could not delete canteen product.' });
  }
});

app.post('/api/cart/add', isPageAuthenticated, async (req, res) => {
  const { productId, quantity } = req.body;
  const userId = req.session.user.id; // Pengguna yang menambahkan ke keranjang

  if (!productId || !quantity || quantity <= 0) {
    return res.status(400).json({ status: 'error', message: 'Product ID and valid quantity are required.' });
  }

  try {
    // Ambil detail produk
    const productDetails = await query('SELECT cp.product_id, cp.name, cp.price, cp.image_url, cp.stock, cp.seller_id, u.market_name FROM canteen_products cp LEFT JOIN users u ON cp.seller_id = u.user_id WHERE cp.product_id = ?', [productId]);

    if (productDetails.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Product not found.' });
    }

    const product = productDetails[0];

    // Inisialisasi keranjang jika belum ada
    if (!req.session.cart) {
      req.session.cart = [];
    }

    // Cek apakah produk sudah ada di keranjang
    const existingItemIndex = req.session.cart.findIndex(item => item.product_id === productId);

    if (existingItemIndex > -1) {
      // Jika sudah ada, update kuantitas
      req.session.cart[existingItemIndex].quantity += quantity;
    } else {
      // Jika belum ada, tambahkan produk baru
      req.session.cart.push({
        product_id: product.product_id,
        name: product.name,
        price: parseFloat(product.price),
        image_url: product.image_url,
        seller_id: product.seller_id,
        market_name: product.market_name,
        quantity: quantity
      });
    }

    res.json({ status: 'success', message: 'Product added to cart!', cart: req.session.cart });
  } catch (error) {
    console.error('Error adding product to cart:', error);
    res.status(500).json({ status: 'error', message: 'Could not add product to cart.' });
  }
});

app.post('/api/cart/remove/:productId', isPageAuthenticated, (req, res) => {
  const { productId } = req.params;

  if (!req.session.cart || req.session.cart.length === 0) {
    return res.status(400).json({ status: 'error', message: 'Keranjang kosong.' });
  }

  const initialLength = req.session.cart.length;
  req.session.cart = req.session.cart.filter(item => item.product_id !== parseInt(productId));

  if (req.session.cart.length < initialLength) {
    res.json({ status: 'success', message: 'Produk berhasil dihapus dari keranjang.', cart: req.session.cart });
  } else {
    res.status(404).json({ status: 'error', message: 'Produk tidak ditemukan di keranjang.' });
  }
});

app.put('/api/profile/update', isPageAuthenticated, async (req, res) => {
  const { full_name, password, market_name } = req.body;
  const userId = req.session.user.id;
  const userRole = req.session.user.role;

  try {
    let updateSql = 'UPDATE users SET full_name = ?';
    const updateParams = [full_name];

    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      updateSql += ', password_hash = ?';
      updateParams.push(hashedPassword);
    }

    if (market_name !== undefined && (userRole === 'seller' || userRole === 'admin')) {
      updateSql += ', market_name = ?';
      updateParams.push(market_name);
    }

    updateSql += ' WHERE user_id = ?';
    updateParams.push(userId);

    await query(updateSql, updateParams);

    // Perbarui sesi pengguna
    req.session.user.name = full_name;
    if (market_name !== undefined && (userRole === 'seller' || userRole === 'admin')) {
      req.session.user.market_name = market_name;
    }

    // Simpan sesi secara eksplisit
    req.session.save((err) => {
      if (err) {
        console.error('Session save error after profile update:', err);
        return res.status(500).json({ status: 'error', message: 'Gagal menyimpan sesi setelah update profil.' });
      }
      res.json({ status: 'success', message: 'Profil berhasil diperbarui!' });
    });

  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui profil. Silakan coba lagi.' });
  }
});

app.post('/api/admin/bankmini/withdraw/:userId', isAdmin, async (req, res) => {
  const { userId } = req.params;
  const { amount } = req.body;

  if (!amount || isNaN(amount) || amount <= 0) {
    return res.status(400).json({ status: 'error', message: 'Jumlah penarikan tidak valid.' });
  }

  try {
    // 1. Dapatkan saldo saat ini
    const userBalanceResult = await query('SELECT balance FROM bank_mini_accounts WHERE user_id = ?', [userId]);
    if (userBalanceResult.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Akun bank mini tidak ditemukan untuk pengguna ini.' });
    }
    const currentBalance = parseFloat(userBalanceResult[0].balance);

    if (currentBalance < amount) {
      return res.status(400).json({ status: 'error', message: 'Saldo pengguna tidak mencukupi untuk penarikan ini.' });
    }

    // 2. Kurangi saldo
    const newBalance = (currentBalance - amount).toFixed(2);
    await query('UPDATE bank_mini_accounts SET balance = ? WHERE user_id = ?', [newBalance, userId]);

    // 3. Catat transaksi
    const transactionDescription = `Penarikan dana oleh Admin sebesar Rp${amount}`;
    await query('INSERT INTO transactions (user_id, type, amount, description) VALUES (?, ?, ?, ?)', [userId, 'admin_withdraw', amount, transactionDescription]);

    res.json({ status: 'success', message: 'Penarikan dana berhasil!', newBalance: newBalance });

  } catch (error) {
    console.error('Error during admin withdrawal:', error);
    res.status(500).json({ status: 'error', message: 'Terjadi kesalahan saat memproses penarikan dana.' });
  }
});

app.put('/api/bankmini/deposit/:userId', isAdmin, async (req, res) => {
  const { userId } = req.params;
  const { amount } = req.body;
  if (!amount || isNaN(amount) || amount <= 0) {
    return res.status(400).json({ status: 'error', message: 'Valid amount is required.' });
  }

  try {
    // 1. Update saldo
    await query('UPDATE bank_mini_accounts SET balance = balance + ? WHERE user_id = ?', [amount, userId]);

    // 2. Dapatkan saldo terbaru
    const updatedBalanceResult = await query('SELECT balance FROM bank_mini_accounts WHERE user_id = ?', [userId]);
    if (updatedBalanceResult.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Akun bank mini tidak ditemukan setelah deposit.' });
    }
    const newBalance = parseFloat(updatedBalanceResult[0].balance);

    // 3. Log transaksi
    const transactionDescription = `Deposit oleh Admin sebesar Rp${amount}`;
    await query('INSERT INTO transactions (user_id, type, amount, description) VALUES (?, ?, ?, ?)', [userId, 'admin_deposit', amount, transactionDescription]);

    res.json({ status: 'success', message: 'Dana berhasil disetor!', newBalance: newBalance });
  } catch (error) {
    console.error('Error depositing funds by admin:', error);
    res.status(500).json({ status: 'error', message: 'Could not deposit funds.' });
  }
});

app.post('/api/cart/checkout', isPageAuthenticated, async (req, res) => {
  const userId = req.session.user.id;
  const cart = req.session.cart || [];

  if (cart.length === 0) {
    return res.status(400).json({ status: 'error', message: 'Keranjang belanja Anda kosong.' });
  }

  let totalAmount = 0;
  const purchasedItems = [];

  try {
    // 1. Verifikasi stok dan hitung total
    for (const item of cart) {
      const product = await query('SELECT product_id, name, price, stock FROM canteen_products WHERE product_id = ?', [item.product_id]);
      if (product.length === 0) {
        return res.status(404).json({ status: 'error', message: `Produk ${item.name} tidak ditemukan.` });
      }
      if (product[0].stock < item.quantity) {
        return res.status(400).json({ status: 'error', message: `Stok ${item.name} tidak mencukupi. Sisa stok: ${product[0].stock}` });
      }
      totalAmount += item.price * item.quantity;
      purchasedItems.push(item);
    }

    // 2. Cek saldo bank mini pengguna
    const userBalanceResult = await query('SELECT balance FROM bank_mini_accounts WHERE user_id = ?', [userId]);
    if (userBalanceResult.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Akun bank mini tidak ditemukan.' });
    }
    const currentBalance = parseFloat(userBalanceResult[0].balance);

    if (currentBalance < totalAmount) {
      return res.status(400).json({ status: 'error', message: 'Saldo bank mini tidak mencukupi.' });
    }

    // 3. Kurangi stok produk dan saldo bank mini
    const newBalance = (currentBalance - totalAmount).toFixed(2);
    await query('UPDATE bank_mini_accounts SET balance = ? WHERE user_id = ?', [newBalance, userId]);

    for (const item of purchasedItems) {
      await query('UPDATE canteen_products SET stock = stock - ? WHERE product_id = ?', [item.quantity, item.product_id]);
      // Log transaksi untuk setiap item
      const transactionDescription = `Pembelian ${item.name} (${item.quantity}x) dari keranjang`;
      await query('INSERT INTO transactions (user_id, type, amount, description, related_entity_id) VALUES (?, ?, ?, ?, ?)', [userId, 'buy_canteen', item.price * item.quantity, transactionDescription, item.product_id]);
    }

    // 4. Kosongkan keranjang
    req.session.cart = [];

    res.json({ status: 'success', message: 'Pembelian berhasil! Saldo bank mini Anda telah diperbarui.', newBalance: newBalance });

  } catch (error) {
    console.error('Error during checkout:', error);
    res.status(500).json({ status: 'error', message: 'Terjadi kesalahan saat memproses pembayaran.' });
  }
});

app.delete('/api/news/:id', isAdmin, (req, res) => {
  const { id } = req.params;
  const sql = 'DELETE FROM news WHERE news_id = ?';
  db.query(sql, [id], (err, results) => {
    if (err) {
      console.error('Error deleting news:', err);
      return res.status(500).json({ status: 'error', message: 'Could not delete news.' });
    }
    res.json({ status: 'success', message: 'News deleted!' });
  });
});

app.delete('/api/prestasi/:id', isAdmin, (req, res) => {
  const { id } = req.params;
  const sql = 'DELETE FROM achievements WHERE achievement_id = ?';
  db.query(sql, [id], (err, results) => {
    if (err) {
      console.error('Error deleting achievement:', err);
      return res.status(500).json({ status: 'error', message: 'Could not delete achievement.' });
    }
    res.json({ status: 'success', message: 'Achievement deleted!' });
  });
});

app.post('/api/canteen/buy/:id', isPageAuthenticated, (req, res) => {
  const { id: productId } = req.params;
  const userId = req.session.user.id;

  // 1. Get product price and check stock
  const getProductSql = 'SELECT price, stock FROM canteen_products WHERE product_id = ?';
  db.query(getProductSql, [productId], (err, productResults) => {
    if (err) {
      console.error('Error fetching product for purchase:', err);
      return res.status(500).json({ status: 'error', message: 'Could not process purchase.' });
    }
    if (productResults.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Product not found.' });
    }

    const product = productResults[0];
    if (product.stock <= 0) {
      return res.status(400).json({ status: 'error', message: 'Product out of stock.' });
    }

    // 2. Get user's bank mini balance
    const getBalanceSql = 'SELECT balance FROM bank_mini_accounts WHERE user_id = ?';
    db.query(getBalanceSql, [userId], (err, balanceResults) => {
      if (err) {
        console.error('Error fetching user balance:', err);
        return res.status(500).json({ status: 'error', message: 'Could not process purchase.' });
      }
      if (balanceResults.length === 0) {
        return res.status(404).json({ status: 'error', message: 'Bank mini account not found for user.' });
      }

      const currentBalance = parseFloat(balanceResults[0].balance);
      const productPrice = parseFloat(product.price);

      if (currentBalance < productPrice) {
        return res.status(400).json({ status: 'error', message: 'Insufficient balance.' });
      }

      // 3. Deduct price from balance and update stock
      const newBalance = (currentBalance - productPrice).toFixed(2); // Ensure 2 decimal places
      const updateBalanceSql = 'UPDATE bank_mini_accounts SET balance = ? WHERE user_id = ?';
      const updateStockSql = 'UPDATE canteen_products SET stock = stock - 1 WHERE product_id = ?';

      db.query(updateBalanceSql, [newBalance, userId], (err, balanceUpdateResults) => {
        if (err) {
          console.error('Error updating user balance:', err);
          return res.status(500).json({ status: 'error', message: 'Could not process purchase.' });
        }

                  db.query(updateStockSql, [productId], (err, stockUpdateResults) => {
                    if (err) {
                      console.error('Error updating product stock:', err);
                      // Consider rolling back balance update here if stock update fails
                      return res.status(500).json({ status: 'error', message: 'Could not process purchase.' });
                    }
        
                    // Log transaction
                    const transactionSql = 'INSERT INTO transactions (user_id, type, amount, description, related_entity_id) VALUES (?, ?, ?, ?, ?)';
                    const transactionDescription = `Pembelian ${product.name}`;
                    db.query(transactionSql, [userId, 'buy_canteen', productPrice, transactionDescription, productId], (transErr) => {
                        if (transErr) {
                            console.error('Error logging canteen purchase transaction:', transErr);
                            // Decide if you want to rollback the purchase or just log the error
                        }
                    });
        
                    // Check if stock is 0 after purchase and delete product
                    const checkStockSql = 'SELECT stock FROM canteen_products WHERE product_id = ?';
                    db.query(checkStockSql, [productId], (err, currentStockResults) => {
                      if (err) {
                        console.error('Error checking current stock after purchase:', err);
                        return res.status(500).json({ status: 'error', message: 'Could not process purchase fully.' });
                      }
                      if (currentStockResults.length > 0 && currentStockResults[0].stock <= 0) {
                        const deleteProductSql = 'DELETE FROM canteen_products WHERE product_id = ?';
                        db.query(deleteProductSql, [productId], (err, deleteResults) => {
                          if (err) {
                            console.error('Error deleting product with 0 stock:', err);
                            // Log but don't block the purchase success
                          }
                          // Optionally, also delete related news if desired
                        });
                      }
                      res.json({ status: 'success', message: 'Purchase successful!', newBalance: newBalance });
                    });
                  });      });
    });
  });
});

app.get('/admin/canteen', isAdmin, async (req, res) => {
  try {
    const products = await query("SELECT * FROM canteen_products ORDER BY created_at DESC");
    res.render('admincanteen', { products: products, user: req.session.user });
  } catch (err) {
    console.error('Error fetching canteen products for admin:', err);
    res.status(500).send('Internal Server Error');
  }
});

app.get('/seller/canteen', isSellerOrAdmin, async (req, res) => {
  const userId = req.session.user.id;
  const userRole = req.session.user.role;

  try {
    let products;
    if (userRole === 'admin') {
      // Admin bisa melihat semua produk
      products = await query("SELECT * FROM canteen_products ORDER BY created_at DESC");
    } else {
      // Seller hanya melihat produk mereka sendiri
      products = await query("SELECT * FROM canteen_products WHERE seller_id = ? ORDER BY created_at DESC", [userId]);
    }
    res.render('admincanteen', { products: products, user: req.session.user });
  } catch (err) {
    console.error('Error fetching canteen products for seller:', err);
    res.status(500).send('Internal Server Error');
  }
});

app.get('/admin/bankmini', isAdmin, async (req, res) => {
  try {
    const sql = "SELECT u.user_id, u.full_name, u.email, b.balance FROM users u JOIN bank_mini_accounts b ON u.user_id = b.user_id ORDER BY u.full_name";
    const accounts = await query(sql);
    res.render('admin_bankmini', { accounts: accounts, user: req.session.user });
  } catch (err) {
    console.error('Error fetching bank mini accounts for admin:', err);
    res.status(500).send('Internal Server Error');
  }
});

app.get('/admin/createseller', isAdmin, (req, res) => {
  res.render('admin_createseller', { user: req.session.user });
});

app.get('/admin/beritaproduk', isAdmin, async (req, res) => {
  try {
    const news = await query("SELECT * FROM news ORDER BY created_at DESC");
    res.render('admin_beritaproduk', { news: news, user: req.session.user });
  } catch (err) {
    console.error('Error fetching news for admin:', err);
    res.status(500).send('Internal Server Error');
  }
});

app.get('/admin/prestasi', isAdmin, async (req, res) => {
  try {
    const achievements = await query("SELECT * FROM achievements ORDER BY achieved_at DESC");
    res.render('admin_prestasi', { achievements: achievements, user: req.session.user });
  } catch (err) {
    console.error('Error fetching achievements for admin:', err);
    res.status(500).send('Internal Server Error');
  }
});

app.post('/api/admin/createseller', isAdmin, async (req, res) => {
  const { full_name, email, password, market_name } = req.body;

  if (!full_name || !email || !password || !market_name) {
    return res.status(400).json({ status: 'error', message: 'Semua kolom harus diisi.' });
  }

  try {
    const existingUser = await query('SELECT user_id FROM users WHERE email = ?', [email]);
    if (existingUser.length > 0) {
      return res.status(400).json({ status: 'error', message: 'Email sudah terdaftar.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const role = 'seller'; // Assign 'seller' role

    const userInsertResult = await query('INSERT INTO users (full_name, email, password_hash, role, market_name) VALUES (?, ?, ?, ?, ?)', [full_name, email, hashedPassword, role, market_name]);
    const userId = userInsertResult.insertId;

    await query('INSERT INTO bank_mini_accounts (user_id) VALUES (?)', [userId]);

    // Log initial balance transaction for new seller
    const transactionDescription = 'Initial bank mini account creation for new seller with 0 balance';
    await query('INSERT INTO transactions (user_id, type, amount, description) VALUES (?, ?, ?, ?)', [userId, 'initial_balance', 0, transactionDescription]);

    res.status(201).json({ status: 'success', message: 'Akun seller berhasil dibuat!' });
  } catch (error) {
    console.error('Error creating seller account:', error);
    res.status(500).json({ status: 'error', message: 'Gagal membuat akun seller. Silakan coba lagi.' });
  }
});

app.post('/api/bankmini/accounts', isAdmin, (req, res) => {
  const { user_id } = req.body;
  if (!user_id) {
    return res.status(400).json({ status: 'error', message: 'User ID is required.' });
  }
  db.query('INSERT INTO bank_mini_accounts (user_id, balance) VALUES (?, 0)', [user_id], (err, results) => {
    if (err) {
      console.error('Error creating bank mini account:', err);
      return res.status(500).json({ status: 'error', message: 'Could not create bank mini account. User might already have one.' });
    }
    // Log initial balance transaction
    const transactionSql = 'INSERT INTO transactions (user_id, type, amount, description) VALUES (?, ?, ?, ?)';
    const transactionDescription = 'Initial bank mini account creation with 0 balance';
    db.query(transactionSql, [user_id, 'initial_balance', 0, transactionDescription], (transErr) => {
        if (transErr) {
            console.error('Error logging initial balance transaction for new account:', transErr);
        }
    });
    res.json({ status: 'success', message: 'Bank mini account created!', insertId: results.insertId });
  });
});

app.post('/api/bankmini/withdraw', isPageAuthenticated, (req, res) => {
    const userId = req.session.user.id;
    const { amount } = req.body;

    if (!amount || isNaN(amount) || amount <= 0) {
        return res.status(400).json({ status: 'error', message: 'Jumlah penarikan tidak valid.' });
    }

    // 1. Get current balance
    const getBalanceSql = 'SELECT balance FROM bank_mini_accounts WHERE user_id = ?';
    db.query(getBalanceSql, [userId], (err, balanceResults) => {
        if (err) {
            console.error('Error fetching user balance for withdrawal:', err);
            return res.status(500).json({ status: 'error', message: 'Gagal memproses penarikan.' });
        }
        if (balanceResults.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Akun bank mini tidak ditemukan.' });
        }

        const currentBalance = parseFloat(balanceResults[0].balance);
        const withdrawalAmount = parseFloat(amount);

        if (currentBalance < withdrawalAmount) {
            return res.status(400).json({ status: 'error', message: 'Saldo tidak mencukupi.' });
        }

        // 2. Deduct amount from balance
        const newBalance = (currentBalance - withdrawalAmount).toFixed(2);
        const updateBalanceSql = 'UPDATE bank_mini_accounts SET balance = ? WHERE user_id = ?';
        db.query(updateBalanceSql, [newBalance, userId], (err, updateResults) => {
            if (err) {
                console.error('Error updating user balance for withdrawal:', err);
                return res.status(500).json({ status: 'error', message: 'Gagal memproses penarikan.' });
            }

            // 3. Log transaction
            const transactionSql = 'INSERT INTO transactions (user_id, type, amount, description) VALUES (?, ?, ?, ?)';
            const transactionDescription = `Penarikan dana sebesar Rp${withdrawalAmount}`;
            db.query(transactionSql, [userId, 'withdraw', withdrawalAmount, transactionDescription], (transErr) => {
                if (transErr) {
                    console.error('Error logging withdrawal transaction:', transErr);
                }
            });

            res.json({ status: 'success', message: 'Penarikan berhasil!', newBalance: newBalance });
        });
    });
});

app.post('/api/bankmini/withdraw', isPageAuthenticated, (req, res) => {
    const userId = req.session.user.id;
    const { amount } = req.body;

    if (!amount || isNaN(amount) || amount <= 0) {
        return res.status(400).json({ status: 'error', message: 'Jumlah penarikan tidak valid.' });
    }

    // 1. Get current balance
    const getBalanceSql = 'SELECT balance FROM bank_mini_accounts WHERE user_id = ?';
    db.query(getBalanceSql, [userId], (err, balanceResults) => {
        if (err) {
            console.error('Error fetching user balance for withdrawal:', err);
            return res.status(500).json({ status: 'error', message: 'Gagal memproses penarikan.' });
        }
        if (balanceResults.length === 0) {
            return res.status(404).json({ status: 'error', message: 'Akun bank mini tidak ditemukan.' });
        }

        const currentBalance = parseFloat(balanceResults[0].balance);
        const withdrawalAmount = parseFloat(amount);

        if (currentBalance < withdrawalAmount) {
            return res.status(400).json({ status: 'error', message: 'Saldo tidak mencukupi.' });
        }

        // 2. Deduct amount from balance
        const newBalance = (currentBalance - withdrawalAmount).toFixed(2);
        const updateBalanceSql = 'UPDATE bank_mini_accounts SET balance = ? WHERE user_id = ?';
        db.query(updateBalanceSql, [newBalance, userId], (err, updateResults) => {
            if (err) {
                console.error('Error updating user balance for withdrawal:', err);
                return res.status(500).json({ status: 'error', message: 'Gagal memproses penarikan.' });
            }

            // 3. Log transaction
            const transactionSql = 'INSERT INTO transactions (user_id, type, amount, description) VALUES (?, ?, ?, ?)';
            const transactionDescription = `Penarikan dana sebesar Rp${withdrawalAmount}`;
            db.query(transactionSql, [userId, 'withdraw', withdrawalAmount, transactionDescription], (transErr) => {
                if (transErr) {
                    console.error('Error logging withdrawal transaction:', transErr);
                }
            });

            res.json({ status: 'success', message: 'Penarikan berhasil!', newBalance: newBalance });
        });
    });
});

app.get('/api/beritaproduk', (req, res) => {
    const sql = 'SELECT * FROM beritaproduk';
    db.query(sql, (err, result) => {
        if (err) {
            console.error('Error fetching beritaproduk data:', err);
            res.status(500).json({ error: 'Internal Server Error' });
            return;
        }
        res.json(result);
    });
});

app.get('/api/prestasi', (req, res) => {
    const sql = 'SELECT achievement_id, achievement_name, description, image_url, achieved_at FROM achievements';
    db.query(sql, (err, result) => {
        if (err) {
            console.error('Error fetching achievement data:', err);
            res.status(500).json({ error: 'Internal Server Error' });
            return;
        }
        res.json(result);
    });
});

app.post('/api/prestasi', (req, res) => {
    const { achievement_name, description, image_url } = req.body;
    if (!achievement_name || !description) {
        return res.status(400).json({ error: 'Achievement name and description are required' });
    }

    const sql = 'INSERT INTO achievements (achievement_name, description, image_url, achieved_at) VALUES (?, ?, ?, NOW())';
    db.query(sql, [achievement_name, description, image_url], (err, result) => {
        if (err) {
            console.error('Error inserting achievement data:', err);
            res.status(500).json({ error: 'Internal Server Error' });
            return;
        }
        res.status(201).json({ status: 'success', message: 'Achievement added successfully', id: result.insertId });
    });
});

app.post('/api/news', isAdmin, (req, res) => {
    const { title, content, image_url, title_color } = req.body;
    const user_id = req.session.user.id; // Assuming user is logged in and isAdmin middleware is used

    if (!title || !content) {
        return res.status(400).json({ status: 'error', message: 'Title and content are required.' });
    }

    const sql = 'INSERT INTO news (title, content, image_url, user_id, title_color, created_at) VALUES (?, ?, ?, ?, ?, NOW())';
    db.query(sql, [title, content, image_url, user_id, title_color], (err, result) => {
        if (err) {
            console.error('Error creating news:', err);
            return res.status(500).json({ status: 'error', message: 'Could not create news.' });
        }
        res.status(201).json({ status: 'success', message: 'News created successfully!', id: result.insertId });
    });
});

app.put('/api/news/:id', isAdmin, (req, res) => {
    const { id } = req.params;
    const { title, content, image_url, title_color } = req.body;

    if (!title || !content) {
        return res.status(400).json({ status: 'error', message: 'Title and content are required.' });
    }

    const sql = 'UPDATE news SET title = ?, content = ?, image_url = ?, title_color = ? WHERE news_id = ?';
    db.query(sql, [title, content, image_url, title_color, id], (err, result) => {
        if (err) {
            console.error('Error updating news:', err);
            return res.status(500).json({ status: 'error', message: 'Could not update news.' });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({ status: 'error', message: 'News item not found.' });
        }
        res.json({ status: 'success', message: 'News updated successfully!' });
    });
});



app.post('/register', async (req, res) => {
  const { full_name, email, password } = req.body;

  if (!full_name || !email || !password) {
    return res.status(400).json({ status: 'error', message: 'Semua kolom harus diisi.' });
  }

  db.query('SELECT user_id FROM users WHERE email = ?', [email], async (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ status: 'error', message: 'Internal server error.' });
    }

    if (results.length > 0) {
      return res.status(400).json({ status: 'error', message: 'Email sudah terdaftar.' });
    }

    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      const role = 'siswa';

      db.query('INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)', [full_name, email, hashedPassword, role], (err, results) => {
        if (err) {
          console.error('Database insertion error:', err); // Log the actual database error
          return res.status(500).json({ status: 'error', message: 'Gagal mendaftar. Silakan coba lagi.' });
        }

        const userId = results.insertId;
        db.query('INSERT INTO bank_mini_accounts (user_id) VALUES (?)', [userId], (err, results) => {
          if (err) {
            console.error(err);
            // Optional: Handle this error, maybe delete the user if the bank account creation fails
            return res.status(500).json({ status: 'error', message: 'Gagal membuat akun bank mini.' });
          }
          // Log initial balance transaction for registered user
          const transactionSql = 'INSERT INTO transactions (user_id, type, amount, description) VALUES (?, ?, ?, ?)';
          const transactionDescription = 'Initial bank mini account creation upon registration with 0 balance';
          db.query(transactionSql, [userId, 'initial_balance', 0, transactionDescription], (transErr) => {
              if (transErr) {
                  console.error('Error logging initial balance transaction for registered user:', transErr);
              }
          });
          res.status(201).json({ status: 'success', message: 'Pendaftaran berhasil. Silakan login.' });
        });
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ status: 'error', message: 'Internal server error.' });
    }
  });
});

app.post('/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ status: 'error', message: 'Email dan password harus diisi.' });
  }

  db.query('SELECT user_id, password_hash, role, full_name, email, market_name FROM users WHERE email = ?', [email], async (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ status: 'error', message: 'Internal server error.' });
    }

    if (results.length === 0) {
      return res.status(401).json({ status: 'error', message: 'Email tidak terdaftar.' });
    }

    const user = results[0];

    try {
      const isMatch = await bcrypt.compare(password, user.password_hash);

      if (isMatch) {
        req.session.user = {
          id: user.user_id,
          name: user.full_name,
          email: user.email,
          role: user.role,
          market_name: user.market_name
        };

        // Force session to save before sending response
        req.session.save((err) => {
          if (err) {
            console.error('Session save error:', err);
            return res.status(500).json({ status: 'error', message: 'Gagal menyimpan sesi.' });
          }
          res.json({ status: 'success', role: user.role, redirectUrl: '/' });
        });
      } else {
        res.status(401).json({ status: 'error', message: 'Email atau kata sandi salah.' });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ status: 'error', message: 'Internal server error.' });
    }
  });
});

app.get('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      return res.status(500).json({ status: 'error', message: 'Could not log out.' });
    }
    res.redirect('/login');
  });
});

app.listen(port, () => {
  console.log(`Server listening at http://localhost:${port}`);
});